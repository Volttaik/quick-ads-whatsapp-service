import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { client, run } from './db.mjs';

/**
 * Applies the same SQL migrations as the website, in order, exactly once.
 *
 * The runtime may boot a fraction of a second before the web server, so it
 * cannot assume the schema already exists. It also makes a Railway restart
 * safe: an already-applied migration is skipped.
 */
export async function ensureSchema() {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);
  const applied = await client.execute('SELECT id FROM _migrations');
  const done = new Set(applied.rows.map((row) => String(row.id)));
  const directory = path.join(process.cwd(), 'db', 'migrations');

  let files;
  try {
    files = readdirSync(directory).filter((file) => file.endsWith('.sql')).sort();
  } catch {
    // A packaged deployment without the migration directory cannot self-heal;
    // the scheduler/website still owns the schema.
    return { applied: 0, missing: true };
  }

  let count = 0;
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = readFileSync(path.join(directory, file), 'utf8');
    await client.executeMultiple(sql);
    await run('INSERT OR IGNORE INTO _migrations (id, applied_at) VALUES (?, ?)', [
      file,
      new Date().toISOString(),
    ]);
    count += 1;
  }
  return { applied: count, missing: false };
}
