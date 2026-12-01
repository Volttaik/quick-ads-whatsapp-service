import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import { isPairedCredentials, useDatabaseAuthState } from './auth-state.mjs';

const silentLogger = pino({ level: process.env.BAILEYS_LOG_LEVEL || 'warn' });

/** WhatsApp delivery status numbers reported by Baileys. */
const STATUS = { 0: 'failed', 1: 'pending', 2: 'submitted', 3: 'delivered', 4: 'read', 5: 'read' };

/**
 * The alphabet WhatsApp accepts for a pairing code (Crockford base 32).
 *
 * A code we generate ourselves is kept for the whole attempt and sent again
 * on every reconnect, so the code on the worker's screen never changes while
 * WhatsApp reopens the socket underneath it.
 */
const PAIRING_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * How long a pairing code that was already asked for is reused.
 *
 * WhatsApp issues one pairing request per number and answers a second one
 * straight away with `429 rate-overlimit`; the code then on the worker's screen
 * is not one WhatsApp ever registered, so entering it does nothing. A fresh
 * socket therefore keeps the code it already has instead of asking again, and
 * only asks once the code is old enough to have expired anyway.
 */
const PAIRING_REUSE_MS = 2 * 60_000;

export function newPairingCode() {
  let code = '';
  for (let index = 0; index < 8; index += 1) {
    code += PAIRING_ALPHABET[Math.floor(Math.random() * PAIRING_ALPHABET.length)];
  }
  return code;
}

/**
 * The WhatsApp Web client version this device claims to be.
 *
 * WhatsApp retires old web clients: a stale version is dropped at the
 * handshake with a bare `failure` (405) before the socket is usable, so no QR
 * image and no pairing code is ever produced — the number simply never links.
 * The version bundled with Baileys lags behind the live web client, so the
 * current one is read from web.whatsapp.com. It is held briefly so a retry
 * loop does not fetch it every few seconds, and a refusal clears it so the
 * next attempt asks again.
 */
const VERSION_TTL_MS = 5 * 60_000;
let cachedVersion = { value: null, at: 0 };

export function forgetWaVersion() {
  cachedVersion = { value: null, at: 0 };
}

async function resolveWaVersion() {
  if (cachedVersion.value && Date.now() - cachedVersion.at < VERSION_TTL_MS) {
    return cachedVersion.value;
  }
  let version = null;
  try {
    const latest = await fetchLatestWaWebVersion();
    if (Array.isArray(latest?.version) && latest.version.length === 3) version = latest.version;
  } catch {
    // Offline: the bundled version below is the fallback.
  }
  if (!version) {
    try {
      const bundled = await fetchLatestBaileysVersion();
      if (Array.isArray(bundled?.version) && bundled.version.length === 3) version = bundled.version;
    } catch {
      // makeWASocket has its own default when no version is given.
    }
  }
  if (version) cachedVersion = { value: version, at: Date.now() };
  return version;
}

/** Digits only, with the international prefix an E.164 jid needs. */
export function normalizePairingPhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  // A Nigerian local number written as 0803… is 234803… internationally.
  if (digits.length === 11 && digits.startsWith('0')) digits = `234${digits.slice(1)}`;
  if (digits.startsWith('2340')) digits = `234${digits.slice(4)}`;
  return digits;
}

/**
 * One linked WhatsApp device for one worker account.
 *
 * The device credentials are stored in the database, so a restart or a
 * redeploy restores the link without a new QR scan. Nothing about the session
 * is exposed to a browser.
 */
export class AccountSession {
  constructor(account, handlers) {
    this.account = account;
    this.handlers = handlers;
    this.socket = null;
    this.closing = false;
    this.qr = '';
    /**
     * A pairing code replaces the QR image for this account. A pairing worker
     * must never be shown a QR code, so the image is suppressed from the first
     * update.
     */
    this.skipQr = account?.pairing_method === 'pairing';
    /** The code currently shown to the worker, if any. */
    this.pairingCode = '';
    /** True once WhatsApp accepted a pairing request for this socket. */
    this.pairingRequested = false;
    /** True once the phone confirmed the code. */
    this.paired = false;
    /** Shared in-flight pairing request, so two callers never race. */
    this.pairingRequest = null;
    this.lastPairingFailureAt = 0;
    /** Resolves once WhatsApp is ready to accept a pairing request. */
    this.ready = new Promise((resolve) => {
      this.markReady = resolve;
    });
    this.ready.catch(() => undefined);
    /** Resolves when the socket closes, so waiting for a code never hangs. */
    this.closed = new Promise((resolve) => {
      this.markClosed = resolve;
    });
    this.lastCloseReason = '';
  }

  /** True when this device is actually linked to a phone. */
  isPaired() {
    if (this.paired) return true;
    return isPairedCredentials(this.socket?.authState?.creds || this.credentials);
  }

  async start() {
    const { state, saveCreds } = await useDatabaseAuthState(this.account.id);
    this.credentials = state.creds;
    const version = await resolveWaVersion();

    // An unfinished pairing attempt leaves a provisional identity in the
    // stored credentials (the phone jid, marked with name "~"). Kept, every
    // later connection tries to log in as a device WhatsApp never confirmed
    // and is refused ("Connection Failure"). A *completed* pairing also keeps
    // its identity there, so only the unfinished one is rolled back.
    if (state.creds?.pairingCode && !isPairedCredentials(state.creds)) {
      state.creds.me = undefined;
      state.creds.pairingCode = undefined;
      await saveCreds().catch(() => undefined);
    }

    const socket = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      logger: silentLogger,
      printQRInTerminal: false,
      // WhatsApp Web itself, which is what a linked device is allowed to be.
      // The version above is fetched rather than bundled, so this is not the
      // stale client that used to be refused with 405. A "Desktop" user agent
      // must not be used here: it is announced to WhatsApp as an ELECTRON
      // companion, and that handshake is refused with `400 bad-request`, so no
      // pairing code can ever be accepted.
      browser: Browsers.ubuntu('Chrome'),
      syncFullHistory: false,
      markOnlineOnConnect: false,
      generateHighQualityLinkPreview: false,
      // Each QR reference stays valid for two minutes instead of twenty
      // seconds. A pairing code is typed by hand, so the connection must not
      // close while the worker is still entering it.
      qrTimeout: 120_000,
      connectTimeoutMs: 60_000,
      defaultQueryTimeoutMs: 60_000,
      keepAliveIntervalMs: 20_000,
      getMessage: async () => undefined,
    });
    this.socket = socket;

    socket.ev.on('creds.update', saveCreds);

    // Pairing-code linking. When the worker chooses the pairing-code method,
    // the account row carries the phone number to link and an eight-character
    // code the worker types on the phone. The same stored code is requested
    // again on every reconnect, so it stays on screen until the number links.
    if (
      this.account?.pairing_method === 'pairing' &&
      this.account?.pairing_phone &&
      !this.isPaired()
    ) {
      void this.requestPairingCode().catch(() => undefined);
    }

    socket.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr, isNewLogin } = update;
      if (isNewLogin) {
        // The phone accepted the code. WhatsApp restarts the socket now, and
        // the stored identity must be kept so the restart logs in instead of
        // registering again.
        this.paired = true;
        void this.handlers.onPaired?.();
      }
      if (qr) {
        // The first update is the proof that the connection is live enough for
        // a pairing request, so the code is requested from here on.
        this.markReady?.();
        if (!this.skipQr) {
          this.qr = qr;
          void this.handlers.onQr?.(qr);
        }
      }
      if (connection === 'open') {
        this.markReady?.();
        this.qr = '';
        this.pairingCode = '';
        this.paired = true;
        void this.handlers.onOpen?.(socket.user?.id);
      }
      if (connection === 'close') {
        if (this.closing) return;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const reason = lastDisconnect?.error?.message || 'The WhatsApp connection closed.';
        this.lastCloseReason = reason;
        this.markClosed?.();
        // Roll the provisional identity back so a failed attempt never leaves
        // a session that can only fail to log in from then on. A pairing that
        // the phone already confirmed is untouched. The code itself is kept:
        // it is the one on the worker's screen, and WhatsApp needs it to
        // unwrap the key bundle when the phone enters it.
        if (!isPairedCredentials(state.creds)) {
          state.creds.me = undefined;
          await saveCreds().catch(() => undefined);
        }
        void this.handlers.onClose?.({ statusCode, reason });
      }
    });

    // Delivery verification. Baileys reports server, delivery and read acks
    // separately; only delivery/read acks count as a verified delivery.
    socket.ev.on('messages.update', (updates) => {
      for (const update of updates || []) {
        const id = update?.key?.id;
        const level = STATUS[update?.update?.status];
        if (id && level) void this.handlers.onReceipt?.(id, level);
      }
    });
    socket.ev.on('message-receipt.update', (updates) => {
      for (const update of updates || []) {
        const id = update?.key?.id;
        if (!id) continue;
        const level = update?.receipt?.readTimestamp ? 'read' : 'delivered';
        void this.handlers.onReceipt?.(id, level);
      }
    });

    socket.ev.on('messages.upsert', ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const message of messages || []) {
        if (!message?.key || message.key.fromMe) continue;
        void this.handlers.onMessage?.(message);
      }
    });

    // The account's own directory: its saved contacts, the numbers it has
    // chatted with, the groups it is in and every member of those groups.
    socket.ev.on('contacts.upsert', (contacts) => {
      if (contacts?.length) void this.handlers.onContacts?.(contacts);
    });
    socket.ev.on('contacts.update', (contacts) => {
      if (contacts?.length) void this.handlers.onContacts?.(contacts);
    });
    socket.ev.on('messaging-history.set', (payload) => {
      if (payload?.contacts?.length || payload?.chats?.length || payload?.messages?.length) {
        void this.handlers.onHistory?.(payload);
      }
    });
    socket.ev.on('chats.upsert', (chats) => {
      if (chats?.length) void this.handlers.onHistory?.({ chats });
    });
    socket.ev.on('groups.upsert', (groups) => {
      if (groups?.length) void this.handlers.onGroups?.(groups);
    });
    socket.ev.on('groups.update', (groups) => {
      for (const group of groups || []) {
        if (group?.id) void this.handlers.onGroupUpdate?.(group.id);
      }
    });
    socket.ev.on('group-participants.update', (update) => {
      if (update?.id) void this.handlers.onGroupUpdate?.(update.id);
    });
  }

  /**
   * The eight-character code for this account, generated once and reused.
   * A code that is already stored is the one the worker can see, so a
   * reconnecting socket requests it again instead of replacing it.
   */
  async ensurePairingCode() {
    const stored = String(this.pairingCode || this.account?.pairing_code || '')
      .trim()
      .toUpperCase();
    if (stored.length === 8) {
      this.pairingCode = stored;
      return stored;
    }
    const code = newPairingCode();
    this.pairingCode = code;
    this.account = { ...(this.account || {}), pairing_code: code };
    await this.handlers.onPairingCode?.(code);
    return code;
  }

  /**
   * Asks WhatsApp for the eight-character code the worker types on the phone.
   *
   * The request can only be delivered once the socket is open and has received
   * its first server update; asking any earlier is rejected by WhatsApp with
   * "Connection Closed", which is why the code used to never appear. It is
   * safe to call repeatedly: callers share one in-flight request, a code that
   * is already on screen is not replaced unless `force` is set, and a failed
   * attempt backs off before asking again.
   */
  requestPairingCode(force = false) {
    // A device that is already linked needs no code, and asking for one would
    // overwrite the identity the pairing just wrote.
    if (this.isPaired()) return Promise.resolve('');
    if (force) {
      this.pairingCode = '';
      this.pairingRequested = false;
      if (this.account) this.account.pairing_code = '';
    }
    if (this.pairingCode && this.pairingRequested) return Promise.resolve(this.pairingCode);
    if (this.pairingRequest) return this.pairingRequest;
    const phone = normalizePairingPhone(this.account?.pairing_phone);
    if (!phone) return Promise.reject(new Error('The account has no phone number to pair.'));
    // The code from the last request is still the one WhatsApp issued, so it is
    // kept instead of asking again (see PAIRING_REUSE_MS). Asking on every
    // reconnect is what got the number rate-limited in the first place.
    const storedCode = String(this.pairingCode || this.account?.pairing_code || '').trim();
    const requestedAt = Date.parse(this.account?.pairing_requested_at || '') || 0;
    if (!force && storedCode.length === 8 && Date.now() - requestedAt < PAIRING_REUSE_MS) {
      this.pairingCode = storedCode;
      return Promise.resolve(storedCode);
    }
    if (Date.now() - this.lastPairingFailureAt < 60_000) return Promise.resolve('');

    this.pairingRequest = (async () => {
      try {
        // The code is stored before the request, so it is on screen while
        // WhatsApp is still opening the pairing request.
        const code = await this.ensurePairingCode();
        // Wait for the socket to be live enough to send on. If it closes
        // first, the real WhatsApp reason is reported instead of a timeout,
        // so a refused client version is never mistaken for a slow network.
        await Promise.race([
          this.ready,
          this.closed.then(() => {
            throw new Error(this.lastCloseReason || 'The WhatsApp connection closed.');
          }),
          new Promise((_, reject) =>
            setTimeout(
              () => reject(new Error('WhatsApp did not open the connection in time.')),
              45_000,
            ),
          ),
        ]);
        if (!this.socket?.ws?.isOpen) {
          throw new Error('WhatsApp closed the connection before the code was requested.');
        }
        const requested = await this.socket.requestPairingCode(phone, code);
        if (!requested) throw new Error('WhatsApp did not return a pairing code.');
        this.pairingRequested = true;
        this.skipQr = true;
        this.account = { ...(this.account || {}), pairing_requested_at: new Date().toISOString() };
        if (requested !== code) {
          this.pairingCode = requested;
          await this.handlers.onPairingCode?.(requested);
        }
        return this.pairingCode;
      } catch (error) {
        this.lastPairingFailureAt = Date.now();
        await this.handlers.onPairingError?.(String(error?.message || error).slice(0, 240));
        throw error;
      } finally {
        this.pairingRequest = null;
      }
    })();
    return this.pairingRequest;
  }

  isReady() {
    return Boolean(this.socket?.user?.id);
  }

  send(jid, content) {
    if (!this.socket) throw new Error('The WhatsApp account is not connected.');
    return this.socket.sendMessage(jid, content);
  }

  /** Same shape as a Baileys socket, used by the shared sender helpers. */
  sendMessage(jid, content) {
    return this.send(jid, content);
  }

  async stop() {
    this.closing = true;
    try {
      this.socket?.end?.(undefined);
    } catch {
      // A socket that is already closed needs no further work.
    }
    this.socket = null;
  }
}

/** Extracts the readable text of an inbound message. */
export function inboundText(message) {
  const content = message?.message;
  if (!content) return '';
  return (
    content.conversation ||
    content.extendedTextMessage?.text ||
    content.buttonsResponseMessage?.selectedButtonId ||
    content.listResponseMessage?.singleSelectReply?.selectedRowId ||
    ''
  ).trim();
}

export function closeReason(code) {
  if (code === DisconnectReason?.loggedOut || code === 401) return 'loggedOut';
  if (code === 440) return 'replaced';
  return 'retry';
}
