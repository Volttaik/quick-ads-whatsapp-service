import { type NextRequest } from 'next/server';
import QRCode from 'qrcode';
import { errorResponse, json } from '@/lib/api';
import { requireWorker } from '@/lib/auth/admin';
import { all } from '@/lib/db/client';
import { getPlatformSettings } from '@/lib/db/platform-settings';
import {
  listWorkerAccounts,
  listWorkerWithdrawals,
  workerTotals,
} from '@/lib/db/workers';
import { maskPhone } from '@/lib/phone';
import { affiliateSummary } from '@/lib/db/affiliates';
import { fleetCapacity } from '@/lib/db/capacity';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Everything the worker dashboard shows, from database records only. */
export async function GET(_request: NextRequest) {
  try {
    const user = await requireWorker();
    if (user.role !== 'worker') {
      // An administrator viewing the worker area has no worker ledger.
      return json({
        worker: { id: user.id, name: user.name, email: user.email, role: user.role },
        totals: { accounts: 0, connectedAccounts: 0, messagesSent: 0, delivered: 0, earnedKobo: 0, committedKobo: 0, availableKobo: 0, affiliateKobo: 0 },
        accounts: [],
        withdrawals: [],
        deliveries: [],
        affiliate: null,
        settings: null,
      });
    }

    const [totals, accounts, withdrawals, settings, deliveries, affiliate] = await Promise.all([
      workerTotals(user.id),
      listWorkerAccounts(user.id),
      listWorkerWithdrawals(user.id),
      getPlatformSettings(),
      all<{
        status: string;
        submitted_at: string | null;
        delivered_at: string | null;
        title: string;
        phone: string;
      }>(
        `SELECT d.status, d.submitted_at, d.delivered_at, a.title, d.phone
           FROM delivery_messages d JOIN advertisements a ON a.id = d.advertisement_id
          WHERE d.worker_id = ? AND d.channel = 'whatsapp'
          ORDER BY d.created_at DESC LIMIT 25`,
        [user.id],
      ),
      affiliateSummary(user.id),
    ]);

    // One message per advertisement per account inside this window, so the
    // dashboard can tell the worker exactly how their phone is paced.
    const capacity = await fleetCapacity(settings.dispatchGroups);

    // The last few steps of each link attempt, so a number that does not link
    // shows what WhatsApp actually answered instead of just "it did not work".
    const accountIds = accounts.map((account) => account.id);
    const events = accountIds.length
      ? await all<{ account_id: string; step: string; detail: string; created_at: string }>(
          `SELECT account_id, step, detail, created_at FROM whatsapp_link_events
            WHERE account_id IN (${accountIds.map(() => '?').join(',')})
            ORDER BY created_at DESC LIMIT 60`,
          accountIds,
        )
      : [];
    const eventsByAccount = new Map<string, typeof events>();
    for (const event of events) {
      const list = eventsByAccount.get(event.account_id) || [];
      if (list.length < 4) list.push(event);
      eventsByAccount.set(event.account_id, list);
    }

    const accountsWithQr = await Promise.all(
      accounts.map(async (account) => ({
        ...account,
        qrImage:
          account.status !== 'connected' && account.qr
            ? await QRCode.toDataURL(account.qr, { margin: 1, width: 320 }).catch(() => '')
            : '',
        qr: undefined,
        events: (eventsByAccount.get(account.id) || []).map((event) => ({
          step: event.step,
          detail: event.detail,
          at: event.created_at,
        })),
      })),
    );

    return json({
      worker: { id: user.id, name: user.name, email: user.email, role: user.role },
      totals,
      accounts: accountsWithQr,
      withdrawals,
      affiliate,
      settings: {
        dailyMessageMode: settings.dailyMessageMode,
        rewardPerMessageKobo: settings.rewardPerMessageKobo,
        minimumWithdrawalKobo: settings.minimumWithdrawalKobo,
        messagingPaused: settings.messagingPaused,
        windowHours: capacity.windowHours,
        activeAdvertisements: capacity.activeAdvertisements,
      },
      deliveries: deliveries.map((row) => ({
        status: row.status,
        title: row.title,
        sentAt: row.submitted_at,
        deliveredAt: row.delivered_at,
        phone: maskPhone(row.phone),
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
