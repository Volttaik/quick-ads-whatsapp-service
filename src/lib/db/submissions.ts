import 'server-only';

import { ApiError } from '@/lib/api';
import { all, isoNow, one, run } from '@/lib/db/client';
import { createNotification } from '@/lib/db/notifications';
import { expireEndedCampaigns, recordCampaignEvent, utcDayKey } from '@/lib/db/campaigns';
import { getPlatformSettings } from '@/lib/db/platform-settings';
import { syncCampaignWindows } from '@/lib/db/capacity';
import { enqueueRecipients, eligibleAudienceSize } from '@/lib/db/whatsapp-audience';
import type { SubmissionStatus, SubmissionSummary } from '@/lib/types';

/**
 * The campaign queue.
 *
 * The website owns everything a customer paid for: the submission lifecycle,
 * the purchased target, the approved advertisement and the opt-in audience.
 * The Baileys delivery runtime claims the queued messages, sends them from a
 * connected worker account and reports the real WhatsApp result. Nothing here
 * depends on a browser session or a frontend timer.
 */

const RECONCILE_HOLD_MS = 2 * 60_000;
const STALE_SUBMITTING_MINUTES = 10;

export type SubmissionRow = {
  id: string;
  advertisement_id: string;
  owner_id: string;
  status: SubmissionStatus;
  attempts: number;
  max_attempts: number;
  available_at: string | null;
  approval_status: string;
  completed_at: string | null;
  distribution_summary: string;
  last_error: string;
  submitted_at: string;
  created_at: string;
  updated_at: string;
};

export type CampaignWorkRow = {
  submission_id: string;
  advertisement_id: string;
  owner_id: string;
  submission_status: SubmissionStatus;
  attempts: number;
  max_attempts: number;
  title: string;
  target_reach: number;
  ends_at: string | null;
  order_id: string;
};

export type DistributionSummary = SubmissionSummary;

/** Statement used by payment verification so an ad can never exist without its queue row. */
export function submissionInsertStatement(
  advertisementId: string,
  ownerId: string,
  now: string,
): { sql: string; args: string[] } {
  return {
    sql: `INSERT INTO advertisement_submissions
      (id, advertisement_id, owner_id, status, submitted_at, available_at, created_at, updated_at)
      VALUES (?, ?, ?, 'pending', ?, ?, ?, ?)`,
    args: [crypto.randomUUID(), advertisementId, ownerId, now, now, now, now],
  };
}

export function parseSummary(raw: string | null | undefined): SubmissionSummary {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as SubmissionSummary) : {};
  } catch {
    return {};
  }
}

/**
 * A message whose send outcome was never confirmed is parked, not retried:
 * a duplicate advertisement is worse than an honest gap. The unique
 * (submission_id, phone) guard would block the retry anyway.
 */
async function parkStaleSends(now: string) {
  const cutoff = new Date(Date.now() - STALE_SUBMITTING_MINUTES * 60_000).toISOString();
  await run(
    `UPDATE delivery_messages
        SET status = 'unknown', provider_status = 'unknown',
            error = 'The WhatsApp send outcome was unknown after a restart; it was not retried to avoid a duplicate.',
            next_attempt_at = NULL, updated_at = ?
      WHERE status = 'submitting' AND COALESCE(last_attempt_at, created_at) < ?`,
    [now, cutoff],
  );
}

export async function refreshCampaignSummary(submissionId: string): Promise<DistributionSummary> {
  const rows = await all<{ status: string; total: number }>(
    `SELECT status, COUNT(*) AS total FROM delivery_messages
      WHERE submission_id = ? AND channel = 'whatsapp' GROUP BY status`,
    [submissionId],
  );
  const byStatus = new Map(rows.map((row) => [row.status, Number(row.total) || 0]));
  const sent = ['submitted', 'accepted', 'delivered'].reduce(
    (sum, status) => sum + (byStatus.get(status) || 0),
    0,
  );
  const delivered = byStatus.get('delivered') || 0;
  const failed = (byStatus.get('failed') || 0) + (byStatus.get('rejected') || 0);
  const pending =
    (byStatus.get('queued') || 0) +
    (byStatus.get('submitting') || 0) +
    (byStatus.get('submitted') || 0) +
    (byStatus.get('accepted') || 0);

  const order = await one<{ target_reach: number }>(
    `SELECT o.target_reach FROM advertisement_orders o
       JOIN advertisement_submissions s ON s.advertisement_id = o.advertisement_id
      WHERE s.id = ?`,
    [submissionId],
  );
  const target = Number(order?.target_reach) || 0;
  return {
    total: rows.reduce((sum, row) => sum + (Number(row.total) || 0), 0),
    sent,
    delivered,
    failed,
    pending,
    unknown: byStatus.get('unknown') || 0,
    skipped: byStatus.get('skipped') || 0,
    target,
    uniqueReached: delivered,
    shortfall: target > 0 ? Math.max(0, target - delivered) : 0,
    deliveryRate: sent > 0 ? Math.round((delivered / sent) * 1000) / 10 : 0,
  };
}

async function finalizeCampaign(input: {
  campaign: CampaignWorkRow;
  outcome: 'published' | 'failed' | 'expired';
  reason: string;
  summary: DistributionSummary;
}) {
  const now = isoNow();
  const { campaign, summary } = input;
  await run(
    `UPDATE advertisement_submissions
        SET status = ?, completed_at = ?, distribution_summary = ?, last_error = ?, updated_at = ?
      WHERE id = ? AND status IN ('pending','processing')`,
    [
      input.outcome === 'failed' ? 'failed' : 'published',
      now,
      JSON.stringify(summary),
      input.reason.slice(0, 2000),
      now,
      campaign.submission_id,
    ],
  );
  await run(
    `UPDATE advertisement_orders SET campaign_status = ?, updated_at = ? WHERE id = ?`,
    [
      input.outcome === 'expired' ? 'expired' : input.outcome === 'failed' ? 'failed' : 'completed',
      now,
      campaign.order_id,
    ],
  );
  if (input.outcome !== 'failed') {
    await run(
      `UPDATE advertisements SET status = 'active', published_at = COALESCE(published_at, ?), updated_at = ?
        WHERE id = ?`,
      [now, now, campaign.advertisement_id],
    );
  }
  await recordCampaignEvent({
    advertisementId: campaign.advertisement_id,
    eventType:
      input.outcome === 'expired'
        ? 'campaign_expired'
        : input.outcome === 'failed'
          ? 'campaign_failed'
          : 'campaign_completed',
    eventKey: `campaign_end:${campaign.order_id}:${input.outcome}`,
    metadata: {
      delivered: summary.delivered || 0,
      target: summary.target || 0,
      shortfall: summary.shortfall || 0,
      failed: summary.failed || 0,
      reason: input.reason,
    },
    at: now,
  }).catch(() => undefined);
  await createNotification(campaign.owner_id, {
    title:
      input.outcome === 'failed'
        ? 'Campaign could not continue'
        : input.outcome === 'expired'
          ? 'Campaign period ended'
          : 'Campaign completed',
    body:
      input.outcome === 'failed'
        ? input.reason
        : `WhatsApp campaign finished: ${summary.delivered || 0} confirmed deliveries${
            summary.failed ? `, ${summary.failed} failed` : ''
          }.`,
    kind: 'system',
  }).catch(() => undefined);
}

async function activeCampaigns(now: string, limit: number): Promise<CampaignWorkRow[]> {
  return all<CampaignWorkRow>(
    `SELECT s.id AS submission_id, s.advertisement_id, s.owner_id,
            s.status AS submission_status, s.attempts, s.max_attempts,
            a.title, o.id AS order_id, o.target_reach, o.ends_at
       FROM advertisement_submissions s
       JOIN advertisements a ON a.id = s.advertisement_id
       JOIN advertisement_orders o ON o.advertisement_id = s.advertisement_id
      WHERE s.status IN ('pending', 'processing')
        AND s.attempts < s.max_attempts
        AND s.approval_status = 'approved'
        AND (s.available_at IS NULL OR s.available_at <= ?)
        AND a.paused_at IS NULL AND a.archived_at IS NULL
        AND o.status = 'successful'
        AND (o.starts_at IS NULL OR o.starts_at <= ?)
        AND (o.ends_at IS NULL OR o.ends_at > ?)
      ORDER BY COALESCE(s.available_at, s.submitted_at) ASC, s.submitted_at ASC
      LIMIT ?`,
    [now, now, now, limit],
  );
}

/**
 * Tops up every due campaign and finalises the ones that are done.
 *
 * Idempotency: recipients are only inserted while the campaign is below its
 * purchased target, and UNIQUE(submission_id, phone) makes a repeated tick
 * harmless. Running twice never sends or rewards twice.
 */
export async function reconcileCampaigns(): Promise<{
  campaigns: number;
  queued: number;
  finalized: number;
}> {
  const settings = await getPlatformSettings();
  const now = isoNow();
  await parkStaleSends(now);
  // Worker availability decides the finish date before a campaign is expired:
  // a paid quantity is extended rather than cut short because the fleet was
  // small, and the estimate moves earlier as more workers connect.
  await syncCampaignWindows(now, settings.dispatchGroups).catch(() => undefined);
  await expireEndedCampaigns(now).catch(() => undefined);

  if (settings.messagingPaused) return { campaigns: 0, queued: 0, finalized: 0 };

  const campaigns = await activeCampaigns(now, 50);
  let queued = 0;
  let finalized = 0;

  for (const campaign of campaigns) {
    const counts = await all<{ status: string; total: number }>(
      `SELECT status, COUNT(*) AS total FROM delivery_messages
        WHERE submission_id = ? AND channel = 'whatsapp' GROUP BY status`,
      [campaign.submission_id],
    );
    const map = new Map(counts.map((row) => [row.status, Number(row.total) || 0]));
    const delivered = map.get('delivered') || 0;
    const blocked =
      (map.get('failed') || 0) + (map.get('rejected') || 0) + (map.get('skipped') || 0);
    const queuedNow = (map.get('queued') || 0) + (map.get('submitting') || 0);
    const inflight = (map.get('submitted') || 0) + (map.get('accepted') || 0);
    const unknown = map.get('unknown') || 0;
    const consumed = [...map.entries()]
      .filter(([status]) => !['failed', 'rejected', 'skipped'].includes(status))
      .reduce((sum, [, total]) => sum + total, 0);
    const target = Math.max(0, Number(campaign.target_reach) || 0);
    const summary = await refreshCampaignSummary(campaign.submission_id);

    if (target > 0 && delivered >= target) {
      await finalizeCampaign({
        campaign,
        outcome: 'published',
        reason: 'The purchased delivery target was reached.',
        summary,
      });
      finalized += 1;
      continue;
    }

    const expired = Boolean(campaign.ends_at && Date.parse(campaign.ends_at) <= Date.now());
    if (expired) {
      await finalizeCampaign({
        campaign,
        outcome: 'expired',
        reason: 'The purchased campaign period ended.',
        summary,
      });
      finalized += 1;
      continue;
    }

    // Keep a modest pipeline queued rather than writing the whole package at
    // once; the bot drains it continuously.
    const pipeline = Math.max(settings.batchSize * 2, 10);
    const remaining = target > 0 ? Math.max(0, target - consumed) : pipeline;
    let added = 0;
    if (queuedNow < pipeline && remaining > 0) {
      added = await enqueueRecipients({
        submissionId: campaign.submission_id,
        advertisementId: campaign.advertisement_id,
        ownerId: campaign.owner_id,
        limit: Math.min(remaining, pipeline - queuedNow, 200),
      });
      queued += added;
      if (added > 0) {
        await run(
          `UPDATE advertisement_submissions SET status = 'processing', updated_at = ? WHERE id = ?`,
          [isoNow(), campaign.submission_id],
        );
      }
    }

    // Nothing queued, nothing awaiting a receipt and no opted-in recipient
    // left: the reachable audience is exhausted. A recipient inside the 24h
    // frequency window is still reachable later, so "nothing was added this
    // tick" must never finish a campaign early.
    const audienceLeft = await eligibleAudienceSize();
    const nothingLeft =
      queuedNow === 0 && inflight === 0 && (remaining === 0 || audienceLeft === 0);
    if (nothingLeft) {
      await finalizeCampaign({
        campaign,
        outcome: 'published',
        reason:
          remaining === 0
            ? `Distribution finished with ${delivered} confirmed deliver${delivered === 1 ? 'y' : 'ies'}.`
            : `Distribution finished with ${delivered} confirmed deliveries; the opted-in audience did not have enough eligible recipients for the remaining ${remaining}.`,
        summary,
      });
      finalized += 1;
      continue;
    }

    await run(
      `UPDATE advertisement_submissions
          SET status = 'processing', available_at = ?, distribution_summary = ?, updated_at = ?
        WHERE id = ? AND status IN ('pending','processing')`,
      [
        new Date(Date.now() + RECONCILE_HOLD_MS).toISOString(),
        JSON.stringify(summary),
        now,
        campaign.submission_id,
      ],
    );

    await recordCampaignEvent({
      advertisementId: campaign.advertisement_id,
      eventType: 'batch_scheduled',
      eventKey: `wa_tick:${campaign.submission_id}:${utcDayKey(new Date())}:${summary.sent}:${blocked}:${unknown}`,
      metadata: {
        delivered: summary.delivered,
        failed: summary.failed,
        pending: summary.pending,
        availableAt: new Date(Date.now() + RECONCILE_HOLD_MS).toISOString(),
      },
      at: now,
    }).catch(() => undefined);
  }

  return { campaigns: campaigns.length, queued, finalized };
}

/** Queue counters for the administration dashboard. */
export async function deliveryQueueStats() {
  const row = await one<Record<string, number>>(
    `SELECT
       COUNT(*) AS total,
       COALESCE(SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END), 0) AS queued,
       COALESCE(SUM(CASE WHEN status = 'submitting' THEN 1 ELSE 0 END), 0) AS submitting,
       COALESCE(SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END), 0) AS submitted,
       COALESCE(SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END), 0) AS delivered,
       COALESCE(SUM(CASE WHEN status IN ('failed','rejected') THEN 1 ELSE 0 END), 0) AS failed,
       COALESCE(SUM(CASE WHEN status = 'unknown' THEN 1 ELSE 0 END), 0) AS unknown
     FROM delivery_messages WHERE channel = 'whatsapp'`,
  );
  return {
    total: Number(row?.total) || 0,
    queued: Number(row?.queued) || 0,
    submitting: Number(row?.submitting) || 0,
    submitted: Number(row?.submitted) || 0,
    delivered: Number(row?.delivered) || 0,
    failed: Number(row?.failed) || 0,
    unknown: Number(row?.unknown) || 0,
  };
}

export async function requeueSubmission(id: string) {
  const row = await one<SubmissionRow>('SELECT * FROM advertisement_submissions WHERE id = ?', [id]);
  if (!row) throw new ApiError(404, 'Campaign not found.');
  if (!['failed', 'cancelled'].includes(row.status)) {
    throw new ApiError(409, 'Only failed or cancelled campaigns can be requeued.');
  }
  const now = isoNow();
  await run(
    `UPDATE advertisement_submissions
        SET status = 'pending', attempts = 0, available_at = ?, completed_at = NULL,
            last_error = '', updated_at = ?
      WHERE id = ?`,
    [now, now, id],
  );
  // A number whose delivery genuinely failed may be retried. Delivered and
  // unverified rows are left alone so nothing is sent twice.
  await run(
    `UPDATE delivery_messages SET status = 'queued', next_attempt_at = ?, error = '', updated_at = ?
      WHERE submission_id = ? AND status IN ('failed','rejected') AND attempts < 3`,
    [now, now, id],
  );
  return { ok: true };
}
