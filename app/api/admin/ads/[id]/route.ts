import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { ApiError, assertSameOrigin, errorResponse, json, parseBody } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/admin';
import { isoNow, one, run } from '@/lib/db/client';
import { recordCampaignEvent } from '@/lib/db/campaigns';
import { createNotification } from '@/lib/db/notifications';
import { requeueSubmission } from '@/lib/db/submissions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

const schema = z.object({ action: z.enum(['approve', 'reject', 'pause', 'resume']) });

/** Advertisement approval and campaign control. Platform staff only. */
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const { id } = await context.params;
    const input = await parseBody(request, schema);
    const ad = await one<{ id: string; owner_id: string; title: string; paused_at: string | null }>(
      'SELECT id, owner_id, title, paused_at FROM advertisements WHERE id = ? AND archived_at IS NULL',
      [id],
    );
    if (!ad) throw new ApiError(404, 'Advertisement not found.');
    const now = isoNow();

    if (input.action === 'approve') {
      const submission = await one<{ id: string; status: string }>(
        'SELECT id, status FROM advertisement_submissions WHERE advertisement_id = ? ORDER BY submitted_at DESC LIMIT 1',
        [id],
      );
      await run(
        `UPDATE advertisement_submissions SET approval_status = 'approved', available_at = ?, updated_at = ?
          WHERE advertisement_id = ?`,
        [now, now, id],
      );
      // Approving a campaign that an earlier rejection stopped must put it
      // back in the queue; otherwise it stays failed forever.
      if (submission && ['failed', 'cancelled'].includes(submission.status)) {
        await requeueSubmission(submission.id);
      }
      await run(
        `UPDATE advertisements SET status = CASE WHEN status = 'draft' THEN status ELSE 'pending' END, updated_at = ?
          WHERE id = ?`,
        [now, id],
      );
      await createNotification(ad.owner_id, {
        title: 'Advertisement approved',
        body: `“${ad.title}” was approved and is queued for WhatsApp delivery.`,
        kind: 'campaign',
      }).catch(() => undefined);
    } else if (input.action === 'reject') {
      await run(
        `UPDATE advertisement_submissions
            SET approval_status = 'rejected', status = 'failed', completed_at = ?,
                last_error = 'The advertisement was not approved by the platform.', updated_at = ?
          WHERE advertisement_id = ? AND status IN ('pending','processing')`,
        [now, now, id],
      );
      await createNotification(ad.owner_id, {
        title: 'Advertisement not approved',
        body: `“${ad.title}” was not approved for delivery. Contact support for details.`,
        kind: 'campaign',
      }).catch(() => undefined);
    } else if (input.action === 'pause') {
      await run('UPDATE advertisements SET paused_at = COALESCE(paused_at, ?), updated_at = ? WHERE id = ?', [
        now,
        now,
        id,
      ]);
    } else {
      await run('UPDATE advertisements SET paused_at = NULL, updated_at = ? WHERE id = ?', [now, id]);
    }

    await recordCampaignEvent({
      advertisementId: id,
      eventType:
        input.action === 'approve'
          ? 'advertisement_approved'
          : input.action === 'reject'
            ? 'advertisement_rejected'
            : input.action === 'pause'
              ? 'advertisement_paused'
              : 'advertisement_resumed',
      eventKey: `admin_${input.action}:${id}:${now}`,
      metadata: { actor: 'administrator' },
      at: now,
    }).catch(() => undefined);

    return json({ ok: true, action: input.action });
  } catch (error) {
    return errorResponse(error);
  }
}
