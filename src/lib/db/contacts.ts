import 'server-only';

import { isoNow, newId, one, run } from '@/lib/db/client';
import { normalizePhone } from '@/lib/phone';

/**
 * One directory for every phone number the platform has seen.
 *
 * A number is recorded once and updated on every later sighting, so the
 * platform's database of people grows without ever storing a duplicate. The
 * consent tables remain the authority on who may be messaged; this directory
 * only records who exists.
 */

export type ContactSource = 'customer' | 'worker' | 'worker_account' | 'recipient' | 'inbound';

export async function rememberContact(input: {
  phone: unknown;
  name?: string;
  source: ContactSource;
  userId?: string;
}): Promise<string | null> {
  const phone = normalizePhone(input.phone);
  if (!phone) return null;
  const now = isoNow();
  const name = String(input.name ?? '').trim().slice(0, 120);
  await run(
    `INSERT INTO platform_contacts
      (id, phone, display_name, source, user_id, appearances, first_seen_at, last_seen_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
     ON CONFLICT(phone) DO UPDATE SET
       display_name = CASE WHEN excluded.display_name <> '' THEN excluded.display_name ELSE platform_contacts.display_name END,
       source = CASE WHEN platform_contacts.source = 'customer' THEN platform_contacts.source ELSE excluded.source END,
       user_id = COALESCE(platform_contacts.user_id, excluded.user_id),
       appearances = platform_contacts.appearances + 1,
       last_seen_at = excluded.last_seen_at,
       updated_at = excluded.updated_at`,
    [newId(), phone, name, input.source, input.userId ?? null, now, now, now, now],
  );
  return phone;
}

export async function rememberContacts(
  people: Array<{ phone: unknown; name?: string }>,
  source: ContactSource,
  userId?: string,
) {
  let saved = 0;
  for (const person of people) {
    if (await rememberContact({ phone: person.phone, name: person.name, source, userId })) saved += 1;
  }
  return saved;
}

export async function contactCount() {
  const row = await one<{ total: number }>('SELECT COUNT(*) AS total FROM platform_contacts');
  return Number(row?.total) || 0;
}
