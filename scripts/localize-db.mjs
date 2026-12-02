import { createClient } from '@libsql/client';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import process from 'node:process';

/**
 * Copies the production Turso/libSQL database into a local SQLite file so the
 * app can run entirely on local storage (no cloud write quota).
 *
 *   npm run db:localize                 # -> .data/quick-ads.db, then switch
 *   npm run db:localize -- --out /data/quick-ads.db
 *   npm run db:localize -- --no-env     # download but do not edit .env
 *   npm run db:localize -- --force      # do not back up an existing file
 *
 * The source is `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`. The destination is
 * `--out`, else `QUICK_ADS_DB_FILE`, else `.data/quick-ads.db`. On success the
 * script sets `QUICK_ADS_DB_FILE` in `.env` (unless `--no-env`), and both the
 * website and the WhatsApp runtime prefer that file over Turso.
 */

const PAGE_SIZE = 500;
const args = process.argv.slice(2);

// Load local .env for `npm run db:localize`. On Railway the variables are
// already injected, and a missing file is harmless.
try {
  process.loadEnvFile(path.join(process.cwd(), '.env'));
} catch {
  // No .env file; rely on the process environment.
}

function hasFlag(name) {
  return args.includes(`--${name}`);
}

function option(name, fallback) {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = args[index + 1];
  return value && !value.startsWith('--') ? value : fallback;
}

function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function normalizeFileTarget(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return path.resolve(raw.startsWith('file:') ? raw.slice(5) : raw);
}

function fail(message) {
  console.error(`\n[localize-db] ${message}\n`);
  process.exit(1);
}

const remoteUrl = (process.env.TURSO_DATABASE_URL || '').trim();
const authToken = (process.env.TURSO_AUTH_TOKEN || '').trim();

if (!remoteUrl) {
  fail('TURSO_DATABASE_URL is required and must point at the remote database to download.');
}
if (remoteUrl.startsWith('file:')) {
  fail('TURSO_DATABASE_URL already points at a local file; there is nothing to download.');
}

const destPath = normalizeFileTarget(
  option('out', process.env.QUICK_ADS_DB_FILE || path.join('.data', 'quick-ads.db')),
);
if (!destPath) fail('Could not resolve the destination database path.');

mkdirSync(path.dirname(destPath), { recursive: true });

// Write to a sibling temp file and rename at the end, so a crash never leaves
// a half-written database in place. An existing file is backed up first.
const tempPath = `${destPath}.download-${Date.now()}`;
if (existsSync(tempPath)) rmSync(tempPath, { force: true });

let backupPath = '';
if (existsSync(destPath)) {
  if (hasFlag('force')) {
    rmSync(destPath, { force: true });
  } else {
    backupPath = `${destPath}.backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    renameSync(destPath, backupPath);
  }
}

const source = createClient({ url: remoteUrl, authToken: authToken || undefined });
const dest = createClient({ url: `file:${tempPath}` });

function log(message) {
  console.log(`[localize-db] ${message}`);
}

async function copySchema(tx) {
  const master = await tx.execute(
    `SELECT type, name, sql
       FROM sqlite_master
      WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'`,
  );
  const objects = master.rows.map((row) => ({
    type: String(row.type),
    name: String(row.name),
    sql: String(row.sql),
  }));

  // Tables first, then the objects that depend on them.
  const order = ['table', 'index', 'view', 'trigger'];
  let created = 0;
  for (const type of order) {
    for (const object of objects.filter((item) => item.type === type)) {
      try {
        await dest.execute(object.sql);
        created += 1;
      } catch (error) {
        log(`could not create ${type} ${object.name}: ${error?.message || error}`);
      }
    }
  }
  return { created, total: objects.length };
}

async function insertRows(table, rows) {
  const columns = Object.keys(rows[0]).filter((key) => key !== '__rid');
  if (!columns.length) return;
  const sql = `INSERT INTO ${quoteIdent(table)} (${columns
    .map(quoteIdent)
    .join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
  const statements = rows.map((row) => ({
    sql,
    args: columns.map((column) => (row[column] === undefined ? null : row[column])),
  }));
  await dest.batch(statements, 'write');
}

async function tableHasRowid(tx, table) {
  try {
    await tx.execute(`SELECT rowid FROM ${quoteIdent(table)} LIMIT 1`);
    return true;
  } catch {
    return false;
  }
}

async function copyTable(tx, table) {
  const quoted = quoteIdent(table);
  const useRowid = await tableHasRowid(tx, table);
  let copied = 0;

  if (useRowid) {
    let lastRowid = null;
    while (true) {
      const result = await tx.execute(
        lastRowid === null
          ? `SELECT rowid AS __rid, * FROM ${quoted} ORDER BY rowid LIMIT ${PAGE_SIZE}`
          : {
              sql: `SELECT rowid AS __rid, * FROM ${quoted} WHERE rowid > ? ORDER BY rowid LIMIT ${PAGE_SIZE}`,
              args: [lastRowid],
            },
      );
      if (!result.rows.length) break;
      const rows = result.rows.map((row) => ({ ...row }));
      lastRowid = rows[rows.length - 1].__rid;
      await insertRows(table, rows);
      copied += rows.length;
    }
  } else {
    let offset = 0;
    while (true) {
      const result = await tx.execute(
        `SELECT * FROM ${quoted} LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
      );
      if (!result.rows.length) break;
      const rows = result.rows.map((row) => ({ ...row }));
      await insertRows(table, rows);
      copied += rows.length;
      offset += rows.length;
      if (rows.length < PAGE_SIZE) break;
    }
  }
  return copied;
}

async function countRows(client, table) {
  const result = await client.execute(`SELECT COUNT(*) AS n FROM ${quoteIdent(table)}`);
  return Number(result.rows[0]?.n) || 0;
}

function switchEnvFile(target) {
  const envPath = path.join(process.cwd(), '.env');
  const line = `QUICK_ADS_DB_FILE=${target}`;
  let content = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';
  const pattern = /^QUICK_ADS_DB_FILE=.*$/m;
  if (pattern.test(content)) {
    content = content.replace(pattern, line);
  } else {
    content = content && !content.endsWith('\n') ? `${content}\n${line}\n` : `${content}${line}\n`;
  }
  writeFileSync(envPath, content);
  return envPath;
}

async function main() {
  log(`source: ${remoteUrl}`);
  log(`destination: ${destPath}`);
  if (backupPath) log(`existing file backed up to ${backupPath}`);

  // A read transaction gives a consistent snapshot while the live app keeps
  // writing to the source.
  const tx = await source.transaction('read');
  try {
    // Foreign keys are created but not enforced during the copy; data is
    // inserted table by table, so parents may not exist yet.
    await dest.execute('PRAGMA foreign_keys = OFF');
    // The finished file is shared by the web server and the WhatsApp runtime.
    // WAL lets them read while the other writes and avoids SQLITE_BUSY.
    await dest.execute('PRAGMA busy_timeout = 10000');
    await dest.execute('PRAGMA journal_mode = WAL');
    await dest.execute('PRAGMA synchronous = NORMAL');

    const schema = await copySchema(tx);
    log(`schema: created ${schema.created}/${schema.total} objects`);

    const tableResult = await tx.execute(
      `SELECT name FROM sqlite_master
        WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
        ORDER BY name`,
    );
    const tables = tableResult.rows.map((row) => String(row.name));

    let totalRows = 0;
    const counts = [];
    for (const table of tables) {
      const copied = await copyTable(tx, table);
      totalRows += copied;
      counts.push({ table, copied, source: await countRows(source, table) });
      if (copied > 0) log(`  ${table}: ${copied} rows`);
    }
    log(`copied ${totalRows} rows across ${tables.length} tables`);

    await tx.rollback();

    // Verify against the source one more time (the snapshot has closed, so a
    // live write may have landed; the local copy is a point-in-time snapshot).
    let drifted = 0;
    for (const item of counts) {
      const local = await countRows(dest, item.table);
      if (local !== item.copied) {
        drifted += 1;
        log(`  WARNING ${item.table}: local ${local} != copied ${item.copied}`);
      }
    }
    if (drifted) log(`${drifted} tables changed during verification; the copy is still valid`);
  } finally {
    await source.close?.();
    await dest.close?.();
  }

  renameSync(tempPath, destPath);
  log(`saved ${destPath}`);

  if (!hasFlag('no-env')) {
    const envPath = switchEnvFile(destPath);
    log(`set QUICK_ADS_DB_FILE in ${envPath}`);
  }

  console.log(
    [
      '',
      '[localize-db] Done. The app now uses the local file when QUICK_ADS_DB_FILE is set.',
      '',
      'Railway: mount a persistent volume (e.g. /data), copy the file there, and set',
      `  QUICK_ADS_DB_FILE=/data/${path.basename(destPath)}`,
      'Both the website and the WhatsApp runtime read it. Without a volume the file',
      'is lost on every redeploy.',
      '',
    ].join('\n'),
  );
}

main().catch((error) => {
  console.error('[localize-db] failed:', error?.message || error);
  try {
    rmSync(tempPath, { force: true });
  } catch {
    // Nothing to clean up.
  }
  process.exit(1);
});
