import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';

/**
 * The delivery runtime reads and writes the same database as the website.
 * There is one Railway deployment and one database, so a worker account, an
 * advertisement and its delivery are never split across systems.
 */
function databaseUrl() {
  // A downloaded local file overrides Turso so the platform runs with no
  // cloud write quota. Set by `npm run db:localize`.
  const local = process.env.QUICK_ADS_DB_FILE?.trim();
  if (local) {
    if (local.startsWith('file:')) return local;
    const absolute = path.resolve(local);
    mkdirSync(path.dirname(absolute), { recursive: true });
    return `file:${absolute}`;
  }
  const configured = process.env.TURSO_DATABASE_URL?.trim();
  if (configured) return configured;
  const directory = path.join(process.cwd(), '.data');
  mkdirSync(directory, { recursive: true });
  return `file:${path.join(directory, 'quick-ads.db')}`;
}

const databaseUrlValue = databaseUrl();

export const client = createClient({
  url: databaseUrlValue,
  authToken: databaseUrlValue.startsWith('file:')
    ? undefined
    : process.env.TURSO_AUTH_TOKEN || undefined,
});

// The local file is shared with the web server; WAL + a busy timeout keep the
// two processes from failing each other with SQLITE_BUSY.
if (databaseUrlValue.startsWith('file:')) {
  try {
    await client.execute('PRAGMA busy_timeout = 10000');
    await client.execute('PRAGMA journal_mode = WAL');
    await client.execute('PRAGMA synchronous = NORMAL');
  } catch {
    // Best effort; the runtime still works on a rollback-journal database.
  }
}

export async function all(sql, args = []) {
  const result = await client.execute({ sql, args });
  return result.rows.map((row) => ({ ...row }));
}

export async function one(sql, args = []) {
  const rows = await all(sql, args);
  return rows[0] ?? null;
}

export async function run(sql, args = []) {
  return client.execute({ sql, args });
}

export function isoNow() {
  return new Date().toISOString();
}

export function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export async function settings() {
  const row = await one("SELECT * FROM platform_settings WHERE id = 'default'");
  return {
    dailyMessageMode: Number(row?.daily_message_mode) === 2 ? 2 : 1,
    rewardKobo: Number(row?.reward_per_message_kobo) || 0,
    minimumWithdrawalKobo: Number(row?.minimum_withdrawal_kobo) || 0,
    paused: Number(row?.messaging_paused) === 1,
    batchSize: Number(row?.batch_size) || 25,
    maxAttempts: Number(row?.max_attempts) || 3,
    // Cohorts the fleet is split into so several advertisements move at once.
    dispatchGroups: Math.min(5, Math.max(1, Number(row?.dispatch_groups) || 1)),
    // The worker's share of a referred customer's advertisement payment.
    affiliateRateBps: Math.min(10_000, Math.max(0, Number(row?.affiliate_rate_bps ?? 5000))),
  };
}
