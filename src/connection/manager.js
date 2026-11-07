import { createHash } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import { config } from '../config.js';
import { baileysLogger, logger } from '../logger.js';
import { errorMessage } from '../utils/errors.js';

function jidDigits(value) {
  return String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

export class ConnectionManager {
  constructor() {
    this.socket = null;
    this.status = 'connecting';
    this.qr = null;
    this.phoneNumber = '';
    this.lastConnectedAt = null;
    this.lastError = '';
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.stopping = false;
    this.connecting = false;
    this.pairing = null;
    this.deliveryListeners = new Set();
    this.messageListeners = new Set();
    this.groupListeners = new Set();
    this.connectedListeners = new Set();
  }

  onDelivered(listener) {
    this.deliveryListeners.add(listener);
    return () => this.deliveryListeners.delete(listener);
  }

  /** Receives `delivered` / `read` acknowledgements for messages we sent. */
  onReceipt(listener) {
    this.deliveryListeners.add(listener);
    return () => this.deliveryListeners.delete(listener);
  }

  /** Receives inbound direct messages (used for opt-in and STOP). */
  onMessage(listener) {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  /** Fires when a session becomes usable, including after a reconnect. */
  onConnected(listener) {
    this.connectedListeners.add(listener);
    return () => this.connectedListeners.delete(listener);
  }

  emitConnected() {
    for (const listener of this.connectedListeners) {
      try {
        listener();
      } catch (error) {
        logger.error({ error: errorMessage(error) }, 'connection listener failed');
      }
    }
  }

  /** Fires when the account is added to or removed from a group. */
  onGroupsChanged(listener) {
    this.groupListeners.add(listener);
    return () => this.groupListeners.delete(listener);
  }

  emitGroupsChanged() {
    for (const listener of this.groupListeners) {
      try {
        listener();
      } catch (error) {
        logger.error({ error: errorMessage(error) }, 'group change listener failed');
      }
    }
  }

  emitDelivered(messageId, status = 'delivered') {
    for (const listener of this.deliveryListeners) {
      try {
        listener(messageId, status);
      } catch (error) {
        logger.error({ error: errorMessage(error) }, 'delivery listener failed');
      }
    }
  }

  emitMessage(message) {
    for (const listener of this.messageListeners) {
      try {
        listener(message);
      } catch (error) {
        logger.error({ error: errorMessage(error) }, 'message listener failed');
      }
    }
  }

  snapshot() {
    return {
      status: this.status,
      phoneNumber: this.phoneNumber,
      qr: this.qr,
      pairingCode: this.pairing?.code || null,
      pairingPhone: this.pairing?.phone || null,
      pairingExpiresAt: this.pairing?.expiresAt || null,
      registered: Boolean(this.socket?.authState?.creds?.registered),
      lastConnectedAt: this.lastConnectedAt,
      lastError: this.lastError,
    };
  }

  /**
   * Requests a linked-device pairing code for an international phone number.
   * The code is short lived and only valid while the socket is unregistered.
   */
  async requestPairingCode(phoneNumber) {
    const digits = String(phoneNumber || '').replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      throw new Error('Enter the WhatsApp number in international format, including the country code.');
    }
    if (this.isConnected()) throw new Error('WhatsApp is already connected.');
    if (!this.socket) throw new Error('The WhatsApp socket is still starting. Try again in a moment.');
    if (this.socket.authState?.creds?.registered) {
      throw new Error('This session is already paired. Sign out of the linked device before pairing again.');
    }

    const code = await this.socket.requestPairingCode(digits);
    this.pairing = {
      phone: digits,
      code,
      requestedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    this.status = 'connecting';
    this.lastError = '';
    logger.info({ phone: digits }, 'WhatsApp pairing code requested');
    return this.snapshot();
  }

  /**
   * Recreates the socket so an expired QR code is regenerated. Passing
   * clearSession removes the stored credentials first, which is required when
   * the linked device was removed from WhatsApp.
   */
  async restart({ clearSession = false } = {}) {
    this.stopping = false;
    this.reconnectAttempts = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      this.socket?.end(undefined);
    } catch {
      // The socket may already be closed.
    }
    this.socket = null;
    this.qr = null;
    this.pairing = null;
    this.status = 'connecting';
    this.lastError = '';
    if (clearSession) {
      await rm(config.authDir, { recursive: true, force: true });
    }
    await mkdir(config.authDir, { recursive: true });
    await this.connect();
    return this.snapshot();
  }

  isConnected() {
    return this.status === 'connected' && Boolean(this.socket);
  }

  async start() {
    await mkdir(config.authDir, { recursive: true });
    await this.connect();
  }

  async connect() {
    if (this.connecting || this.stopping) return;
    this.connecting = true;
    this.status = this.status === 'connected' ? 'connecting' : this.status;
    try {
      const { state, saveCreds } = await useMultiFileAuthState(config.authDir);
      const { version } = await fetchLatestBaileysVersion();
      const socket = makeWASocket({
        version,
        auth: state,
        logger: baileysLogger,
        // WhatsApp validates this identity for pairing-code requests; a
        // canonical browser name is accepted where "Desktop" can be refused.
        browser: Browsers.macOS('Chrome'),
        printQRInTerminal: false,
        syncFullHistory: false,
        markOnlineOnConnect: false,
        generateHighQualityLinkPreview: false,
        getMessage: async () => undefined,
      });
      this.socket = socket;

      socket.ev.on('creds.update', saveCreds);
      // Baileys may generate credentials during socket construction, before
      // the creds.update listener is attached. Persist them immediately so an
      // unpaired or freshly linked session survives a service restart.
      await saveCreds();
      socket.ev.on('connection.update', (update) => {
        void this.handleConnectionUpdate(update);
      });
      socket.ev.on('messages.update', (updates) => {
        for (const item of updates) {
          // Baileys status: 3 = delivered, 4 = read, 5 = played.
          const status = Number(item.update?.status);
          if (!item.key?.id || !Number.isFinite(status)) continue;
          if (status === 3) this.emitDelivered(item.key.id, 'delivered');
          else if (status >= 4) this.emitDelivered(item.key.id, 'read');
        }
      });
      socket.ev.on('message-receipt.update', (updates) => {
        for (const item of updates) {
          if (!item.key?.id) continue;
          if (item.receipt?.readTimestamp) this.emitDelivered(item.key.id, 'read');
          else if (item.receipt?.receiptTimestamp) this.emitDelivered(item.key.id, 'delivered');
        }
      });
      // A newly added group should be considered for Auto Approve without
      // waiting for the next periodic directory sync.
      const groupChanged = () => this.emitGroupsChanged();
      socket.ev.on('groups.upsert', groupChanged);
      socket.ev.on('groups.update', groupChanged);
      socket.ev.on('group-participants.update', groupChanged);
      socket.ev.on('messages.upsert', ({ messages, type }) => {
        if (type !== 'notify') return;
        for (const message of messages || []) {
          const body =
            message.message?.conversation ||
            message.message?.extendedTextMessage?.text ||
            message.message?.imageMessage?.caption ||
            message.message?.videoMessage?.caption ||
            message.message?.buttonsResponseMessage?.selectedDisplayText ||
            message.message?.listResponseMessage?.title ||
            '';
          this.emitMessage({
            id: message.key?.id || '',
            jid: message.key?.remoteJid || '',
            // Direct phone JID for LID-addressed chats, when WhatsApp provides it.
            senderPn: message.key?.senderPn || message.key?.participantPn || '',
            participant: message.key?.participant || '',
            fromMe: Boolean(message.key?.fromMe),
            pushName: message.pushName || '',
            text: body,
            timestamp: Number(message.messageTimestamp) || Math.floor(Date.now() / 1000),
          });
        }
      });
      logger.info({ version }, 'Baileys socket created');
    } catch (error) {
      this.lastError = errorMessage(error);
      this.status = 'error';
      logger.error({ error: this.lastError }, 'failed to create Baileys socket');
      this.scheduleReconnect();
    } finally {
      this.connecting = false;
    }
  }

  async handleConnectionUpdate(update) {
    if (update.qr) {
      this.qr = update.qr;
      this.status = 'qr';
      this.lastError = '';
      logger.info('WhatsApp QR code updated; waiting for a linked-device scan');
    }
    if (update.connection === 'connecting') {
      if (this.status !== 'qr') this.status = 'connecting';
    }
    if (update.connection === 'open') {
      this.status = 'connected';
      this.qr = null;
      this.pairing = null;
      this.lastError = '';
      this.reconnectAttempts = 0;
      this.lastConnectedAt = new Date().toISOString();
      this.phoneNumber = jidDigits(this.socket?.user?.id);
      logger.info({ phoneNumber: this.phoneNumber }, 'WhatsApp connected');
      // Join/metadata events can fire before the connection is ready. A full
      // directory and participant reconciliation on open closes that gap and
      // recovers anything missed while Railway was restarting.
      this.emitConnected();
      this.emitGroupsChanged();
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
    }
    if (update.connection === 'close') {
      const statusCode = Number(update.lastDisconnect?.error?.output?.statusCode);
      const loggedOut = statusCode === DisconnectReason.loggedOut;
      this.status = loggedOut ? 'disconnected' : 'connecting';
      this.qr = null;
      this.pairing = null;
      this.phoneNumber = '';
      this.lastError = update.lastDisconnect?.error
        ? errorMessage(update.lastDisconnect.error)
        : `Connection closed (${statusCode || 'unknown'}).`;
      logger.warn({ statusCode, loggedOut, error: this.lastError }, 'WhatsApp connection closed');
      try {
        this.socket?.end(undefined);
      } catch {
        // The socket may already be closed.
      }
      this.socket = null;
      if (loggedOut) {
        logger.error('WhatsApp linked device was logged out. Scan a new QR code to reconnect.');
        return;
      }
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.stopping || this.reconnectTimer) return;
    this.reconnectAttempts += 1;
    const delay = Math.min(60_000, 5_000 * 2 ** Math.min(this.reconnectAttempts - 1, 4));
    logger.info({ delayMs: delay }, 'scheduling WhatsApp reconnect');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }

  async waitUntilConnected({ timeoutMs = 30_000, shouldAbort = () => false } = {}) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (this.isConnected()) return true;
      if (shouldAbort()) return false;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return this.isConnected();
  }

  async sendMessage(jid, content, options = {}) {
    if (!this.socket || !this.isConnected()) {
      throw new Error('WhatsApp is not connected.');
    }
    return this.socket.sendMessage(jid, content, options);
  }

  /**
   * Reads what WhatsApp exposes for a contact: an available display name and
   * the profile picture URL. WhatsApp may refuse either; an empty value is a
   * normal result. A connection failure returns null so the caller does not
   * cache a transient failure as "no profile".
   */
  async profileFor(phone) {
    const digits = jidDigits(phone);
    if (!digits) return { displayName: '', profilePictureUrl: '' };
    if (!this.socket || !this.isConnected()) return null;
    const jid = `${digits}@s.whatsapp.net`;
    let displayName = '';
    let profilePictureUrl = '';
    try {
      const results = await this.socket.onWhatsApp(jid);
      const match = Array.isArray(results) ? results.find((item) => item?.jid) : null;
      const target = match?.jid || jid;
      if (match?.notify) displayName = match.notify;
      try {
        profilePictureUrl = await this.socket.profilePictureUrl(target, 'image');
      } catch {
        profilePictureUrl = '';
      }
    } catch {
      return null;
    }
    try {
      const store = this.socket.store;
      const contact = store?.contacts?.[jid];
      const name = contact?.name || contact?.notify || contact?.verifiedName;
      if (!displayName && name) displayName = name;
    } catch {
      // Older Baileys builds do not expose the contact store.
    }
    return {
      displayName: String(displayName || '').slice(0, 120),
      profilePictureUrl: String(profilePictureUrl || '').slice(0, 1000),
    };
  }

  /**
   * Groups the Quick Ads account already belongs to (never auto-joins).
   * Participant metadata is returned exactly as WhatsApp exposes it: a phone
   * JID, an LID, or both. No phone number is derived from an LID.
   */
  async listParticipatingGroups() {
    if (!this.socket || !this.isConnected()) return [];
    const groups = await this.socket.groupFetchAllParticipating();
    const ownNumber = jidDigits(this.socket?.user?.id);
    return Object.values(groups || {}).map((group) => {
      const participants = Array.isArray(group.participants) ? group.participants : [];
      const me = participants.find((participant) => jidDigits(participant.id) === ownNumber);
      const isAdmin = me?.admin === 'admin' || me?.admin === 'superadmin';
      // "announce" groups are admin-only. The bot can post there only when it
      // is an admin; otherwise the owner must not auto-authorize the group.
      const allowsPromotions = !group.announce || isAdmin;
      const directory = participants
        // The service account itself is never a recipient in its directory.
        .filter((participant) => participant !== me)
        .map((participant) => ({
          id: String(participant.id || ''),
          lid:
            String(participant.lid || '') ||
            (String(participant.id || '').endsWith('@lid') ? String(participant.id) : ''),
          phoneNumber: String(participant.phoneNumber || ''),
          name: String(participant.name || participant.notify || participant.username || '').slice(0, 120),
          admin: String(participant.admin || ''),
        }))
        .filter((participant) => participant.id || participant.lid || participant.phoneNumber);
      // A cheap fingerprint lets the service skip unchanged groups while still
      // noticing a join/leave or an admin change.
      const fingerprint = createHash('sha256')
        .update(
          JSON.stringify({
            subject: group.subject || '',
            announce: Boolean(group.announce),
            participants: directory
              .map((item) => `${item.id}|${item.lid}|${item.phoneNumber}|${item.admin}`)
              .sort(),
          }),
        )
        .digest('hex')
        .slice(0, 40);
      return {
        whatsappGroupId: group.id,
        name: group.subject || '',
        memberCount: participants.length,
        announce: Boolean(group.announce),
        botIsAdmin: Boolean(isAdmin),
        allowsPromotions,
        participants: directory,
        fingerprint,
      };
    });
  }

  /**
   * Verifies that a group message came from an admin and returns the group's
   * current posting permissions. Used only for explicit in-group
   * authorization commands; group membership never creates recipient consent.
   */
  async groupAuthorizationInfo(groupId, participantJid) {
    if (!this.socket || !this.isConnected() || !groupId) return null;
    const metadata = await this.socket.groupMetadata(groupId);
    const participants = Array.isArray(metadata?.participants) ? metadata.participants : [];
    const localId = (value) => String(value || '').split('@')[0].split(':')[0];
    const me = participants.find(
      (participant) =>
        localId(participant.id) === localId(this.socket?.user?.id) ||
        localId(participant.id) === String(this.socket?.user?.id || '').replace(/\D/g, ''),
    );
    const sender = participants.find((participant) => localId(participant.id) === localId(participantJid));
    const botIsAdmin = me?.admin === 'admin' || me?.admin === 'superadmin';
    return {
      isAdmin: sender?.admin === 'admin' || sender?.admin === 'superadmin',
      group: {
        whatsappGroupId: metadata?.id || groupId,
        name: metadata?.subject || '',
        memberCount: participants.length,
        announce: Boolean(metadata?.announce),
        botIsAdmin: Boolean(botIsAdmin),
        allowsPromotions: !metadata?.announce || botIsAdmin,
      },
    };
  }

  async joinGroup(inviteUrl) {
    if (!this.socket || !this.isConnected()) {
      throw new Error('WhatsApp is not connected.');
    }
    let url;
    try {
      url = new URL(inviteUrl);
    } catch {
      throw new Error('Invalid WhatsApp group invitation link.');
    }
    if (!/chat\.whatsapp\.com$/i.test(url.hostname)) {
      throw new Error('Invalid WhatsApp group invitation link.');
    }
    const code = url.pathname.split('/').filter(Boolean).pop();
    if (!code) throw new Error('Invalid WhatsApp group invitation code.');

    const groupId = await this.socket.groupAcceptInvite(code);
    let metadata = null;
    try {
      metadata = await this.socket.groupMetadata(groupId);
    } catch (error) {
      logger.warn({ groupId, error: errorMessage(error) }, 'joined group but could not read metadata');
    }
    return {
      whatsappGroupId: groupId,
      name: metadata?.subject,
      memberCount: metadata?.participants?.length,
      status: 'joined',
    };
  }

  async stop() {
    this.stopping = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    try {
      this.socket?.end(undefined);
    } catch {
      // Ignore shutdown errors.
    }
    this.socket = null;
    this.status = 'disconnected';
  }
}
