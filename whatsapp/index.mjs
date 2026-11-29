import { AccountSession, closeReason, inboundText } from './session.mjs';
import { applyReceipt } from './ledger.mjs';
import { ensureSchema } from './migrate.mjs';
import { all, dayKey, isoNow, one, run, settings } from './db.mjs';
import { recipientJid, sendAdvertisement, sendSystemMessage } from './sender.mjs';

/**
 * Quick Ads WhatsApp delivery runtime (Baileys).
 *
 * It runs beside the Next.js server inside the same Railway service and uses
 * the same database. It owns the WhatsApp linked-device sessions, drains the
 * durable delivery queue, verifies deliveries from WhatsApp acknowledgements
 * and credits the worker's auditable earnings ledger. A restart never
 * duplicates a message or a reward.
 */

const RETRY_BASE_MS = 5 * 60_000;
const sessions = new Map();
const retryAfter = new Map();
let stopping = false;

function log(...args) {
  console.log('[whatsapp]', ...args);
}

async function saveQr(accountId, qr) {
  const expires = new Date(Date.now() + 60_000).toISOString();
  await run(
    `UPDATE whatsapp_accounts
        SET status = 'qr', qr = ?, qr_expires_at = ?, last_error = '', updated_at = ?
      WHERE id = ?`,
    [qr, expires, isoNow(), accountId],
  );
}

async function savePairingCode(accountId, code) {
  await run(
    `UPDATE whatsapp_accounts
        SET status = 'qr', pairing_code = ?, qr = '', qr_expires_at = NULL,
            last_error = '', updated_at = ?
      WHERE id = ?`,
    [String(code || '').toUpperCase().slice(0, 16), isoNow(), accountId],
  );
  log(`account ${accountId} pairing code ready`);
}

async function saveOpen(accountId, userJid) {
  const phone = String(userJid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  await run(
    `UPDATE whatsapp_accounts
        SET status = 'connected', qr = '', qr_expires_at = NULL, pairing_code = '',
            phone_number = ?, last_connected_at = ?, last_error = '', updated_at = ?
      WHERE id = ?`,
    [phone, isoNow(), isoNow(), accountId],
  );
  log(`account ${accountId} connected as +${phone}`);
}

async function saveClose(accountId, { statusCode, reason }) {
  const kind = closeReason(statusCode);
  const status = kind === 'loggedOut' ? 'disconnected' : kind === 'replaced' ? 'error' : 'connecting';
  await run(
    `UPDATE whatsapp_accounts
        SET status = ?, qr = '', qr_expires_at = NULL, pairing_code = '', last_error = ?, updated_at = ?
      WHERE id = ?`,
    [status, String(reason || '').slice(0, 400), isoNow(), accountId],
  );
  sessions.delete(accountId);
  if (status !== 'disconnected') {
    retryAfter.set(accountId, Date.now() + 5_000 + Math.random() * 10_000);
  }
  log(`account ${accountId} closed (${statusCode ?? 'unknown'}): ${reason || ''}`);
}

const STOP = /^(stop|unsubscribe|opt ?out|cancel)$/i;
const START = /^(start|subscribe|opt ?in|join)$/i;

async function recordInbound(phone, text, pushName) {
  const now = isoNow();
  const existing = await one(
    'SELECT id, consent_status FROM whatsapp_audience WHERE phone = ?',
    [phone],
  );
  if (STOP.test(text)) {
    await run(
      `UPDATE whatsapp_audience
          SET consent_status = 'unsubscribed', subscription_status = 'stopped',
              unsubscribed_at = ?, last_interaction_at = ?, updated_at = ?
        WHERE phone = ?`,
      [now, now, now, phone],
    );
    return { reply: 'You have been unsubscribed from Quick Ads messages. Reply START to receive them again.' };
  }
  if (START.test(text)) {
    if (existing) {
      await run(
        `UPDATE whatsapp_audience
            SET consent_status = 'subscribed', subscription_status = 'active',
                unsubscribed_at = NULL, subscribed_at = COALESCE(subscribed_at, ?),
                consent_at = COALESCE(consent_at, ?), approval_status = 'approved',
                approved_at = COALESCE(approved_at, ?), last_interaction_at = ?, updated_at = ?
          WHERE phone = ?`,
        [now, now, now, now, now, phone],
      );
    } else {
      await run(
        `INSERT INTO whatsapp_audience
          (id, phone, display_name, consent_source, consent_status, subscribed_at,
           approval_status, approved_at, first_interacted_at, consent_at,
           subscription_status, last_interaction_at, created_at, updated_at)
         VALUES (?, ?, ?, 'inbound_message', 'subscribed', ?, 'approved', ?, ?, ?, 'active', ?, ?, ?)`,
        [crypto.randomUUID(), phone, String(pushName || '').slice(0, 120), now, now, now, now, now, now, now],
      );
    }
    return { reply: 'You are subscribed to Quick Ads offers. Reply STOP at any time to stop.' };
  }

  if (!existing) {
    await run(
      `INSERT INTO whatsapp_audience
        (id, phone, display_name, consent_source, consent_status, subscribed_at,
         approval_status, approved_at, first_interacted_at, consent_at,
         subscription_status, last_interaction_at, created_at, updated_at)
       VALUES (?, ?, ?, 'inbound_message', 'subscribed', ?, 'approved', ?, ?, ?, 'active', ?, ?, ?)`,
      [crypto.randomUUID(), phone, String(pushName || '').slice(0, 120), now, now, now, now, now, now, now],
    );
    return {
      reply:
        'Welcome to Quick Ads. You will now receive offers from local businesses here on WhatsApp. Reply STOP at any time to stop.',
    };
  }

  await run(
    `UPDATE whatsapp_audience SET last_interaction_at = ?, updated_at = ? WHERE phone = ?`,
    [now, now, phone],
  );
  return { reply: '' };
}

async function handleInbound(session, message) {
  const jid = message.key.remoteJid || '';
  if (!jid.endsWith('@s.whatsapp.net')) return; // groups and broadcasts are never imported
  const phone = jid.split('@')[0].split(':')[0].replace(/\D/g, '');
  if (!phone) return;
  const text = inboundText(message);
  if (!text) return;
  try {
    const outcome = await recordInbound(phone, text, message.pushName);
    if (outcome?.reply) await sendSystemMessage(session, phone, outcome.reply);
  } catch (error) {
    log('inbound handling failed:', error?.message || error);
  }
}

async function connectedAccounts() {
  return all(
    `SELECT w.id, w.worker_id, w.status, w.label, w.pairing_phone, w.pairing_method, w.pairing_code
       FROM whatsapp_accounts w JOIN users u ON u.id = w.worker_id
      WHERE w.status <> 'disconnected' AND u.suspended_at IS NULL
      ORDER BY w.created_at ASC`,
  );
}

/** Keeps one live session per active account. */
async function syncSessions() {
  const accounts = await connectedAccounts();
  const active = new Set(accounts.map((account) => account.id));

  for (const account of accounts) {
    const waiting = retryAfter.get(account.id);
    if (waiting && waiting > Date.now()) continue;
    if (sessions.has(account.id)) continue;
    const session = new AccountSession(account, {
      onQr: (qr) => saveQr(account.id, qr),
      onPairingCode: (code) => savePairingCode(account.id, code),
      onPairingError: (message) =>
        run(
          `UPDATE whatsapp_accounts SET last_error = ?, updated_at = ? WHERE id = ?`,
          [`Pairing code failed: ${message}`.slice(0, 400), isoNow(), account.id],
        ).catch(() => undefined),
      onOpen: (jid) => saveOpen(account.id, jid),
      onClose: (info) => saveClose(account.id, info),
      onReceipt: async (id, level) => {
        try {
          const cfg = await settings();
          await applyReceipt(id, level, cfg.rewardKobo);
        } catch (error) {
          log('receipt failed:', error?.message || error);
        }
      },
      onMessage: (message) => handleInbound(sessions.get(account.id), message),
    });
    sessions.set(account.id, session);
    retryAfter.delete(account.id);
    try {
      await session.start();
    } catch (error) {
      sessions.delete(account.id);
      retryAfter.set(account.id, Date.now() + 30_000);
      await run(
        `UPDATE whatsapp_accounts SET status = 'error', last_error = ?, updated_at = ? WHERE id = ?`,
        [String(error?.message || error).slice(0, 400), isoNow(), account.id],
      ).catch(() => undefined);
    }
  }

  for (const [id, session] of sessions) {
    if (active.has(id)) continue;
    await session.stop();
    sessions.delete(id);
  }
}

async function sentToday(accountId) {
  const row = await one(
    `SELECT COUNT(*) AS total FROM delivery_messages
      WHERE worker_account_id = ? AND day_key = ?
        AND status NOT IN ('queued','rejected','skipped','duplicate')`,
    [accountId, dayKey()],
  );
  return Number(row?.total) || 0;
}

/** Claims the oldest eligible message atomically. */
async function claim(account, maxAttempts) {
  const now = isoNow();
  const candidate = await one(
    `SELECT d.id
       FROM delivery_messages d
       JOIN advertisements a ON a.id = d.advertisement_id
      WHERE d.channel = 'whatsapp' AND d.status = 'queued'
        AND d.attempts < ?
        AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= ?)
        AND a.paused_at IS NULL AND a.archived_at IS NULL
        AND EXISTS (
          SELECT 1 FROM advertisement_orders o
           WHERE o.advertisement_id = d.advertisement_id
             AND o.status = 'successful' AND o.campaign_status = 'active'
        )
      ORDER BY d.created_at ASC LIMIT 1`,
    [maxAttempts, now],
  );
  if (!candidate) return null;
  const claimed = await run(
    `UPDATE delivery_messages
        SET status = 'submitting', attempts = attempts + 1, last_attempt_at = ?,
            worker_id = ?, worker_account_id = ?, day_key = ?, updated_at = ?
      WHERE id = ? AND status = 'queued'`,
    [now, account.worker_id, account.id, dayKey(), now, candidate.id],
  );
  if (Number(claimed.rowsAffected) !== 1) return null;
  return one(
    `SELECT d.id, d.phone, d.attempts,
            a.id AS advertisement_id, a.title, a.description, a.business_name,
            a.contact_phone, a.whatsapp_number, a.website_url, a.slug,
            u.username,
            m.object_key, m.mime_type, m.kind
       FROM delivery_messages d
       JOIN advertisements a ON a.id = d.advertisement_id
       JOIN users u ON u.id = a.owner_id
       LEFT JOIN advertisement_media m ON m.id = (
         SELECT id FROM advertisement_media WHERE advertisement_id = a.id
          ORDER BY sort_order ASC LIMIT 1
       )
      WHERE d.id = ?`,
    [candidate.id],
  );
}

async function deliver(account, job, cfg) {
  const session = sessions.get(account.id);
  if (!session?.isReady()) {
    await run(
      `UPDATE delivery_messages SET status = 'queued', attempts = MAX(attempts - 1, 0), updated_at = ?
        WHERE id = ? AND status = 'submitting'`,
      [isoNow(), job.id],
    );
    return false;
  }

  // Last check before sending: an opt-out may have arrived while queued.
  const audience = await one('SELECT consent_status FROM whatsapp_audience WHERE phone = ?', [job.phone]);
  if (audience && audience.consent_status !== 'subscribed') {
    await run(
      `UPDATE delivery_messages SET status = 'skipped', error = 'The recipient is not subscribed.', updated_at = ?
        WHERE id = ?`,
      [isoNow(), job.id],
    );
    return true;
  }

  try {
    const result = await sendAdvertisement(session, {
      ...job,
      phone: job.phone,
    });
    const now = isoNow();
    if (!result?.key?.id) throw new Error('WhatsApp did not return a message id.');
    await run(
      `UPDATE delivery_messages
          SET status = 'submitted', provider_status = 'submitted', provider_message_id = ?,
              submitted_at = COALESCE(submitted_at, ?), error = '', next_attempt_at = NULL, updated_at = ?
        WHERE id = ?`,
      [result.key.id, now, now, job.id],
    );
    await run(
      'UPDATE whatsapp_accounts SET messages_sent = messages_sent + 1, updated_at = ? WHERE id = ?',
      [now, account.id],
    );
    return true;
  } catch (error) {
    const now = isoNow();
    const attempts = Number(job.attempts) || 1;
    const retry = attempts < cfg.maxAttempts;
    await run(
      `UPDATE delivery_messages
          SET status = ?, error = ?, next_attempt_at = ?, updated_at = ?
        WHERE id = ?`,
      [
        retry ? 'queued' : 'failed',
        String(error?.message || error).slice(0, 500),
        retry ? new Date(Date.now() + RETRY_BASE_MS * attempts).toISOString() : null,
        now,
        job.id,
      ],
    );
    log(`delivery ${job.id} failed (attempt ${attempts}): ${error?.message || error}`);
    return true;
  }
}

let draining = false;
async function drainQueue() {
  if (draining || stopping) return;
  draining = true;
  try {
    const cfg = await settings();
    if (cfg.paused) return;
    const accounts = await connectedAccounts();
    for (const account of accounts) {
      const session = sessions.get(account.id);
      if (!session?.isReady()) continue;
      // The daily allocation is a hard ceiling per connected account.
      if ((await sentToday(account.id)) >= cfg.dailyMessageMode) continue;
      for (let index = 0; index < 3; index += 1) {
        if ((await sentToday(account.id)) >= cfg.dailyMessageMode) break;
        const job = await claim(account, cfg.maxAttempts);
        if (!job) break;
        const keepGoing = await deliver(account, job, cfg);
        if (!keepGoing) break;
        // A short, human pace protects the account's quality rating.
        await new Promise((resolve) => setTimeout(resolve, 4_000 + Math.random() * 3_000));
      }
    }
  } catch (error) {
    log('queue drain failed:', error?.message || error);
  } finally {
    draining = false;
  }
}

async function main() {
  log('starting Quick Ads WhatsApp delivery runtime');
  // The web server and this runtime share one database; applying the
  // migrations here makes boot order irrelevant.
  const schema = await ensureSchema();
  log(`schema ready (${schema.applied} migration${schema.applied === 1 ? '' : 's'} applied)`);
  // Recover sends interrupted by a crash. They are not retried automatically:
  // the message may already have reached WhatsApp, and a duplicate is worse.
  await run(
    `UPDATE delivery_messages
        SET status = 'unknown', provider_status = 'unknown',
            error = 'The runtime restarted before WhatsApp confirmed the send; it was not retried to avoid a duplicate.',
            updated_at = ?
      WHERE channel = 'whatsapp' AND status = 'submitting'
        AND COALESCE(last_attempt_at, created_at) < ?`,
    [isoNow(), new Date(Date.now() - 10 * 60_000).toISOString()],
  ).catch(() => undefined);

  await syncSessions();
  const syncTimer = setInterval(() => void syncSessions(), 5_000);
  const drainTimer = setInterval(() => void drainQueue(), 3_000);
  void drainQueue();

  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    log(`received ${signal}, shutting down`);
    clearInterval(syncTimer);
    clearInterval(drainTimer);
    await Promise.all([...sessions.values()].map((session) => session.stop().catch(() => undefined)));
    setTimeout(() => process.exit(0), 500);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (error) => log('unhandled rejection:', error?.message || error));

  // There is no HTTP port of its own: Railway health-checks the Next.js app.
  log('runtime ready');
}

main().catch((error) => {
  console.error('[whatsapp] fatal startup error', error);
  process.exit(1);
});
