import { isoNow, run } from './db.mjs';

/**
 * The linking layer: how one worker account goes from "not linked" to "this
 * phone delivers".
 *
 * Linking is a single, explicit state machine, and every transition is written
 * to `whatsapp_link_events`. Nothing about it is implicit: when a number does
 * not link, the journal says exactly which step WhatsApp answered and with
 * what code, instead of only leaving "it did not work" on the dashboard.
 *
 * States (the `status` column of `whatsapp_accounts`):
 *
 *   connecting  a socket is being opened, or a QR/code is being prepared
 *   qr          either a QR image or a pairing code is on the worker's screen
 *   connected   WhatsApp accepted the device and the number is live
 *   error       the attempt stopped and the worker can start over
 *   disconnected the device was removed, or the worker unlinked it
 */

/** WhatsApp's "restart required" close. Always follows a successful link. */
export const RESTART_REQUIRED = 515;

/**
 * How long one QR reference is usable. Baileys emits a fresh reference every
 * time this runs out, on the same socket, so the image on screen is replaced
 * rather than disappearing.
 */
export const QR_LIFETIME_MS = 60_000;

/**
 * How long a pairing code is reused before a new one is asked for. WhatsApp
 * refuses a second request for the same number with `429 rate-overlimit` while
 * the first code is still live, and the code then on screen is not one
 * WhatsApp registered.
 */
export const CODE_LIFETIME_MS = 2 * 60_000;

/** Journal rows kept per account. Older history has no diagnostic value. */
const EVENTS_PER_ACCOUNT = 200;

/**
 * Records one step of a link attempt.
 *
 * A journal write must never break linking, so a failure here is only logged.
 */
export async function journal(accountId, step, detail = '') {
  const id = String(accountId || '');
  const name = String(step || '').slice(0, 60);
  const note = String(detail || '').slice(0, 400);
  try {
    await run(
      `INSERT INTO whatsapp_link_events (id, account_id, step, detail, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), id, name, note, isoNow()],
    );
    await run(
      `DELETE FROM whatsapp_link_events
        WHERE account_id = ?
          AND id NOT IN (
            SELECT id FROM whatsapp_link_events
             WHERE account_id = ? ORDER BY created_at DESC LIMIT ?
          )`,
      [id, id, EVENTS_PER_ACCOUNT],
    );
  } catch (error) {
    console.warn('[whatsapp] link journal write failed:', error?.message || error);
  }
  console.log(`[whatsapp] link ${id} ${name}${note ? `: ${note}` : ''}`);
}

/**
 * What a closed connection means.
 *
 * `kind` is one of: restart | loggedOut | replaced | refused | server | retry.
 * `retryMs` is how long to wait before opening a new socket; a post-link
 * restart is immediate, a real refusal backs off so a retry loop never looks
 * like abuse.
 */

/**
 * Classifies a closed connection.
 *
 * The distinction that matters: `515` means WhatsApp *finished* linking and is
 * asking the client to reopen the socket — waiting eight seconds there is what
 * made a freshly scanned QR look like a failed link. Every other code is a
 * real stop.
 */
export function describeClose(statusCode, message) {
  const code = Number(statusCode) || 0;
  const text = String(message || '').trim() || 'The WhatsApp connection closed.';

  if (code === RESTART_REQUIRED) {
    return {
      kind: 'restart',
      retryMs: 500,
      detail: 'WhatsApp is reopening the connection after linking this device.',
    };
  }
  if (code === 401 || code === 403) {
    return {
      kind: 'loggedOut',
      retryMs: 0,
      detail: 'WhatsApp signed this device out. Start over to link it again.',
    };
  }
  if (code === 440) {
    return {
      kind: 'replaced',
      retryMs: 60_000,
      detail: 'Another device took over this WhatsApp session. Start over to link it again.',
    };
  }
  if (code === 405) {
    return {
      kind: 'refused',
      retryMs: 10_000,
      detail: 'WhatsApp refused this client version. Retrying with the current WhatsApp Web version.',
    };
  }
  if (/stream:error|Connection Terminated by Server|Connection Failure/i.test(text)) {
    return {
      kind: 'server',
      retryMs: 15_000,
      detail: 'WhatsApp closed the connection. Reopening it.',
    };
  }
  return { kind: 'retry', retryMs: 4_000, detail: text.slice(0, 400) };
}

/** True when a close means WhatsApp no longer trusts this device. */
export function forgetsDevice(kind) {
  return kind === 'loggedOut' || kind === 'replaced';
}

/**
 * Backoff for a repeated close. The first stop after a failure waits the
 * outcome's own delay; each further failure doubles it, up to a minute. A
 * post-link restart never backs off.
 */
export function retryDelay(outcome, consecutive) {
  if (outcome.kind === 'restart') return outcome.retryMs;
  if (!outcome.retryMs) return 0;
  const steps = Math.max(0, Math.min(Number(consecutive) || 1, 4) - 1);
  return Math.min(60_000, outcome.retryMs * 2 ** steps);
}
