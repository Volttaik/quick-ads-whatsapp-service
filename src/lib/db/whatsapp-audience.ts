import 'server-only';

import { all, isoNow, newId, one, run } from '@/lib/db/client';
import { normalizePhone } from '@/lib/phone';

/**
 * The opt-in audience for WhatsApp delivery.
 *
 * Consent is stored in whatsapp_audience. Only people who explicitly opted in
 * (an inbound message, or an opt-in request) and whose request the platform
 * approved are eligible. Group membership is never consent. An opt-out is
 * permanent until the contact sends START.
 */

export type AudienceCounts = {
  subscribed: number;
  pending: number;
  unsubscribed: number;
};

export async function audienceCounts(): Promise<AudienceCounts> {
  const rows = await all<{ consent_status: string; total: number }>(
    `SELECT consent_status, COUNT(*) AS total FROM whatsapp_audience GROUP BY consent_status`,
  );
  const map = new Map(rows.map((row) => [row.consent_status, Number(row.total) || 0]));
  return {
    subscribed: map.get('subscribed') || 0,
    pending: map.get('pending') || 0,
    unsubscribed: map.get('unsubscribed') || 0,
  };
}

/** Eligible recipients right now: consented, approved and never suppressed. */
export async function eligibleAudienceSize(): Promise<number> {
  const row = await one<{ total: number }>(
    `SELECT COUNT(*) AS total FROM whatsapp_audience
      WHERE consent_status = 'subscribed' AND approval_status = 'approved'`,
  );
  return Number(row?.total) || 0;
}

type Candidate = { phone: string; display_name: string | null };

/**
 * Picks recipients for one campaign and writes them to the durable queue.
 *
 * A recipient is skipped when they already have a row for this submission
 * (the UNIQUE(submission_id, phone) guard is the final defence), when they
 * unsubscribed, when their opt-in is not approved, or when another
 * advertisement reached them inside the last 24 hours. A failed row does not
 * reserve the number: the campaign is allowed to reach its purchased target.
 */
export async function enqueueRecipients(input: {
  submissionId: string;
  advertisementId: string;
  ownerId: string;
  limit: number;
}): Promise<number> {
  const limit = Math.max(0, Math.trunc(input.limit));
  if (!limit) return 0;

  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const candidates = await all<Candidate>(
    `SELECT a.phone, a.display_name
       FROM whatsapp_audience a
      WHERE a.consent_status = 'subscribed'
        AND a.approval_status = 'approved'
        AND NOT EXISTS (
          SELECT 1 FROM delivery_messages d
           WHERE d.submission_id = ? AND d.phone = a.phone
        )
        AND NOT EXISTS (
          SELECT 1 FROM delivery_messages r
           WHERE r.phone = a.phone
             AND r.advertisement_id <> ?
             AND r.channel = 'whatsapp'
             AND COALESCE(r.submitted_at, r.created_at) >= ?
             AND r.status NOT IN ('failed', 'rejected', 'skipped')
        )
      ORDER BY COALESCE(a.last_interaction_at, a.subscribed_at, a.created_at) DESC
      LIMIT ?`,
    [input.submissionId, input.advertisementId, dayAgo, limit],
  );

  const now = isoNow();
  const dayKey = now.slice(0, 10);
  let inserted = 0;
  for (const candidate of candidates) {
    const phone = normalizePhone(candidate.phone);
    if (!phone) continue;
    const result = await run(
      `INSERT OR IGNORE INTO delivery_messages
        (id, submission_id, advertisement_id, owner_id, contact_id, phone,
         customer_reference, provider, status, pages, cost_kobo, currency,
         channel, day_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?, 'baileys', 'queued', 1, 0, 'NGN', 'whatsapp', ?, ?, ?)`,
      [
        newId(),
        input.submissionId,
        input.advertisementId,
        input.ownerId,
        phone,
        `wa_${input.submissionId.replace(/-/g, '').slice(0, 12)}_${phone}`,
        dayKey,
        now,
        now,
      ],
    );
    inserted += Number(result.rowsAffected) || 0;
  }
  return inserted;
}

/** Records an inbound opt-in or an explicit START. */
export async function recordOptIn(input: { phone: string; displayName?: string; source?: string }) {
  const phone = normalizePhone(input.phone);
  if (!phone) return null;
  const now = isoNow();
  const existing = await one<{ id: string; consent_status: string }>(
    'SELECT id, consent_status FROM whatsapp_audience WHERE phone = ?',
    [phone],
  );
  if (!existing) {
    await run(
      `INSERT INTO whatsapp_audience
        (id, phone, display_name, consent_source, consent_status, subscribed_at,
         approval_status, approved_at, first_interacted_at, consent_at,
         subscription_status, last_interaction_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'subscribed', ?, 'pending', NULL, ?, ?, 'active', ?, ?, ?)`,
      [
        newId(),
        phone,
        (input.displayName || '').slice(0, 120),
        input.source || 'inbound_message',
        now,
        now,
        now,
        now,
        now,
        now,
      ],
    );
    return { phone, created: true };
  }
  await run(
    `UPDATE whatsapp_audience
        SET consent_status = 'subscribed', unsubscribed_at = NULL,
            subscribed_at = COALESCE(subscribed_at, ?), consent_at = COALESCE(consent_at, ?),
            first_interacted_at = COALESCE(first_interacted_at, ?),
            subscription_status = 'active', last_interaction_at = ?,
            display_name = CASE WHEN ? <> '' THEN ? ELSE display_name END,
            updated_at = ?
      WHERE phone = ?`,
    [now, now, now, now, (input.displayName || '').slice(0, 120), (input.displayName || '').slice(0, 120), now, phone],
  );
  return { phone, created: false };
}

/** Records STOP. The number is excluded from every future campaign. */
export async function recordOptOut(phoneValue: string) {
  const phone = normalizePhone(phoneValue);
  if (!phone) return null;
  const now = isoNow();
  await run(
    `UPDATE whatsapp_audience
        SET consent_status = 'unsubscribed', subscription_status = 'stopped',
            unsubscribed_at = ?, last_interaction_at = ?, updated_at = ?
      WHERE phone = ?`,
    [now, now, now, phone],
  );
  return { phone };
}

export async function isAudienceSubscribed(phoneValue: string) {
  const phone = normalizePhone(phoneValue);
  if (!phone) return false;
  const row = await one<{ consent_status: string }>(
    'SELECT consent_status FROM whatsapp_audience WHERE phone = ?',
    [phone],
  );
  return row?.consent_status === 'subscribed';
}
