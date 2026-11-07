import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { logger } from '../logger.js';
import { errorMessage } from '../utils/errors.js';

const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

/**
 * Durable local guard for the one-time introduction.
 *
 * The website is authoritative for `welcome_intro_sent`, but there is a short
 * window between WhatsApp accepting the introduction and the website storing
 * the message id. A Railway restart in that window used to make a duplicate
 * possible. A reservation is written to disk *before* the message is sent, so
 * a restart still knows the introduction was already attempted.
 *
 * Only a salted hash of the phone number is stored here; the raw number stays
 * in the database, never in this file or the logs.
 */
export class IntroLedger {
  constructor({ dir }) {
    this.file = path.join(dir, 'intro-ledger.json');
    this.entries = new Map();
    this.loaded = null;
    this.writing = Promise.resolve();
  }

  static key(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    return createHash('sha256').update(`quickads-intro:${digits}`).digest('hex').slice(0, 32);
  }

  async load() {
    if (this.loaded) return this.loaded;
    this.loaded = (async () => {
      try {
        const raw = await readFile(this.file, 'utf8');
        const parsed = JSON.parse(raw || '{}');
        const now = Date.now();
        for (const [key, value] of Object.entries(parsed.entries || {})) {
          const at = Date.parse(value?.at || '');
          if (Number.isFinite(at) && now - at < MAX_AGE_MS) this.entries.set(key, value);
        }
      } catch (error) {
        // A missing or unreadable ledger is not fatal: the website check still
        // protects against duplicates.
        if (error?.code !== 'ENOENT') {
          logger.warn({ error: errorMessage(error) }, 'could not read the introduction ledger');
        }
      }
      return this.entries;
    })();
    return this.loaded;
  }

  async has(phone) {
    await this.load();
    return this.entries.has(IntroLedger.key(phone));
  }

  /**
   * Reserves the single introduction slot for a recipient. Returns false when
   * the recipient was already introduced (or was being introduced when the
   * service restarted).
   */
  async reserve(phone, meta = {}) {
    await this.load();
    const key = IntroLedger.key(phone);
    if (this.entries.has(key)) return false;
    this.entries.set(key, {
      status: 'sending',
      at: new Date().toISOString(),
      campaignId: meta.campaignId || '',
    });
    await this.persist();
    return true;
  }

  async mark(phone, { messageId = '', status = 'sent' } = {}) {
    await this.load();
    const key = IntroLedger.key(phone);
    const existing = this.entries.get(key) || {};
    this.entries.set(key, {
      ...existing,
      status,
      messageId: String(messageId || existing.messageId || ''),
      at: existing.at || new Date().toISOString(),
    });
    await this.persist();
  }

  /** Serialized atomic write: a crash never leaves a half-written ledger. */
  persist() {
    this.writing = this.writing
      .then(async () => {
        await mkdir(path.dirname(this.file), { recursive: true });
        const payload = JSON.stringify({ version: 1, entries: Object.fromEntries(this.entries) });
        const temporary = `${this.file}.tmp`;
        await writeFile(temporary, payload, 'utf8');
        await rename(temporary, this.file);
      })
      .catch((error) => {
        logger.warn({ error: errorMessage(error) }, 'could not persist the introduction ledger');
      });
    return this.writing;
  }
}
