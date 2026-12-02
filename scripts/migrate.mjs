import { createClient } from '@libsql/client';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const local = process.env.QUICK_ADS_DB_FILE?.trim();
const url = local
  ? local.startsWith('file:')
    ? local
    : `file:${path.resolve(local)}`
  : process.env.TURSO_DATABASE_URL;
if (!url) {
  console.error('Set QUICK_ADS_DB_FILE (local file) or TURSO_DATABASE_URL to run migrations.');
  process.exit(1);
}

const client = createClient({
  url,
  authToken: url.startsWith('file:') ? undefined : process.env.TURSO_AUTH_TOKEN || undefined,
});
await client.execute(`
  CREATE TABLE IF NOT EXISTS _migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )
`);

const applied = new Set((await client.execute('SELECT id FROM _migrations')).rows.map((row) => String(row.id)));
const directory = path.join(process.cwd(), 'db', 'migrations');
for (const file of readdirSync(directory).filter((name) => name.endsWith('.sql')).sort()) {
  if (applied.has(file)) continue;
  const sql = readFileSync(path.join(directory, file), 'utf8');
  await client.executeMultiple(sql);
  await client.execute({
    sql: 'INSERT OR IGNORE INTO _migrations (id, applied_at) VALUES (?, ?)',
    args: [file, new Date().toISOString()],
  });
  console.log(`Applied ${file}`);
}

console.log('Database migrations are up to date.');
