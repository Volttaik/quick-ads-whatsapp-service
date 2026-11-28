import { dayKey, isoNow, one, run } from './db.mjs';

/**
 * Applies WhatsApp delivery acknowledgements to the delivery ledger and the
 * worker's earnings.
 *
 * A message is paid only once WhatsApp confirms delivery or read. The update
 * is idempotent and a delivered row is never downgraded, so a replayed
 * acknowledgement, a restart or two overlapping events cannot create a second
 * reward.
 */
export async function applyReceipt(messageId, level, rewardKobo) {
  if (!messageId || !['delivered', 'read', 'failed'].includes(level)) {
    return { updated: false };
  }
  const now = isoNow();

  if (level === 'failed') {
    const result = await run(
      `UPDATE delivery_messages
          SET status = 'failed', provider_status = 'failed',
              error = CASE WHEN error = '' THEN 'WhatsApp reported the message could not be delivered.' ELSE error END,
              updated_at = ?
        WHERE provider_message_id = ? AND status <> 'delivered'`,
      [now, messageId],
    );
    return { updated: Number(result.rowsAffected) > 0, rewarded: false };
  }

  // Only a row that is still awaiting its first delivery confirmation can
  // change and earn. An already-delivered row matches nothing, so a repeated
  // or out-of-order acknowledgement never pays a second time.
  const result = await run(
    `UPDATE delivery_messages
        SET status = 'delivered', provider_status = ?, delivered_at = COALESCE(delivered_at, ?),
            verified_at = COALESCE(verified_at, ?), reward_kobo = ?,
            error = '', day_key = COALESCE(day_key, ?), updated_at = ?
      WHERE provider_message_id = ? AND status IN ('submitted','accepted')
        AND verified_at IS NULL`,
    [level, now, now, Math.max(0, Number(rewardKobo) || 0), dayKey(), now, messageId],
  );
  if (Number(result.rowsAffected) === 0) return { updated: false, rewarded: false };

  const row = await one(
    'SELECT id, worker_id, reward_kobo FROM delivery_messages WHERE provider_message_id = ?',
    [messageId],
  );
  if (!row?.worker_id || Number(row.reward_kobo) <= 0) return { updated: true, rewarded: false };

  await run(
    `INSERT OR IGNORE INTO worker_ledger
      (id, worker_id, kind, amount_kobo, delivery_id, description, created_at)
     VALUES (?, ?, 'earning', ?, ?, 'Verified WhatsApp delivery', ?)`,
    [crypto.randomUUID(), row.worker_id, Number(row.reward_kobo), row.id, now],
  );
  return { updated: true, rewarded: true };
}
