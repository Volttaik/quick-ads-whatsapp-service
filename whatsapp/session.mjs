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
  }

  async start() {
    const { directory } = sessionDirectory(this.account.id);
    await mkdir(directory, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(directory);
    const { version } = await fetchLatestBaileysVersion();

    const socket = makeWASocket({
      version,
      auth: state,
      logger: silentLogger,
      printQRInTerminal: false,
      browser: Browsers.ubuntu('Quick Ads'),
      syncFullHistory: false,
      markOnlineOnConnect: false,
      generateHighQualityLinkPreview: false,
    });
    this.socket = socket;

    socket.ev.on('creds.update', saveCreds);

    /**
     * Pairing-code linking.
     *
     * When the worker chooses the pairing-code method, the account row carries
     * the phone number to link. WhatsApp hands back an eight-character code\n     * that the worker types on the phone instead of scanning a QR image. The
     * request is made once per session attempt, and only while the credentials\n     * are not registered yet.
     */
    if (this.account?.pairing_method === 'pairing' && this.account?.pairing_phone && !state.creds?.registered) {
      try {
        const code = await socket.requestPairingCode(String(this.account.pairing_phone).replace(/\D/g, ''));
        if (code) void this.handlers.onPairingCode?.(code);
        // A pairing code replaces the QR image for this account.\n        this.skipQr = true;
      } catch (error) {
        void this.handlers.onPairingError?.(
          String(error?.message || error).slice(0, 240),
        );
      }
    }

    socket.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr && !this.skipQr) {
        this.qr = qr;
        void this.handlers.onQr?.(qr);
      }
      if (connection === 'open') {
        this.qr = '';
        void this.handlers.onOpen?.(socket.user?.id);
      }
      if (connection === 'close') {
        if (this.closing) return;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const reason = lastDisconnect?.error?.message || 'The WhatsApp connection closed.';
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
