import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createClient } from '@libsql/client';

/**
 * One Railway service, two processes: the Next.js website and the Baileys
 * WhatsApp delivery runtime. They share the same code, database and
 * environment.
 *
 * The website is the service: if it dies, the container exits so Railway
 * restarts the whole thing. The WhatsApp runtime is restarted in place (up to
 * ten times, with backoff) so a transient Baileys failure never takes the
 * website offline.
 */
/**
 * Downloads the cloud database into QUICK_ADS_DB_FILE the first time the
 * container starts with an empty volume. Volumes are only mounted when the
 * service starts (not during pre-deploy), so this is the one place a one-time
 * copy can run and persist. Later redeploys see the file and skip it.
 */
/**
 * Puts the local file in WAL mode with a busy timeout. Two processes (web and
 * WhatsApp) share this file, and without WAL a writer briefly blocks readers
 * with SQLITE_BUSY. Runs before either child process opens it.
 */
async function tuneLocalDatabase(filePath) {
  const db = createClient({ url: `file:${filePath}` });
  try {
    await db.execute('PRAGMA busy_timeout = 10000');
    await db.execute('PRAGMA journal_mode = WAL');
    await db.execute('PRAGMA synchronous = NORMAL');
  } catch (error) {
    console.error('[start] could not tune the local database:', error?.message || error);
  } finally {
    await db.close?.();
  }
}

async function ensureLocalDatabase() {
  const target = process.env.QUICK_ADS_DB_FILE?.trim();
  if (!target) return;
  const filePath = target.startsWith('file:') ? target.slice(5) : target;
  const absolute = path.resolve(filePath);
  if (existsSync(absolute)) {
    await tuneLocalDatabase(absolute);
    return;
  }

  const remote = process.env.TURSO_DATABASE_URL?.trim();
  if (!remote || remote.startsWith('file:')) {
    console.log(`[start] no local database at ${absolute} and no cloud source configured; starting fresh.`);
    return;
  }

  console.log(`[start] local database missing at ${absolute}; downloading from ${remote} before starting.`);
  const result = spawnSync(
    process.execPath,
    ['scripts/localize-db.mjs', '--out', absolute, '--no-env'],
    { stdio: 'inherit', env: process.env },
  );
  if (result.status !== 0) {
    console.error('[start] database download failed; refusing to start with an empty database.');
    process.exit(1);
  }
  await tuneLocalDatabase(absolute);
  console.log('[start] local database ready.');
}

await ensureLocalDatabase();

const port = process.env.PORT || '3000';
const children = new Set();
let shuttingDown = false;
let runtimeRestarts = 0;

function launch(name, command, args, { restart = false } = {}) {
  const child = spawn(command, args, { stdio: 'inherit', env: process.env, shell: false });
  children.add(child);

  child.on('exit', (code, signal) => {
    children.delete(child);
    if (shuttingDown) return;
    if (restart && runtimeRestarts < 10) {
      runtimeRestarts += 1;
      const delay = Math.min(60_000, 2_000 * runtimeRestarts);
      console.error(`[start] ${name} exited; restarting in ${delay / 1000}s (${runtimeRestarts}/10)`);
      setTimeout(() => {
        if (!shuttingDown) launch(name, command, args, { restart });
      }, delay);
      return;
    }
    console.error(`[start] ${name} exited (code ${code ?? 'null'}, signal ${signal ?? 'none'})`);
    shutdown(code && code > 0 ? code : 1);
  });
  child.on('error', (error) => {
    console.error(`[start] could not launch ${name}:`, error.message);
    shutdown(1);
  });
  return child;
}

function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    try {
      child.kill('SIGTERM');
    } catch {
      // Already gone.
    }
  }
  setTimeout(() => process.exit(code), 1500);
}

process.on('SIGTERM', () => shutdown(0));
process.on('SIGINT', () => shutdown(0));

console.log(`[start] web on port ${port}; WhatsApp runtime attached`);
launch('web', process.execPath, [
  'node_modules/next/dist/bin/next',
  'start',
  '-p',
  String(port),
  '-H',
  '0.0.0.0',
]);
launch('whatsapp', process.execPath, ['whatsapp/index.mjs'], { restart: true });
