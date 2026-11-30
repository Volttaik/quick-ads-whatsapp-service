import { client, isoNow } from './db.mjs';

/**
 * The WhatsApp directory.
 *
 * A linked number already knows the people it can reach: its saved contacts,
 * the groups it is in and every member of those groups. The platform keeps
 * that network in its own database. Each phone number lives once in
 * `platform_contacts` with a stable id, groups live in `whatsapp_groups`, and
 * `whatsapp_group_members` links the two, so any number can be referenced by
 * id from anywhere.
 */

const BATCH_SIZE = 200;
/** A safety cap for one sync; WhatsApp contact lists can be very large. */
const MAX_PEOPLE = 5000;

/**
 * A phone number from a WhatsApp jid. Group, broadcast, newsletter and LID
 * jids are not phone numbers, so they never become contacts.
 */
export function phoneFromJid(value) {
  const jid = String(value || '');
  if (!jid || jid.includes('@g.us') || jid.includes('@broadcast') || jid.includes('@newsletter')) {
    return '';
  }
  if (jid.includes('@lid')) return '';
  const user = jid.split('@')[0].split(':')[0];
  const digits = user.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? digits : '';
}

/** One contact (or group participant) as a phone number and a display name. */
function personFromContact(contact) {
  if (!contact) return null;
  // A participant addressed by LID still carries its phone number beside it.
  const phone = phoneFromJid(contact.phoneNumber) || phoneFromJid(contact.id);
  if (!phone) return null;
  const name = String(contact.name || contact.notify || contact.verifiedName || '')
    .trim()
    .slice(0, 120);
  return { phone, name };
}

function peopleFrom(contacts) {
  const people = new Map();
  for (const contact of contacts || []) {
    const person = personFromContact(contact);
    if (!person) continue;
    const existing = people.get(person.phone);
    if (!existing || (!existing.name && person.name)) people.set(person.phone, person);
  }
  return [...people.values()].slice(0, MAX_PEOPLE);
}

/**
 * Stores people in the shared directory, creating each number once and
 * refreshing its name and last-seen time on every later sighting. Returns how
 * many numbers were written.
 */
async function savePeople(workerId, people, source) {
  if (!people.length) return 0;
  const now = isoNow();
  for (let index = 0; index < people.length; index += BATCH_SIZE) {
    const chunk = people.slice(index, index + BATCH_SIZE);
    await client.batch(
      chunk.map((person) => ({
        sql: `INSERT INTO platform_contacts
                (id, phone, display_name, source, user_id, appearances,
                 first_seen_at, last_seen_at, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
              ON CONFLICT(phone) DO UPDATE SET
                display_name = CASE
                  WHEN excluded.display_name <> '' THEN excluded.display_name
                  ELSE platform_contacts.display_name END,
                user_id = COALESCE(platform_contacts.user_id, excluded.user_id),
                appearances = platform_contacts.appearances + 1,
                last_seen_at = excluded.last_seen_at,
                updated_at = excluded.updated_at`,
        args: [
          crypto.randomUUID(),
          person.phone,
          person.name,
          source,
          workerId || null,
          now,
          now,
          now,
          now,
        ],
      })),
      'write',
    );
  }
  return people.length;
}

/** The stable contact id of every number, so memberships can reference it. */
async function contactIds(phones) {
  const ids = new Map();
  for (let index = 0; index < phones.length; index += BATCH_SIZE) {
    const chunk = phones.slice(index, index + BATCH_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');
    const result = await client.execute({
      sql: `SELECT id, phone FROM platform_contacts WHERE phone IN (${placeholders})`,
      args: chunk,
    });
    for (const row of result.rows) ids.set(String(row.phone), String(row.id));
  }
  return ids;
}

/**
 * Stores the saved contacts of one linked account. Called with the contact
 * list WhatsApp sends on connect, and again whenever it changes.
 */
export async function saveContacts(account, contacts) {
  const people = peopleFrom(contacts);
  const saved = await savePeople(account?.worker_id, people, 'whatsapp_contact');
  if (saved) console.log(`[whatsapp] account ${account?.id} stored ${saved} contact(s)`);
  return saved;
}

/**
 * Stores one group, its members and every member's phone number. The group
 * row is keyed by (account, group jid), so a reconnect updates it instead of
 * duplicating it.
 */
export async function saveGroup(account, metadata) {
  const groupJid = String(metadata?.id || '');
  if (!groupJid.endsWith('@g.us') || !account?.id) return null;

  const participants = Array.isArray(metadata?.participants) ? metadata.participants : [];
  const people = peopleFrom(participants);
  await savePeople(account.worker_id, people, 'group_member');
  const ids = await contactIds(people.map((person) => person.phone));

  const admins = new Set();
  for (const participant of participants) {
    const person = personFromContact(participant);
    if (!person) continue;
    if (participant.isAdmin || participant.isSuperAdmin || participant.admin) admins.add(person.phone);
  }

  const now = isoNow();
  const owner = phoneFromJid(metadata?.owner) || phoneFromJid(metadata?.ownerPn) || '';
  const saved = await client.execute({
    sql: `INSERT INTO whatsapp_groups
            (id, account_id, group_jid, subject, participants_count, owner_phone,
             created_at, updated_at, last_synced_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(account_id, group_jid) DO UPDATE SET
            subject = excluded.subject,
            participants_count = excluded.participants_count,
            owner_phone = excluded.owner_phone,
            updated_at = excluded.updated_at,
            last_synced_at = excluded.last_synced_at
          RETURNING id`,
    args: [
      crypto.randomUUID(),
      account.id,
      groupJid,
      String(metadata?.subject || '').trim().slice(0, 200),
      participants.length,
      owner,
      now,
      now,
      now,
    ],
  });
  const groupId = String(saved.rows?.[0]?.id || '');
  if (!groupId) return null;
  // A partial update carries no participant list; keep the members we know.
  if (!participants.length) return { id: groupId, jid: groupJid, members: 0 };

  // Membership is a snapshot of who is in the group right now.
  await client.execute({ sql: 'DELETE FROM whatsapp_group_members WHERE group_id = ?', args: [groupId] });
  const members = people.filter((person) => ids.get(person.phone));
  for (let index = 0; index < members.length; index += BATCH_SIZE) {
    const chunk = members.slice(index, index + BATCH_SIZE);
    await client.batch(
      chunk.map((person) => ({
        sql: `INSERT OR IGNORE INTO whatsapp_group_members
                (group_id, contact_id, phone, is_admin, joined_at)
              VALUES (?, ?, ?, ?, ?)`,
        args: [groupId, ids.get(person.phone), person.phone, admins.has(person.phone) ? 1 : 0, now],
      })),
      'write',
    );
  }

  return { id: groupId, jid: groupJid, members: members.length };
}

/**
 * Reads every group the linked account is in and stores it with its members.
 * This is the full directory sync that runs when a number connects and then
 * again every few hours.
 */
export async function syncAccountDirectory(socket, account) {
  if (!socket?.groupFetchAllParticipating || !account?.id) return { groups: 0, members: 0 };
  const groups = await socket.groupFetchAllParticipating();
  let stored = 0;
  let members = 0;
  for (const metadata of Object.values(groups || {})) {
    try {
      const result = await saveGroup(account, metadata);
      if (!result) continue;
      stored += 1;
      members += result.members;
    } catch (error) {
      console.warn(
        `[whatsapp] could not store group ${metadata?.id}:`,
        error?.message || error,
      );
    }
  }
  if (stored) {
    console.log(`[whatsapp] account ${account.id} stored ${stored} group(s), ${members} member number(s)`);
  }
  return { groups: stored, members };
}

/** Refreshes one group after its members change. */
export async function refreshGroup(socket, account, groupJid) {
  if (!socket?.groupMetadata || !groupJid?.endsWith('@g.us')) return null;
  const metadata = await socket.groupMetadata(groupJid);
  return saveGroup(account, metadata);
}

/** Records the sender of a group message, without importing the group chat. */
export async function rememberParticipant(account, participantJid, pushName) {
  const phone = phoneFromJid(participantJid);
  if (!phone) return null;
  await savePeople(account?.worker_id, [{ phone, name: String(pushName || '').slice(0, 120) }], 'group_member');
  return phone;
}
