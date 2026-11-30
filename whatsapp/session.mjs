import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import { mkdir } from 'node:fs/promises';
import { sessionDirectory } from './sender.mjs';

const silentLogger = pino({ level: process.env.BAILEYS_LOG_LEVEL || 'warn' });

/** WhatsApp delivery status numbers reported by Baileys. */
const STATUS = { 0: 'failed', 1: 'pending', 2: 'submitted', 3: 'delivered', 4: 'read', 5: 'read' };

/**
 * One linked WhatsApp device for one worker account.
 *
 * The session credentials live in a per-account directory so a restart
 * restores the link without a new QR scan. Nothing about the session is
 * exposed to a browser.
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
    /** Shared in-flight pairing request, so two callers never race. */
    this.pairingRequest = null;
    this.lastPairingFailureAt = 0;
    /** Resolves once WhatsApp is ready to accept a pairing request. */
    this.ready = new Promise((resolve) => {
      this.markReady = resolve;
    });
    this.ready.catch(() => undefined);
  }

  async start() {
    const { directory } = sessionDirectory(this.account.id);
    await mkdir(directory, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(directory);
    const { version } = await fetchLatestBaileysVersion();

    // A pairing attempt that never completed leaves a provisional identity in
    // the stored credentials. Kept, every later connection tries to log in as
    // a device WhatsApp never confirmed and is refused ("Connection Failure").
    if (state.creds && !state.creds.registered && state.creds.me) {
      state.creds.me = undefined;
      state.creds.pairingCode = undefined;
      await saveCreds().catch(() => undefined);
    }

    const socket = makeWASocket({
      version,
      auth: state,
      logger: silentLogger,
      printQRInTerminal: false,
      // WhatsApp only accepts a real browser and operating-system pair when a
      // phone number is linked: this advertises "Chrome (Ubuntu)" (platform 1).
      // A custom label here is sent as the companion platform display and the
      // pairing is rejected, so the worker's code can never be used.
      browser: Browsers.ubuntu('Chrome'),
      syncFullHistory: false,
      markOnlineOnConnect: false,
      generateHighQualityLinkPreview: false,
    });
    this.socket = socket;

    socket.ev.on('creds.update', saveCreds);

    // Pairing-code linking. When the worker chooses the pairing-code method,
    // the account row carries the phone number to link and WhatsApp hands back
    // an eight-character code the worker types on the phone. The request is
    // made as soon as the socket is usable (see requestPairingCode).
    if (this.account?.pairing_method === 'pairing' && this.account?.pairing_phone) {
      void this.requestPairingCode().catch(() => undefined);
    }

    socket.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;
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
        void this.handlers.onOpen?.(socket.user?.id);
      }
      if (connection === 'close') {
        if (this.closing) return;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const reason = lastDisconnect?.error?.message || 'The WhatsApp connection closed.';
        // Roll the provisional identity back so a failed attempt never leaves
        // a session that can only fail to log in from then on.
        if (this.account?.pairing_method === 'pairing' && !state.creds?.registered) {
          state.creds.me = undefined;
          state.creds.pairingCode = undefined;
          this.pairingCode = '';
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
    if (this.socket?.authState?.creds?.registered) return Promise.resolve('');
    if (force) this.pairingCode = '';
    if (this.pairingCode) return Promise.resolve(this.pairingCode);
    if (this.pairingRequest) return this.pairingRequest;
    const phone = String(this.account?.pairing_phone || '').replace(/\D/g, '');
    if (!phone) return Promise.reject(new Error('The account has no phone number to pair.'));
    if (Date.now() - this.lastPairingFailureAt < 20_000) return Promise.resolve('');

    this.pairingRequest = (async () => {
      try {
        await Promise.race([
          this.ready,
          new Promise((_, reject) =>
            setTimeout(
              () => reject(new Error('WhatsApp did not open the connection in time.')),
              30_000,
            ),
          ),
        ]);
        const code = await this.socket.requestPairingCode(phone);
        if (!code) throw new Error('WhatsApp did not return a pairing code.');
        this.pairingCode = code;
        this.skipQr = true;
        await this.handlers.onPairingCode?.(code);
        return code;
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
