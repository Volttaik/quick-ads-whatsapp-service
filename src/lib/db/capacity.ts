import 'server-only';

import { all, isoNow, one, run } from '@/lib/db/client';

/**
 * Delivery capacity.
 *
 * A connected account sends at most one message per advertisement inside a
 * six-to-twelve hour window. With one waiting advertisement the whole fleet
 * works it in six-hour steps; when several advertisements share the fleet the
 * window widens to twelve hours so every campaign keeps moving.
 *
 * The same rule is enforced by the WhatsApp runtime (whatsapp/index.mjs). This
 * module only mirrors it so the website can show an honest finish estimate and
 * keep each paid order's end date realistic.
 */

export const MAX_AD_GROUPS = 5;
export const MIN_WINDOW_HOURS = 6;
export const MAX_WINDOW_HOURS = 12;

export function windowHoursFor(activeAdvertisements: number, groups: number) {
  const ads = Math.max(1, Math.trunc(Number(activeAdvertisements)) || 1);
  const lanes = Math.max(1, Math.min(MAX_AD_GROUPS, Math.trunc(Number(groups)) || 1));
  const waves = Math.ceil(ads / lanes);
  return Math.min(MAX_WINDOW_HOURS, MIN_WINDOW_HOURS * waves);
}

export type FleetCapacity = {
  connectedAccounts: number;
  activeAdvertisements: number;
  groups: number;
  windowHours: number;
  /** Individual messages the fleet can deliver per day at this window. */
  messagesPerDay: number;
};

export async function fleetCapacity(
  groupsLimit: number = MAX_AD_GROUPS,
): Promise<FleetCapacity> {
  const [accounts, advertisements] = await Promise.all([
    one<{ total: number }>(
      `SELECT COUNT(*) AS total
         FROM whatsapp_accounts a JOIN users u ON u.id = a.worker_id
        WHERE a.status = 'connected' AND u.suspended_at IS NULL`,
    ),
    one<{ total: number }>(
      `SELECT COUNT(DISTINCT d.advertisement_id) AS total
         FROM delivery_messages d
         JOIN advertisements a ON a.id = d.advertisement_id
        WHERE d.channel = 'whatsapp' AND d.status IN ('queued', 'submitting')
          AND a.paused_at IS NULL AND a.archived_at IS NULL
          AND EXISTS (
            SELECT 1 FROM advertisement_orders o
             WHERE o.advertisement_id = d.advertisement_id
               AND o.status = 'successful' AND o.campaign_status = 'active'
          )`,
    ),
  ]);
  const connectedAccounts = Number(accounts?.total) || 0;
  const activeAdvertisements = Number(advertisements?.total) || 0;
  const groups = Math.max(
    1,
    Math.min(MAX_AD_GROUPS, groupsLimit, activeAdvertisements || 1, connectedAccounts || 1),
  );
  const windowHours = windowHoursFor(activeAdvertisements || 1, groups);
  return {
    connectedAccounts,
    activeAdvertisements,
    groups,
    windowHours,
    messagesPerDay: connectedAccounts * Math.floor(24 / windowHours),
  };
}

/** When the remaining messages finish at the current fleet and window. */
export function projectedFinishAt(
  remaining: number,
  capacity: FleetCapacity,
  from: Date = new Date(),
) {
  const left = Math.max(1, Math.trunc(Number(remaining)) || 1);
  const perWave = Math.max(1, capacity.connectedAccounts);
  const waves = Math.ceil(left / perWave);
  return new Date(from.getTime() + waves * capacity.windowHours * 3_600_000).toISOString();
}

/**
 * Keeps each paid order's finish date honest.
 *
 * The estimate moves earlier as workers connect and later when the fleet is
 * busy. When the estimate lands after the bought window, the window is
 * extended so a customer who paid for a quantity is not cut short by worker
 * availability. A campaign that has already reached its target is left alone.
 */
export async function syncCampaignWindows(
  now: string = isoNow(),
  groupsLimit: number = MAX_AD_GROUPS,
) {
  const capacity = await fleetCapacity(groupsLimit);
  if (capacity.connectedAccounts === 0) return { extended: 0, checked: 0 };

  const orders = await all<{
    id: string;
    advertisement_id: string;
    target_reach: number;
    ends_at: string | null;
  }>(
    `SELECT o.id, o.advertisement_id, o.target_reach, o.ends_at
       FROM advertisement_orders o
       JOIN advertisements a ON a.id = o.advertisement_id
      WHERE o.status = 'successful' AND o.campaign_status = 'active'
        AND a.paused_at IS NULL AND a.archived_at IS NULL`,
  );

  let extended = 0;
  for (const order of orders) {
    const target = Math.max(0, Number(order.target_reach) || 0);
    if (!target) continue;
    const reached = await one<{ total: number }>(
      `SELECT COUNT(*) AS total FROM delivery_messages
        WHERE advertisement_id = ? AND status = 'delivered'`,
      [order.advertisement_id],
    );
    const remaining = Math.max(0, target - (Number(reached?.total) || 0));
    if (!remaining) continue;

    const finish = projectedFinishAt(remaining, capacity);
    const endsAt =
      order.ends_at && Date.parse(order.ends_at) > Date.parse(finish)
        ? order.ends_at
        : finish;
    if (endsAt !== order.ends_at) extended += 1;
    await run(
      `UPDATE advertisement_orders
          SET projected_finish_at = ?, ends_at = ?, updated_at = ?
        WHERE id = ?`,
      [finish, endsAt, now, order.id],
    );
  }
  return { extended, checked: orders.length };
}
