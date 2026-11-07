import { logger } from '../logger.js';
import { errorMessage } from '../utils/errors.js';

export const WELCOME_MESSAGE =
  'Hi! We are Quick Ads. Welcome! Save our number so you can easily find us and receive updates about new ' +
  'advertisements and offers. You can unsubscribe at any time by replying STOP.';

const STOP_WORDS = new Set([
  'stop',
  'stop ads',
  'unsubscribe',
  'opt out',
  'opt-out',
  'optout',
  'remove me',
  'cancel',
]);

function replyJid(jid) {
  return jid?.includes('@') ? jid : `${String(jid || '').replace(/\D/g, '')}@s.whatsapp.net`;
}

/**
 * Only direct conversations with the Quick Ads account can create an opt-in.
 * Group membership is never treated as consent, and the bot's own number is
 * never added to its audience.
 */
export class InboundHandler {
  constructor({ connection, audience }) {
    this.connection = connection;
    this.audience = audience;
    this.unsubscribe = null;
    this.handled = new Set();
  }

  start() {
    if (this.unsubscribe) return;
    this.unsubscribe = this.connection.onMessage((message) => void this.handle(message));
    logger.info('inbound opt-in and unsubscribe handling started');
  }

  stop() {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  async handle(message) {
    if (!message || message.fromMe) return;
    const chatJid = replyJid(message.jid);
    // Direct chats only. A group member never becomes a subscriber just
    // because they happened to be in a group the account was added to.
    if (!chatJid || chatJid === 'status@broadcast') return;
    if (chatJid.endsWith('@g.us') || chatJid.endsWith('@broadcast')) return;

    // WhatsApp can address a direct chat with an @lid JID. The phone JID is
    // supplied separately; without it there is no number we could consent.
    const identityJid = chatJid.endsWith('@s.whatsapp.net') ? chatJid : String(message.senderPn || '');
    if (!identityJid.endsWith('@s.whatsapp.net')) return;

    const ownNumber = String(this.connection.phoneNumber || '').replace(/\D/g, '');
    const phone = String(identityJid.split('@')[0].split(':')[0]).replace(/\D/g, '');
    if (!phone || phone.length < 8 || phone === ownNumber) return;

    // Baileys may redeliver the same message after a reconnect.
    if (message.id) {
      if (this.handled.has(message.id)) return;
      this.handled.add(message.id);
      if (this.handled.size > 1000) this.handled.delete(this.handled.values().next().value);
    }

    const text = String(message.text || '').trim().toLowerCase();

    try {
      if (STOP_WORDS.has(text)) {
        await this.audience.optOut(phone);
        await this.reply(chatJid, 'You have been unsubscribed from Quick Ads promotional messages. Reply START if you would like to receive them again.');
        logger.info({ phone }, 'recipient unsubscribed');
        return;
      }

      // Any direct message is a voluntary opt-in. The API stores the consent
      // source and decides whether a welcome is still due.
      const result = await this.audience.registerOptIn({
        phone,
        whatsappId: identityJid,
        displayName: message.pushName || '',
        source: message.source || 'inbound_message',
      });

      if (result?.welcomeNeeded) {
        await this.reply(chatJid, WELCOME_MESSAGE);
        await this.audience.markWelcome(phone);
      }
      logger.info({ phone, alreadySubscribed: Boolean(result?.alreadySubscribed) }, 'recipient opted in');
    } catch (error) {
      logger.error({ phone, error: errorMessage(error) }, 'inbound message handling failed');
    }
  }

  async reply(jid, text) {
    try {
      await this.connection.sendMessage(jid, { text });
    } catch (error) {
      logger.warn({ jid, error: errorMessage(error) }, 'could not send inbound reply');
    }
  }
}
