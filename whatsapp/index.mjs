import { AccountSession, forgetWaVersion, inboundText } from './session.mjs';
import {
  QR_LIFETIME_MS,
  describeClose,
  forgetsDevice,
  journal,
  retryDelay,
} from './link.mjs';
import { applyReceipt } from './ledger.mjs';
import { ensureSchema } from './migrate.mjs';
import { all, dayKey, isoNow, one, run, settings } from './db.mjs';
import {
  sendAdvertisement,
  sendBrandedMessage,
  sendSystemMessage,
  appBaseUrl,
} from './sender.mjs';
import { ensureBrandLogo } from './branding.mjs';
import { clearAuthState } from './auth-state.mjs';
import {
  refreshGroup,
  rememberParticipant,
  saveContacts,
  saveGroup,
  saveHistory,
  syncAccountDirectory,
} from './directory.mjs';
import { windowHours } from './pacing.mjs';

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
  const expires = new Date(Date.now() + QR_LIFETIME_MS).toISOString();
  await run(
    `UPDATE whatsapp_accounts
        SET status = 'qr', qr = ?, qr_expires_at = ?, last_error = '', updated_at = ?
      WHERE id = ? AND status <> 'connected'`,
    [qr, expires, isoNow(), accountId],
  );
  await journal(accountId, 'qr issued', 'A new QR image is on the worker\u2019s screen.');
}

async function savePairingCode(accountId, code) {
  await run(
    `UPDATE whatsapp_accounts
        SET status = 'qr', pairing_code = ?, pairing_requested_at = ?, qr = '',
            qr_expires_at = NULL, last_error = '', updated_at = ?
      WHERE id = ? AND status <> 'connected'`,
    [String(code || '').toUpperCase().slice(0, 16), isoNow(), isoNow(), accountId],
  );
  await journal(accountId, 'code issued', `Pairing code ${code} is on the worker\u2019s screen.`);
}

async function saveOpen(accountId, userJid) {
  const phone = String(userJid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  await run(
    `UPDATE whatsapp_accounts
        SET status = 'connected', qr = '', qr_expires_at = NULL, pairing_code = '',
            label = CASE WHEN TRIM(COALESCE(label, '')) = '' THEN ? ELSE label END,
            phone_number = ?, last_connected_at = ?, last_error = '', updated_at = ?
      WHERE id = ?`,
    [`WhatsApp …${phone.slice(-4)}`, phone, isoNow(), isoNow(), accountId],
  );
  // A fresh link starts its own counters again.
  pairingFailures.delete(accountId);
  directorySyncedAt.delete(accountId);
  directoryRetryAt.delete(accountId);
  // Linking a number adds it to the platform directory with its owner.
  await run(
    `INSERT INTO platform_contacts
      (id, phone, display_name, source, user_id, appearances, first_seen_at, last_seen_at, created_at, updated_at)
     SELECT ?, phone_number, label, 'worker_account', worker_id, 1, ?, ?, ?, ?
       FROM whatsapp_accounts WHERE id = ?
     ON CONFLICT(phone) DO UPDATE SET
       last_seen_at = excluded.last_seen_at,
       appearances = platform_contacts.appearances + 1,
       updated_at = excluded.updated_at`,
    [crypto.randomUUID(), isoNow(), isoNow(), isoNow(), isoNow(), accountId],
  );
  // The number that just connected gets its welcome message, once.
  void sendPendingWelcome(accountId).catch((error) =>
    log('welcome message failed:', error?.message || error),
  );
  await journal(accountId, 'connected', `Linked as +${phone}.`);
}

/**
 * A dropped socket.
 *
 * The row the worker is looking at is never dismantled here: a QR image or a
 * pairing code stays exactly where it is, the linked number stays visible, and
 * only the status line changes. Only a device WhatsApp no longer trusts is
 * forgotten, and even then the account is not deleted.
 */
async function saveClose(accountId, outcome) {
  const detail = String(outcome?.detail || '').slice(0, 400);
  if (outcome?.kind === 'refused') forgetWaVersion();
  const row = await one(
    'SELECT status, phone_number, pairing_method FROM whatsapp_accounts WHERE id = ?',
    [accountId],
  );
  const wasLinked = Boolean(String(row?.phone_number || '').trim());
  const forgotten = forgetsDevice(outcome?.kind);
  const status = forgotten ? (wasLinked ? 'disconnected' : 'error') : 'connecting';

  await run(
    `UPDATE whatsapp_accounts
        SET status = ?, last_error = ?, updated_at = ?
      WHERE id = ?`,
    [status, detail, isoNow(), accountId],
  );
  sessions.delete(accountId);

  if (forgotten) {
    // The phone removed this device (or another device took the session over).
    // Those credentials can only fail to log in, so a new link starts clean.
    pairingFailures.delete(accountId);
    retryAfter.delete(accountId);
    await clearAuthState(accountId);
    await journal(accountId, outcome.kind, detail);
    return;
  }

  const failures = (pairingFailures.get(accountId) || 0) + 1;
  pairingFailures.set(accountId, failures);
  const delay = retryDelay(outcome, failures);
  retryAfter.set(accountId, Date.now() + delay);
  await journal(
    accountId,
    outcome?.kind === 'restart' ? 'reopening' : `closed (${outcome?.kind || 'retry'})`,
    `${detail} Next attempt in ${Math.round(delay / 1000)}s.`,
  );
}

/** How many times one account has dropped, so retries never spin. */
const pairingFailures = new Map();

const STOP = /^(stop|unsubscribe|opt ?out|cancel)$/i;
const START = /^(start|subscribe|opt ?in|join)$/i;

async function recordInbound(phone, text, pushName) {
  const now = isoNow();
  // Every number that writes to the platform joins its directory, whatever the
  // message says. Consent stays in whatsapp_audience; this is identity.
  await run(
    `INSERT INTO platform_contacts
      (id, phone, display_name, source, appearances, first_seen_at, last_seen_at, created_at, updated_at)
     VALUES (?, ?, ?, 'inbound', 1, ?, ?, ?, ?)
     ON CONFLICT(phone) DO UPDATE SET
       display_name = CASE WHEN excluded.display_name <> '' THEN excluded.display_name ELSE platform_contacts.display_name END,
       appearances = platform_contacts.appearances + 1,
       last_seen_at = excluded.last_seen_at,
       updated_at = excluded.updated_at`,
    [crypto.randomUUID(), phone, String(pushName || '').slice(0, 120), now, now, now, now],
  );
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

async function handleInbound(session, account, message) {
  const jid = message.key.remoteJid || '';
  try {
    if (jid.endsWith('@g.us')) {
      // A group is not a conversation with the platform, but whoever writes in
      // it is a phone number the account can reach, so it joins the directory.
      await rememberParticipant(
        account,
        [
          message.participantPn,
          message.key.participantAlt,
          message.key.participant,
          message.key.remoteJidAlt,
          message.participant,
        ],
        message.pushName,
      );
      return;
    }
  } catch (error) {
    log('group participant sync failed:', error?.message || error);
  }
  if (!jid.endsWith('@s.whatsapp.net')) return; // broadcasts and channels are never imported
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
    `SELECT w.id, w.worker_id, w.status, w.label, w.pairing_phone, w.pairing_method,
            w.pairing_code, w.pairing_requested_at, w.dispatch_group, w.link_reset_at
       FROM whatsapp_accounts w JOIN users u ON u.id = w.worker_id
      WHERE w.status <> 'disconnected' AND u.suspended_at IS NULL
      ORDER BY w.created_at ASC, w.id ASC`,
  );
}

/**
 * Divides the connected fleet into cohorts. The assignment is stable for a
 * given fleet size and is written back so the dashboards show each account's
 * group. Cohorts are what make several waiting advertisements progress at the
 * same time instead of one campaign consuming every account.
 */
async function assignGroups(accounts, groups) {
  const size = Math.min(5, Math.max(1, Number(groups) || 1));
  for (let index = 0; index < accounts.length; index += 1) {
    const group = (index % size) + 1;
    if (Number(accounts[index].dispatch_group) === group) continue;
    accounts[index].dispatch_group = group;
    await run('UPDATE whatsapp_accounts SET dispatch_group = ?, updated_at = ? WHERE id = ?', [
      group,
      isoNow(),
      accounts[index].id,
    ]).catch(() => undefined);
  }
}

/**
 * A cohort owns one advertisement until that advertisement has nothing left to
 * send. The assignment is stored, not recomputed from queue order every tick,
 * so a cohort cannot drift onto another campaign mid-cycle just because a
 * busier advertisement finished first. Only an advertisement with no queued or
 * in-flight messages releases its cohort, and that cohort then picks up the next
 * waiting advertisement — in order, one campaign at a time.
 */
async function syncDispatchAssignments(maxCohorts, fleetSize) {
  const ads = await all(
    `SELECT d.advertisement_id AS id
       FROM delivery_messages d
       JOIN advertisements a ON a.id = d.advertisement_id
      WHERE d.channel = 'whatsapp' AND d.status IN ('queued','submitting')
        AND a.paused_at IS NULL AND a.archived_at IS NULL
        AND EXISTS (
          SELECT 1 FROM advertisement_orders o
           WHERE o.advertisement_id = d.advertisement_id
             AND o.status = 'successful' AND o.campaign_status = 'active'
        )
      GROUP BY d.advertisement_id
      ORDER BY MIN(d.created_at) ASC`,
  );
  const withWork = new Set(ads.map((row) => row.id));
  // One group of workers per waiting advertisement, up to the configured
  // maximum and never more groups than accounts. One campaign therefore uses
  // the whole fleet, while several campaigns move forward side by side.
  const cohortCount = Math.max(
    1,
    Math.min(
      5,
      Number(maxCohorts) || 5,
      ads.length || 1,
      Math.max(1, Number(fleetSize) || 1),
    ),
  );

  const stored = await all('SELECT cohort, advertisement_id FROM dispatch_assignments');
  const taken = new Set();
  /** cohort -> advertisement id, for the cohorts that own a campaign right now */
  const laneByCohort = new Map();

  for (const row of stored) {
    const cohort = Number(row.cohort) || 0;
    const adId = String(row.advertisement_id || '');
    const usable =
      cohort >= 1 && cohort <= cohortCount && withWork.has(adId) && !taken.has(adId);
    if (!usable) {
      // The campaign finished (or the fleet shrank): free the cohort, never
      // hand it a different advertisement it has already been sending for.
      await run('DELETE FROM dispatch_assignments WHERE cohort = ?', [cohort]).catch(() => undefined);
      continue;
    }
    taken.add(adId);
    laneByCohort.set(cohort, adId);
  }

  const free = [];
  for (let cohort = 1; cohort <= cohortCount; cohort += 1) {
    if (!laneByCohort.has(cohort)) free.push(cohort);
  }
  for (const ad of ads) {
    if (!free.length) break;
    if (taken.has(ad.id)) continue;
    const cohort = free.shift();
    await run(
      `INSERT INTO dispatch_assignments (cohort, advertisement_id, assigned_at)
       VALUES (?, ?, ?)
       ON CONFLICT(cohort) DO UPDATE
         SET advertisement_id = excluded.advertisement_id, assigned_at = excluded.assigned_at`,
      [cohort, ad.id, isoNow()],
    ).catch((error) => log('lane assignment failed:', error?.message || error));
    taken.add(ad.id);
    laneByCohort.set(cohort, ad.id);
  }

  return { cohortCount, laneByCohort, activeAdvertisements: ads.length };
}

/**
 * A commission is recorded when the customer pays, but it stays on hold until
 * the campaign actually reaches someone. The first message WhatsApp accepts is
 * that moment.
 */
async function releaseAffiliateCommission(advertisementId) {
  await run(
    `UPDATE affiliate_commissions
        SET status = 'available', released_at = COALESCE(released_at, ?)
      WHERE advertisement_id = ? AND status = 'held'`,
    [isoNow(), advertisementId],
  ).catch((error) => log('affiliate release failed:', error?.message || error));
}

/** The shortest gap between any two WhatsApp sends from one account. */
const MIN_SEND_GAP_MS = 3 * 60_000;
/** A failed welcome waits before it is tried again, so retries never spin. */
const welcomeRetry = new Map();

/**
 * Sends the welcome message, with the worker's affiliate link, to a number the
 * moment it is linked. The row is claimed first, so a reconnect or a restart
 * can never send it twice.
 */
async function sendPendingWelcome(accountId) {
  const retryAt = welcomeRetry.get(accountId) || 0;
  if (retryAt > Date.now()) return;
  const claimed = await run(
    `UPDATE whatsapp_accounts SET welcome_sent_at = ?
      WHERE id = ? AND status = 'connected' AND welcome_sent_at IS NULL`,
    [isoNow(), accountId],
  );
  if (Number(claimed.rowsAffected) !== 1) return;

  const session = sessions.get(accountId);
  const account = await one(
    'SELECT id, worker_id, phone_number FROM whatsapp_accounts WHERE id = ?',
    [accountId],
  );
  if (!account?.phone_number || !session?.isReady()) {
    await run('UPDATE whatsapp_accounts SET welcome_sent_at = NULL WHERE id = ?', [accountId]);
    return;
  }

  try {
    const link = await affiliateLinkFor(account.worker_id);
    const cfg = await settings();
    // The exact affiliate share, not "a share": the worker is told what they earn.
    const percent = Math.round((Number(cfg.affiliateRateBps) || 0) / 100);
    const share = percent > 0 ? `${percent}% of what they spend` : 'a share of what they spend';
    const text = [
      'Welcome to Quick Ads 👋',
      '',
      'This number is linked and will deliver advertisements for local businesses.',
      '',
      'Keep this phone online with WhatsApp installed. Messages only go out while it stays connected.',
      '',
      'Your affiliate link:',
      link,
      '',
      `Share it with business owners. When someone joins with your link and runs an advertisement, you earn ${share}, every time they advertise.`,
      '',
      'Your dashboard shows every delivery, your balance and your withdrawals.',
    ].join('\n');
    // This is the one message that carries the company logo.
    await sendBrandedMessage(session, account.phone_number, text);
    welcomeRetry.delete(accountId);
    log(`account ${accountId} welcomed on +${account.phone_number}`);
  } catch (error) {
    welcomeRetry.set(accountId, Date.now() + 5 * 60_000);
    await run('UPDATE whatsapp_accounts SET welcome_sent_at = NULL WHERE id = ?', [accountId]).catch(
      () => undefined,
    );
    throw error;
  }
}

const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** The worker's affiliate link, creating their code the first time it is needed. */
async function affiliateLinkFor(workerId) {
  const current = await one('SELECT referral_code FROM users WHERE id = ?', [workerId]);
  let code = String(current?.referral_code || '').trim();
  for (let attempt = 0; !code && attempt < 4; attempt += 1) {
    let candidate = '';
    for (let index = 0; index < 8; index += 1) {
      candidate += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    try {
      await run(
        `UPDATE users SET referral_code = ?, updated_at = ?
          WHERE id = ? AND (referral_code IS NULL OR referral_code = '')`,
        [candidate, isoNow(), workerId],
      );
    } catch {
      continue; // That code is taken; another attempt picks a fresh one.
    }
    const saved = await one('SELECT referral_code FROM users WHERE id = ?', [workerId]);
    code = String(saved?.referral_code || '').trim();
  }
  return code
    ? `${appBaseUrl()}/register?ref=${encodeURIComponent(code)}`
    : `${appBaseUrl()}/register`;
}

async function lastSendAt(accountId) {
  const row = await one(
    `SELECT MAX(COALESCE(submitted_at, last_attempt_at)) AS at
       FROM delivery_messages
      WHERE worker_account_id = ?
        AND status IN ('submitted','accepted','delivered','unknown')`,
    [accountId],
  );
  const at = row?.at ? Date.parse(row.at) : 0;
  return Number.isFinite(at) ? at : 0;
}

/** Full directory refreshes run on connect and then every six hours. */
const DIRECTORY_SYNC_MS = 6 * 3_600_000;
const directorySyncedAt = new Map();

/**
 * Stores the groups and contacts of a connected account. It is deliberately
 * off the hot path: a slow directory read must never hold up delivery, and a
 * failure is retried on the next session tick.
 */
const directoryRunning = new Set();
const directoryRetryAt = new Map();

function syncDirectory(account, session) {
  if (!session?.isReady()) return;
  if (directoryRunning.has(account.id)) return;
  if (Date.now() < (directoryRetryAt.get(account.id) || 0)) return;
  if (Date.now() - (directorySyncedAt.get(account.id) || 0) < DIRECTORY_SYNC_MS) return;
  directoryRunning.add(account.id);
  void syncAccountDirectory(session.socket, account)
    .then(() => {
      directorySyncedAt.set(account.id, Date.now());
      directoryRetryAt.delete(account.id);
    })
    .catch((error) => {
      // A failed read is retried soon; it never counts as a finished sync.
      directoryRetryAt.set(account.id, Date.now() + 5 * 60_000);
      log(`directory sync failed for ${account.id}:`, error?.message || error);
    })
    .finally(() => directoryRunning.delete(account.id));
}

/** Keeps one live session per active account. */
async function syncSessions() {
  const accounts = await connectedAccounts();
  const active = new Set(accounts.map((account) => account.id));

  for (const account of accounts) {
    // A stopped attempt is not retried by itself. Retrying would only hammer
    // WhatsApp with credentials it has already refused, which is what got a
    // number rate-limited. Only "Start over" (or asking for a new code) puts
    // the account back into `connecting`.
    if (account.status === 'error') {
      const stopped = sessions.get(account.id);
      if (stopped) {
        await stopped.stop();
        sessions.delete(account.id);
      }
      continue;
    }
    const waiting = retryAfter.get(account.id);
    if (waiting && waiting > Date.now()) continue;
    const live = sessions.get(account.id);
    if (live && live.account?.pairing_method !== account.pairing_method) {
      // The worker switched between a QR code and a pairing code, so the live
      // socket is not the method the dashboard is showing any more.
      await live.stop();
      sessions.delete(account.id);
      retryAfter.delete(account.id);
    }
    const current = sessions.get(account.id);
    // "Start over" in the dashboard writes a new reset time. The live socket
    // still holds the old credentials in memory, so it is dropped and the
    // stored session forgotten; the next tick registers the device afresh and
    // the worker gets a new QR image or a new pairing code.
    if (current && account.link_reset_at && account.link_reset_at !== current.resetAt) {
      await current.stop();
      sessions.delete(account.id);
      retryAfter.delete(account.id);
      pairingFailures.delete(account.id);
      directorySyncedAt.delete(account.id);
      directoryRetryAt.delete(account.id);
      await clearAuthState(account.id);
      await run(
        `UPDATE whatsapp_accounts
            SET status = 'connecting', qr = '', qr_expires_at = NULL, pairing_code = '',
                pairing_requested_at = NULL, last_error = '', updated_at = ?
          WHERE id = ?`,
        [isoNow(), account.id],
      ).catch(() => undefined);
      await journal(account.id, 'start over', 'The worker asked for a fresh link.');
      continue;
    }
    if (current) {
      // The database row is the single source of truth for the code and the
      // phone number, so the live session always sees the latest values.
      current.account = { ...(current.account || {}), ...account };
      // An empty stored code on a pairing account that is still linking means
      // the worker asked for a fresh one, so WhatsApp is asked again. The
      // session itself guards against duplicate requests.
      if (account.pairing_method === 'pairing' && account.status !== 'connected') {
        void current.requestPairingCode(!account.pairing_code).catch(() => undefined);
      }
      syncDirectory(account, current);
      continue;
    }
    const session = new AccountSession(account, {
      onQr: (qr) => saveQr(account.id, qr),
      onPairingCode: (code) => savePairingCode(account.id, code),
      onPaired: async () => {
        // The phone accepted the code; WhatsApp is restarting the socket and
        // no new code may be requested from here on.
        await journal(account.id, 'code accepted', 'The phone confirmed the pairing code.');
        await run(
          `UPDATE whatsapp_accounts SET status = 'connecting', last_error = '', updated_at = ?
            WHERE id = ?`,
          [isoNow(), account.id],
        ).catch(() => undefined);
      },
      onHistory: (payload) =>
        saveHistory(account, payload).catch((error) =>
          log(`history sync failed for ${account.id}:`, error?.message || error),
        ),
      onPairingError: async (message) => {
        await journal(account.id, 'code refused', String(message || ''));
        await run(
          `UPDATE whatsapp_accounts SET last_error = ?, updated_at = ? WHERE id = ?`,
          [`Pairing code failed: ${message}`.slice(0, 400), isoNow(), account.id],
        ).catch(() => undefined);
      },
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
      onMessage: (message) => handleInbound(sessions.get(account.id), account, message),
      onContacts: (contacts) =>
        saveContacts(account, contacts).catch((error) =>
          log(`contact sync failed for ${account.id}:`, error?.message || error),
        ),
      onGroups: (groups) => {
        void (async () => {
          for (const group of groups) {
            try {
              await saveGroup(account, group);
            } catch (error) {
              log(`group sync failed for ${group?.id}:`, error?.message || error);
            }
          }
        })();
      },
      onGroupUpdate: (groupJid) => {
        void refreshGroup(sessions.get(account.id)?.socket, account, groupJid).catch((error) =>
          log(`group refresh failed for ${groupJid}:`, error?.message || error),
        );
      },
    });
    session.resetAt = account.link_reset_at || '';
    sessions.set(account.id, session);
    retryAfter.delete(account.id);
    await journal(account.id, 'opening', 'Opening a WhatsApp connection for this account.');
    try {
      await session.start();
    } catch (error) {
      sessions.delete(account.id);
      retryAfter.set(account.id, Date.now() + 30_000);
      // Opening a socket failed locally; the account stays in `connecting` so
      // it is tried again after the backoff above.
      await run(
        `UPDATE whatsapp_accounts SET status = 'connecting', last_error = ?, updated_at = ? WHERE id = ?`,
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

/**
 * How many messages this account has already sent today (queued/submitted/
 * accepted/delivered/unknown count). Used as a hard daily ceiling so no
 * number ever sends more than its configured allocation per day.
 */
async function sentToday(accountId) {
  const row = await one(
    `SELECT COUNT(*) AS total FROM delivery_messages
      WHERE worker_account_id = ? AND day_key = ?
        AND status NOT IN ('queued','rejected','skipped','duplicate')`,
    [accountId, dayKey()],
  );
  return Number(row?.total) || 0;
}

/**
 * Claims the oldest eligible message for the cohort's advertisement. There is
 * no fleet-wide fallback: a cohort only ever sends for the campaign it owns, so
 * recipients of one advertisement are never interleaved with another mid-cycle.
 */
async function claim(account, maxAttempts, advertisementId, cooldownCutoff) {
  const now = isoNow();
  const laneClause = advertisementId ? ' AND d.advertisement_id = ?' : '';
  const candidate = await one(
    `SELECT d.id
       FROM delivery_messages d
       JOIN advertisements a ON a.id = d.advertisement_id
      WHERE d.channel = 'whatsapp' AND d.status = 'queued'
        AND d.attempts < ?
        AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= ?)
        -- One message per advertisement per account inside the window.
        AND NOT EXISTS (
          SELECT 1 FROM delivery_messages s
           WHERE s.worker_account_id = ?
             AND s.advertisement_id = d.advertisement_id
             AND s.status IN ('submitted','accepted','delivered','unknown')
             AND COALESCE(s.submitted_at, s.last_attempt_at) >= ?
        )${laneClause}
        AND a.paused_at IS NULL AND a.archived_at IS NULL
        AND EXISTS (
          SELECT 1 FROM advertisement_orders o
           WHERE o.advertisement_id = d.advertisement_id
             AND o.status = 'successful' AND o.campaign_status = 'active'
        )
      ORDER BY d.created_at ASC LIMIT 1`,
    advertisementId
      ? [maxAttempts, now, account.id, cooldownCutoff, advertisementId]
      : [maxAttempts, now, account.id, cooldownCutoff],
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
    // Delivery has started for this advertisement, so the worker's held
    // commission can now become real, withdrawable money.
    await releaseAffiliateCommission(job.advertisement_id);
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
    const { cohortCount, laneByCohort, activeAdvertisements } = await syncDispatchAssignments(
      cfg.dispatchGroups,
      accounts.length,
    );
    await assignGroups(accounts, cohortCount);
    // One message per advertisement per account inside this window. It is six
    // hours while the fleet is free and twelve when more advertisements share
    // the same workers.
    const cutoff = new Date(
      Date.now() - windowHours(activeAdvertisements, cohortCount) * 3_600_000,
    ).toISOString();

    // A number linked a moment ago is welcomed as soon as it can send.
    const awaitingWelcome = await all(
      `SELECT id FROM whatsapp_accounts
        WHERE status = 'connected' AND welcome_sent_at IS NULL LIMIT 5`,
    );
    for (const row of awaitingWelcome) {
      if (!sessions.get(row.id)?.isReady()) continue;
      // A failed welcome must never hold up the delivery loop for the fleet.
      await sendPendingWelcome(row.id).catch((error) =>
        log('welcome message failed:', error?.message || error),
      );
    }

    for (const account of accounts) {
      const session = sessions.get(account.id);
      if (!session?.isReady()) continue;
      // Never two WhatsApp sends back to back from one number.
      if (Date.now() - (await lastSendAt(account.id)) < MIN_SEND_GAP_MS) continue;

      // Hard daily ceiling: an account never sends more than its configured
      // allocation (1 or 2) per day, to protect the number's quality rating
      // and avoid a ban. Matches the admin "messages per account / 24h" setting.
      if ((await sentToday(account.id)) >= cfg.dailyMessageMode) continue;

      // A group works the advertisement it owns first. When that campaign has
      // nobody left inside the window, the account helps another waiting
      // campaign instead of standing idle, so every worker always works.
      const cohort = Math.min(
        Math.max(1, Number(account.dispatch_group) || 1),
        cohortCount,
      );
      const lane = laneByCohort.get(cohort) || null;
      const job =
        (lane ? await claim(account, cfg.maxAttempts, lane, cutoff) : null) ||
        (await claim(account, cfg.maxAttempts, null, cutoff));
      if (!job) continue;
      await deliver(account, job, cfg);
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
  // The logo every advertisement carries is hosted, not bundled: put it in R2
  // once so WhatsApp can download it from its public URL.
  await ensureBrandLogo()
    .then((url) => log(`company logo ready at ${url}`))
    .catch((error) => log('company logo upload failed:', error?.message || error));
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
