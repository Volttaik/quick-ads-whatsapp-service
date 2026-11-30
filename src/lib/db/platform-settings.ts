import 'server-only';

import { one, run } from '@/lib/db/client';

export type PlatformSettings = {
  /** Messages allowed per connected WhatsApp account per 24 hours (1 or 2). */
  dailyMessageMode: 1 | 2;
  rewardPerMessageKobo: number;
  minimumWithdrawalKobo: number;
  messagingPaused: boolean;
  batchSize: number;
  maxAttempts: number;
  /** Worker share of a referred customer's advertisement payment (basis points). */
  affiliateRateBps: number;
  /** Maximum groups the connected accounts are divided into (one per waiting ad). */
  dispatchGroups: number;
  updatedAt: string;
};

type SettingsRow = {
  daily_message_mode: number;
  reward_per_message_kobo: number;
  minimum_withdrawal_kobo: number;
  messaging_paused: number;
  batch_size: number;
  max_attempts: number;
  affiliate_rate_bps: number;
  dispatch_groups: number;
  updated_at: string;
};

const DEFAULTS: PlatformSettings = {
  dailyMessageMode: 1,
  rewardPerMessageKobo: 10_000,
  minimumWithdrawalKobo: 50_000,
  messagingPaused: false,
  batchSize: 25,
  maxAttempts: 3,
  affiliateRateBps: 5000,
  dispatchGroups: 5,
  updatedAt: '',
};

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const row = await one<SettingsRow>("SELECT * FROM platform_settings WHERE id = 'default'");
  if (!row) return { ...DEFAULTS };
  return {
    dailyMessageMode: Number(row.daily_message_mode) === 2 ? 2 : 1,
    rewardPerMessageKobo: Math.max(0, Number(row.reward_per_message_kobo) || 0),
    minimumWithdrawalKobo: Math.max(0, Number(row.minimum_withdrawal_kobo) || 0),
    messagingPaused: Number(row.messaging_paused) === 1,
    batchSize: Math.min(200, Math.max(1, Number(row.batch_size) || 25)),
    maxAttempts: Math.min(10, Math.max(1, Number(row.max_attempts) || 3)),
    affiliateRateBps: Math.min(10_000, Math.max(0, Number(row.affiliate_rate_bps ?? 5000))),
    dispatchGroups: Math.min(5, Math.max(1, Number(row.dispatch_groups) || 1)),
    updatedAt: String(row.updated_at || ''),
  };
}

/** Administrator-only update. Financial values are validated here, not in the browser. */
export async function updatePlatformSettings(
  input: Partial<Omit<PlatformSettings, 'updatedAt'>>,
): Promise<PlatformSettings> {
  const current = await getPlatformSettings();
  const next: PlatformSettings = { ...current, ...input };
  if (Number(next.dailyMessageMode) !== 1 && Number(next.dailyMessageMode) !== 2) {
    throw new Error('The daily allocation must be one or two messages per account.');
  }
  await run(
    `UPDATE platform_settings SET
       daily_message_mode = ?, reward_per_message_kobo = ?, minimum_withdrawal_kobo = ?,
       messaging_paused = ?, batch_size = ?, max_attempts = ?, affiliate_rate_bps = ?,
       dispatch_groups = ?, updated_at = ?
     WHERE id = 'default'`,
    [
      Number(next.dailyMessageMode),
      Math.round(Math.max(0, next.rewardPerMessageKobo)),
      Math.round(Math.max(0, next.minimumWithdrawalKobo)),
      next.messagingPaused ? 1 : 0,
      Math.round(Math.min(200, Math.max(1, next.batchSize))),
      Math.round(Math.min(10, Math.max(1, next.maxAttempts))),
      Math.round(Math.min(10_000, Math.max(0, next.affiliateRateBps))),
      Math.round(Math.min(5, Math.max(1, next.dispatchGroups))),
      new Date().toISOString(),
    ],
  );
  return getPlatformSettings();
}
