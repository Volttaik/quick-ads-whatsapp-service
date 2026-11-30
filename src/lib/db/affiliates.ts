import 'server-only';

import { all, isoNow, newId, one, run } from '@/lib/db/client';
import { getPlatformSettings } from '@/lib/db/platform-settings';
import { appBaseUrl } from '@/lib/public-url';

/**
 * Worker affiliates.
 *
 * Every worker owns a referral code. A customer who registers with that code
 * is linked to the worker for life, and every advertisement that customer pays
 * for earns the worker `affiliate_rate_bps` of the amount paid. Nothing is
 * pooled: the balance grows only with the customers that worker introduced, so
 * a worker with 100 buyers earns on all 100 of them.
 *
 * Attribution happens once, at registration, and the commission is written once
 * per order (UNIQUE(order_id)), so a replayed payment callback can never pay a
 * commission twice.
 *
 * A commission starts life as 'held': the advertiser has paid, but the campaign
 * has not reached anyone yet. The delivery runtime flips it to 'available' when
 * the first message for that advertisement is accepted by WhatsApp, and only
 * 'available' commissions count toward the worker's withdrawable balance.
 */

const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function randomCode(length = 8) {
  let code = '';
  for (let index = 0; index < length; index += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export type AffiliateCommission = {
  id: string;
  orderId: string;
  advertisementId: string;
  orderAmountKobo: number;
  commissionKobo: number;
  rateBps: number;
  status: 'held' | 'available' | 'reversed';
  customerName: string;
  createdAt: string;
  releasedAt: string | null;
};

/** Returns the worker's code, creating a unique one the first time it is needed. */
export async function ensureReferralCode(userId: string): Promise<string> {
  const row = await one<{ referral_code: string | null }>(
    'SELECT referral_code FROM users WHERE id = ?',
    [userId],
  );
  if (row?.referral_code) return row.referral_code;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = randomCode();
    const taken = await one<{ id: string }>('SELECT id FROM users WHERE referral_code = ?', [code]);
    if (taken) continue;
    await run('UPDATE users SET referral_code = ?, updated_at = ? WHERE id = ? AND referral_code IS NULL', [
      code,
      isoNow(),
      userId,
    ]);
    const saved = await one<{ referral_code: string | null }>(
      'SELECT referral_code FROM users WHERE id = ?',
      [userId],
    );
    if (saved?.referral_code) return saved.referral_code;
  }
  throw new Error('Could not generate a referral code.');
}

/** The worker behind a referral code, if the code belongs to an active worker. */
export async function workerForReferralCode(codeValue: string) {
  const code = String(codeValue || '').trim().toLowerCase();
  if (!/^[a-z0-9-]{4,32}$/.test(code)) return null;
  return one<{ id: string; name: string; suspended_at: string | null }>(
    "SELECT id, name, suspended_at FROM users WHERE referral_code = ? AND role = 'worker'",
    [code],
  );
}

/** Links a new customer to the worker whose code they used. */
export async function attachReferral(customerId: string, codeValue: string) {
  const worker = await workerForReferralCode(codeValue);
  if (!worker || worker.suspended_at || worker.id === customerId) return null;
  await run('UPDATE users SET referred_by_worker_id = ?, updated_at = ? WHERE id = ?', [
    worker.id,
    isoNow(),
    customerId,
  ]);
  return worker;
}

/**
 * Records the worker's share of a verified advertisement payment.
 * Called after the order is marked successful; idempotent per order. The row is
 * written as 'held' and is released by the delivery runtime once the campaign
 * actually starts sending, so a paid-but-undelivered campaign never shows up as
 * withdrawable money.
 */
export async function creditAffiliateCommission(input: {
  orderId: string;
  customerId: string;
  advertisementId: string;
  amountKobo: number;
}) {
  const customer = await one<{ referred_by_worker_id: string | null }>(
    'SELECT referred_by_worker_id FROM users WHERE id = ?',
    [input.customerId],
  );
  const workerId = customer?.referred_by_worker_id;
  if (!workerId || workerId === input.customerId) return null;
  const worker = await one<{ suspended_at: string | null }>(
    "SELECT suspended_at FROM users WHERE id = ? AND role = 'worker'",
    [workerId],
  );
  if (!worker || worker.suspended_at) return null;

  const settings = await getPlatformSettings();
  const rateBps = settings.affiliateRateBps;
  const amountKobo = Math.max(0, Math.round(Number(input.amountKobo) || 0));
  const commissionKobo = Math.floor((amountKobo * rateBps) / 10_000);
  if (rateBps <= 0 || commissionKobo <= 0) return null;

  await run(
    `INSERT OR IGNORE INTO affiliate_commissions
      (id, worker_id, customer_id, order_id, advertisement_id, order_amount_kobo,
       rate_bps, commission_kobo, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'held', ?)`,
    [
      newId(),
      workerId,
      input.customerId,
      input.orderId,
      input.advertisementId,
      amountKobo,
      rateBps,
      commissionKobo,
      isoNow(),
    ],
  );
  return { workerId, commissionKobo, rateBps };
}

export async function listAffiliateCommissions(workerId: string): Promise<AffiliateCommission[]> {
  const rows = await all<{
    id: string;
    order_id: string;
    advertisement_id: string;
    order_amount_kobo: number;
    commission_kobo: number;
    rate_bps: number;
    status: AffiliateCommission['status'];
    created_at: string;
    released_at: string | null;
    customer_name: string | null;
    title: string | null;
  }>(
    `SELECT c.*, u.name AS customer_name, a.title
       FROM affiliate_commissions c
       JOIN users u ON u.id = c.customer_id
       LEFT JOIN advertisements a ON a.id = c.advertisement_id
      WHERE c.worker_id = ?
      ORDER BY c.created_at DESC LIMIT 30`,
    [workerId],
  );
  return rows.map((row) => ({
    id: row.id,
    orderId: row.order_id,
    advertisementId: row.advertisement_id,
    orderAmountKobo: Number(row.order_amount_kobo) || 0,
    commissionKobo: Number(row.commission_kobo) || 0,
    rateBps: Number(row.rate_bps) || 0,
    status: row.status,
    customerName: row.customer_name || row.title || 'Customer',
    createdAt: row.created_at,
    releasedAt: row.released_at,
  }));
}

export type AffiliateSummary = {
  code: string;
  link: string;
  message: string;
  rateBps: number;
  invited: number;
  buyers: number;
  earnedKobo: number;
  /** Recorded but waiting for the campaign to start delivering. */
  heldKobo: number;
  commissions: AffiliateCommission[];
};

export async function affiliateSummary(workerId: string): Promise<AffiliateSummary> {
  const [code, settings] = await Promise.all([ensureReferralCode(workerId), getPlatformSettings()]);
  const [invited, buyers, earned, held, commissions] = await Promise.all([
    one<{ total: number }>('SELECT COUNT(*) AS total FROM users WHERE referred_by_worker_id = ?', [
      workerId,
    ]),
    one<{ total: number }>(
      'SELECT COUNT(DISTINCT customer_id) AS total FROM affiliate_commissions WHERE worker_id = ?',
      [workerId],
    ),
    one<{ total: number }>(
      `SELECT COALESCE(SUM(commission_kobo), 0) AS total FROM affiliate_commissions
        WHERE worker_id = ? AND status = 'available'`,
      [workerId],
    ),
    one<{ total: number }>(
      `SELECT COALESCE(SUM(commission_kobo), 0) AS total FROM affiliate_commissions
        WHERE worker_id = ? AND status = 'held'`,
      [workerId],
    ),
    listAffiliateCommissions(workerId),
  ]);

  const link = `${appBaseUrl()}/register?ref=${code}`;
  const percent = Math.round(settings.affiliateRateBps / 100);
  const message = [
    'Run your ad on WhatsApp with Quick Ads and put your business in front of real buyers.',
    '',
    `Join with my link and run your first campaign: ${link}`,
    '',
    `Every advertisement bought by a customer who joins with my link earns me ${percent}% of what they pay.`,
  ].join('\n');

  return {
    code,
    link,
    message,
    rateBps: settings.affiliateRateBps,
    invited: Number(invited?.total) || 0,
    buyers: Number(buyers?.total) || 0,
    earnedKobo: Number(earned?.total) || 0,
    heldKobo: Number(held?.total) || 0,
    commissions,
  };
}

/** Platform-wide affiliate totals and the workers bringing the most customers. */
export async function platformAffiliateSummary() {
  const [totals, top] = await Promise.all([
    one<{ commission: number; held: number; orders: number; workers: number }>(
      `SELECT COALESCE(SUM(CASE WHEN status = 'available' THEN commission_kobo ELSE 0 END), 0) AS commission,
              COALESCE(SUM(CASE WHEN status = 'held' THEN commission_kobo ELSE 0 END), 0) AS held,
              COUNT(*) AS orders,
              COUNT(DISTINCT worker_id) AS workers
         FROM affiliate_commissions`,
    ),
    all<{ id: string; name: string; referral_code: string | null; buyers: number; earned: number }>(
      `SELECT u.id, u.name, u.referral_code,
              COUNT(DISTINCT c.customer_id) AS buyers,
              COALESCE(SUM(c.commission_kobo), 0) AS earned
         FROM users u
         LEFT JOIN affiliate_commissions c ON c.worker_id = u.id AND c.status = 'available'
        WHERE u.role = 'worker'
        GROUP BY u.id
       HAVING buyers > 0
        ORDER BY earned DESC
        LIMIT 10`,
    ),
  ]);
  return {
    commissionKobo: Number(totals?.commission) || 0,
    heldKobo: Number(totals?.held) || 0,
    orders: Number(totals?.orders) || 0,
    workers: Number(totals?.workers) || 0,
    top: top.map((row) => ({
      id: row.id,
      name: row.name,
      code: row.referral_code || '',
      buyers: Number(row.buyers) || 0,
      earnedKobo: Number(row.earned) || 0,
    })),
  };
}
