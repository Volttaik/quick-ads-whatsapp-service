import { errorResponse, json } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/admin';
import { all } from '@/lib/db/client';
import { getPlatformSettings } from '@/lib/db/platform-settings';
import { deliveryQueueStats } from '@/lib/db/submissions';
import {
  listAllWithdrawals,
  listWorkers,
  platformCounts,
} from '@/lib/db/workers';
import { audienceCounts } from '@/lib/db/whatsapp-audience';
import { platformAffiliateSummary } from '@/lib/db/affiliates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Administration data. Every figure is read from the database, none is invented. */
export async function GET() {
  try {
    await requireAdmin();
    const [counts, settings, workers, withdrawals, queue, audience, ads, failed, accounts, affiliates] =
      await Promise.all([
        platformCounts(),
        getPlatformSettings(),
        listWorkers(),
        listAllWithdrawals(),
        deliveryQueueStats(),
        audienceCounts(),
        all<{
          id: string;
          title: string;
          status: string;
          approval_status: string | null;
          paused_at: string | null;
          owner_name: string;
          owner_email: string;
          submitted_at: string | null;
          target_reach: number | null;
          delivered: number;
          failed: number;
        }>(
          `SELECT a.id, a.title, a.status, s.approval_status, a.paused_at,
                  u.name AS owner_name, u.email AS owner_email,
                  s.submitted_at, o.target_reach,
                  (SELECT COUNT(*) FROM delivery_messages d
                    WHERE d.advertisement_id = a.id AND d.status = 'delivered') AS delivered,
                  (SELECT COUNT(*) FROM delivery_messages d
                    WHERE d.advertisement_id = a.id AND d.status IN ('failed','rejected')) AS failed
             FROM advertisements a
             JOIN users u ON u.id = a.owner_id
             LEFT JOIN advertisement_submissions s ON s.advertisement_id = a.id
             LEFT JOIN advertisement_orders o ON o.advertisement_id = a.id
            WHERE a.archived_at IS NULL
            ORDER BY a.created_at DESC LIMIT 60`,
        ),
        all<{
          id: string;
          phone: string;
          error: string;
          created_at: string;
          title: string;
          worker_name: string | null;
        }>(
          `SELECT d.id, d.phone, d.error, d.created_at, a.title, u.name AS worker_name
             FROM delivery_messages d
             JOIN advertisements a ON a.id = d.advertisement_id
             LEFT JOIN users u ON u.id = d.worker_id
            WHERE d.channel = 'whatsapp' AND d.status IN ('failed','rejected','unknown')
            ORDER BY d.updated_at DESC LIMIT 40`,
        ),
        all<{
          id: string;
          label: string;
          phone_number: string;
          status: string;
          last_error: string;
          messages_sent: number;
          worker_name: string;
          worker_email: string;
        }>(
          `SELECT w.id, w.label, w.phone_number, w.status, w.last_error, w.messages_sent,
                  u.name AS worker_name, u.email AS worker_email
             FROM whatsapp_accounts w JOIN users u ON u.id = w.worker_id
            WHERE w.status <> 'disconnected'
            ORDER BY w.created_at DESC LIMIT 100`,
        ),
        platformAffiliateSummary(),
      ]);

    return json({
      counts,
      settings,
      workers,
      withdrawals,
      queue,
      audience,
      affiliates,
      ads: ads.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        approvalStatus: row.approval_status || 'approved',
        paused: Boolean(row.paused_at),
        ownerName: row.owner_name,
        ownerEmail: row.owner_email,
        submittedAt: row.submitted_at,
        targetReach: Number(row.target_reach) || 0,
        delivered: Number(row.delivered) || 0,
        failed: Number(row.failed) || 0,
      })),
      failedDeliveries: failed.map((row) => ({
        id: row.id,
        phone: row.phone,
        error: row.error,
        at: row.created_at,
        title: row.title,
        workerName: row.worker_name,
      })),
      accounts: accounts.map((row) => ({
        id: row.id,
        label: row.label,
        phoneNumber: row.phone_number,
        status: row.status,
        lastError: row.last_error,
        messagesSent: Number(row.messages_sent) || 0,
        workerName: row.worker_name,
        workerEmail: row.worker_email,
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
