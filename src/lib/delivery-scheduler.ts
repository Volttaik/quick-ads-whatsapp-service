import 'server-only';

import { isoNow, run } from '@/lib/db/client';
import { reconcileCampaigns } from '@/lib/db/submissions';

/**
 * Server-side campaign scheduler.
 *
 * Railway runs a single long-lived Next.js process, so a bounded interval is
 * enough to top up campaigns and finalise finished ones. It never depends on a
 * browser session or a frontend timer, and the advisory lock means a second
 * instance (or a manual cron call) cannot run the same tick at the same time.
 * The Baileys runtime does the actual sending; this only keeps the durable
 * queue correct.
 */

const LOCK = 'campaign_reconcile';
const TICK_MS = 60_000;

const globalState = globalThis as typeof globalThis & { __quickAdsScheduler?: NodeJS.Timeout };

async function acquireLock() {
  const now = isoNow();
  const expires = new Date(Date.now() + 50_000).toISOString();
  const holder = `${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  // A stale lock (from a crash) is taken over once its expiry has passed.
  const taken = await run(
    `INSERT INTO runtime_locks (name, holder, expires_at, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(name) DO UPDATE SET holder = excluded.holder,
       expires_at = excluded.expires_at, updated_at = excluded.updated_at
     WHERE runtime_locks.expires_at <= ?`,
    [LOCK, holder, expires, now, now],
  );
  return Number(taken.rowsAffected) > 0;
}

async function releaseLock() {
  await run('UPDATE runtime_locks SET expires_at = ?, updated_at = ? WHERE name = ?', [
    isoNow(),
    isoNow(),
    LOCK,
  ]).catch(() => undefined);
}

export async function runSchedulerTick() {
  if (!(await acquireLock())) return { skipped: true as const };
  try {
    const result = await reconcileCampaigns();
    return { skipped: false as const, ...result };
  } finally {
    await releaseLock();
  }
}

export function startScheduler() {
  if (globalState.__quickAdsScheduler) return;
  const timer = setInterval(() => {
    runSchedulerTick().catch((error) => {
      console.error('[quick-ads] campaign scheduler tick failed', error);
    });
  }, TICK_MS);
  timer.unref?.();
  globalState.__quickAdsScheduler = timer;
  // Run once shortly after boot so a restart resumes a queue immediately.
  setTimeout(() => {
    runSchedulerTick().catch(() => undefined);
  }, 8_000).unref?.();
}
