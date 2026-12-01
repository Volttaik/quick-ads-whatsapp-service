import { BufferJSON, initAuthCreds, proto } from '@whiskeysockets/baileys';
import { all, client, isoNow, one, run } from './db.mjs';

/**
 * Baileys authentication state, kept in the platform database.
 *
 * A linked device only survives while its credentials and signal keys survive.
 * A container filesystem does not: every Railway redeploy wipes it and the
 * phone quietly drops the device, which is why a number that linked "worked"
 * and then never connected again. The credentials belong beside the account,
 * so a restart or a redeploy reopens exactly the same device.
 */

/** One request carries at most this many key rows. */
const CHUNK = 120;

function revive(text) {
  return JSON.parse(String(text), BufferJSON.reviver);
}

function encode(value) {
  return JSON.stringify(value, BufferJSON.replacer);
}

/** True when these credentials belong to a device WhatsApp actually linked. */
export function isPairedCredentials(creds) {
  return Boolean(creds?.account || creds?.me?.lid);
}

export async function useDatabaseAuthState(accountId) {
  const stored = await one('SELECT creds FROM whatsapp_auth_creds WHERE account_id = ?', [
    String(accountId),
  ]);

  let creds;
  if (stored?.creds) {
    try {
      creds = revive(stored.creds);
    } catch {
      creds = undefined;
    }
  }
  // A half-written or unreadable record is replaced, never reused.
  if (!creds?.noiseKey || !creds?.signedIdentityKey || !creds?.pairingEphemeralKeyPair) {
    creds = initAuthCreds();
  }

  const saveCreds = async () => {
    await run(
      `INSERT INTO whatsapp_auth_creds (account_id, creds, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(account_id) DO UPDATE SET
         creds = excluded.creds,
         updated_at = excluded.updated_at`,
      [String(accountId), encode(creds), isoNow()],
    );
  };

  const keys = {
    /** Baileys asks for a list of ids per category and expects a map back. */
    get: async (type, ids) => {
      const wanted = (ids || []).map(String);
      const data = {};
      if (!wanted.length) return data;
      for (let index = 0; index < wanted.length; index += CHUNK) {
        const chunk = wanted.slice(index, index + CHUNK);
        const placeholders = chunk.map(() => '?').join(', ');
        const rows = await all(
          `SELECT key_id, value FROM whatsapp_auth_keys
            WHERE account_id = ? AND category = ? AND key_id IN (${placeholders})`,
          [String(accountId), String(type), ...chunk],
        );
        for (const row of rows) {
          let value;
          try {
            value = revive(row.value);
          } catch {
            continue;
          }
          if (value == null) continue;
          // Baileys hands this category back as a protobuf message, not JSON.
          if (type === 'app-state-sync-key' && proto?.Message?.AppStateSyncKeyData) {
            try {
              value = proto.Message.AppStateSyncKeyData.fromObject(value);
            } catch {
              continue;
            }
          }
          data[String(row.key_id)] = value;
        }
      }
      return data;
    },

    /** Writes one category at a time; a null value removes the key. */
    set: async (data) => {
      const now = isoNow();
      for (const [category, entries] of Object.entries(data || {})) {
        if (!entries) continue;
        const statements = [];
        for (const [keyId, value] of Object.entries(entries)) {
          if (value == null) {
            statements.push({
              sql: 'DELETE FROM whatsapp_auth_keys WHERE account_id = ? AND category = ? AND key_id = ?',
              args: [String(accountId), String(category), String(keyId)],
            });
            continue;
          }
          statements.push({
            sql: `INSERT INTO whatsapp_auth_keys (account_id, category, key_id, value, updated_at)
                  VALUES (?, ?, ?, ?, ?)
                  ON CONFLICT(account_id, category, key_id) DO UPDATE SET
                    value = excluded.value,
                    updated_at = excluded.updated_at`,
            args: [String(accountId), String(category), String(keyId), encode(value), now],
          });
        }
        for (let index = 0; index < statements.length; index += CHUNK) {
          await client.batch(statements.slice(index, index + CHUNK), 'write');
        }
      }
    },
  };

  return { state: { creds, keys }, saveCreds };
}

/**
 * Drops the stored session. Used when the phone removed the device: those
 * credentials can only ever fail to log in, and a new link needs a clean
 * registration.
 */
export async function clearAuthState(accountId) {
  await run('DELETE FROM whatsapp_auth_keys WHERE account_id = ?', [String(accountId)]).catch(
    () => undefined,
  );
  await run('DELETE FROM whatsapp_auth_creds WHERE account_id = ?', [String(accountId)]).catch(
    () => undefined,
  );
}
