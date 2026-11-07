import { config } from '../config.js';
import { logger } from '../logger.js';
import { errorMessage } from '../utils/errors.js';

export const CATEGORY_OPTIONS = [
  { name: 'Phones & Electronics', emoji: '📱' },
  { name: 'Cars & Vehicles', emoji: '🚗' },
  { name: 'Fashion & Clothing', emoji: '👗' },
  { name: 'Music & Entertainment', emoji: '🎵' },
  { name: 'Property & Accommodation', emoji: '🏠' },
  { name: 'Jobs & Opportunities', emoji: '💼' },
  { name: 'Food & Restaurants', emoji: '🍽️' },
  { name: 'Education', emoji: '🎓' },
  { name: 'General Products & Services', emoji: '🛍️' },
];

const CATEGORY_NAMES = CATEGORY_OPTIONS.map((item) => item.name);
const WEBSITE = config.websiteUrl;

export const WELCOME_MESSAGE =
  "Hey there! Welcome to Quick Ads! 👋\n\n" +
  "We're here to help you discover interesting products, services, businesses, offers and opportunities around you. " +
  "From phones and cars to fashion, music, technology and much more, there's always something interesting to discover!\n\n" +
  'What would you like to do?\n' +
  '1️⃣ Explore Trending Ads\n' +
  '2️⃣ Find Something\n' +
  '3️⃣ Choose Interests\n' +
  '4️⃣ Post My Own Ad\n' +
  '5️⃣ Help\n\n' +
  "You can also tell us what you're interested in, and we'll help you discover relevant ads. " +
  "Let's get started! ✨";

export const MENU_MESSAGE =
  'What would you like to do? 😊\n\n' +
  '1️⃣ Explore Trending Ads\n' +
  '2️⃣ Find Something\n' +
  '3️⃣ Choose Interests\n' +
  '4️⃣ Post My Own Ad\n' +
  '5️⃣ Help\n\n' +
  'Reply with a number or a command like /trending.';

const INTERESTS_MESSAGE =
  'Great! What are you interested in discovering today? ✨\n\n' +
  CATEGORY_OPTIONS.map((item, index) => `${index + 1}. ${item.emoji} ${item.name}`).join('\n') +
  '\n\nYou can choose one or more (for example 1, 3, 7), or simply tell me what you are looking for.';

const NO_RESULTS_MESSAGE =
  "I couldn't find a fresh advertisement for that right now. New offers are added regularly, so please check again soon! 🙏";

const SEARCH_PROMPT =
  "Sure! What are you looking for? 🔎\n\nTell me a product, service or category — for example “phones”, “cars” or “food”.";

const HELP_MESSAGE =
  "Here's how Quick Ads works:\n\n" +
  '• /trending — browse trending advertisements\n' +
  '• /search — look for something specific\n' +
  '• /interests — choose the categories you care about\n' +
  '• /advertise — advertise your own product or business\n' +
  '• /menu — show the main menu\n' +
  '• /stop — stop promotional messages at any time\n\n' +
  `Have something to advertise? Create your campaign here:\n${WEBSITE}`;

const ADVERTISE_MESSAGE =
  "Have something you'd like people to discover? ✨\n\n" +
  'You can advertise your own product, service or business on Quick Ads! ' +
  'Create your advertisement here:\n' +
  `${WEBSITE}\n\n` +
  'It is simple: create your ad, choose a campaign, make payment and let Quick Ads handle the distribution.';

const CLOSING_MESSAGE =
  "That's what we've found for you! 😊\n\n" +
  'Would you like to explore another category or search for something else? ' +
  'Reply with a category, /trending, or /menu.';

const FALLBACK_MESSAGE =
  "Hey! You're chatting with Quick Ads, your advertising and discovery service.\n\n" +
  'You can use Quick Ads to:\n' +
  '• Discover trending advertisements\n' +
  '• Find products and services\n' +
  '• Explore advertisements based on your interests\n' +
  '• Advertise your own products or business\n\n' +
  `For more information, visit:\n${WEBSITE}\n\n` +
  'What would you like to discover today? Reply /menu to see the options.';

const STOP_WORDS = new Set([
  'stop',
  '/stop',
  'stop ads',
  'unsubscribe',
  'opt out',
  'opt-out',
  'optout',
  'remove me',
  'cancel',
]);

const START_WORDS = new Set(['start', '/start', 'resume ads']);
const MENU_WORDS = new Set(['menu', '/menu', 'hi', 'hello', 'hey', 'help me']);
const FALLBACK_COOLDOWN_MS = 15 * 60 * 1000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function replyJid(jid) {
  return jid?.includes('@') ? jid : `${String(jid || '').replace(/\D/g, '')}@s.whatsapp.net`;
}

function normalize(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function findCategory(value) {
  const text = normalize(value);
  if (!text) return '';
  return (
    CATEGORY_NAMES.find((name) => normalize(name) === text) ||
    CATEGORY_NAMES.find((name) => {
      const short = normalize(name).replace(/ & .*/, '');
      return text === short || text.includes(normalize(name));
    }) ||
    ''
  );
}

function parseInterests(value) {
  const selected = new Set();
  for (const token of String(value || '').split(/[,\n;]+/)) {
    const item = token.trim();
    if (!item) continue;
    const index = Number(item.replace(/[^\d]/g, ''));
    if (/^\d+$/.test(item) && index >= 1 && index <= CATEGORY_OPTIONS.length) {
      selected.add(CATEGORY_OPTIONS[index - 1].name);
      continue;
    }
    const direct = findCategory(item);
    if (direct) selected.add(direct);
  }
  return [...selected];
}

function interestsLabel(interests) {
  return interests
    .map((name) => {
      const found = CATEGORY_OPTIONS.find((item) => item.name === name);
      return found ? `${found.emoji} ${found.name}` : name;
    })
    .join(', ');
}

/**
 * Direct conversations with the Quick Ads account. Group membership is never
 * consent, and the bot's own number is never added to its audience.
 */
export class InboundHandler {
  constructor({ connection, audience, client, sender }) {
    this.connection = connection;
    this.audience = audience;
    this.client = client;
    this.sender = sender;
    this.unsubscribe = null;
    this.handled = new Set();
    this.queues = new Map();
  }

  start() {
    if (this.unsubscribe) return;
    this.unsubscribe = this.connection.onMessage((message) => void this.handle(message));
    logger.info('inbound conversation handling started');
  }

  stop() {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  async handle(message) {
    if (!message || message.fromMe) return;
    const chatJid = replyJid(message.jid);
    if (!chatJid || chatJid === 'status@broadcast') return;
    if (chatJid.endsWith('@g.us') || chatJid.endsWith('@broadcast')) return;

    const identityJid = chatJid.endsWith('@s.whatsapp.net') ? chatJid : String(message.senderPn || '');
    if (!identityJid.endsWith('@s.whatsapp.net')) return;

    const ownNumber = String(this.connection.phoneNumber || '').replace(/\D/g, '');
    const phone = String(identityJid.split('@')[0].split(':')[0]).replace(/\D/g, '');
    if (!phone || phone.length < 8 || phone === ownNumber) return;

    if (message.id) {
      if (this.handled.has(message.id)) return;
      this.handled.add(message.id);
      if (this.handled.size > 1000) this.handled.delete(this.handled.values().next().value);
    }

    // Messages from one contact are processed in order. This prevents a second
    // message from interrupting an active discovery sequence.
    const previous = this.queues.get(phone) || Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(() => this.process({ message, chatJid, identityJid, phone }))
      .catch((error) => {
        logger.error({ phone, error: errorMessage(error) }, 'inbound message handling failed');
      });
    this.queues.set(phone, next);
    next.finally(() => {
      if (this.queues.get(phone) === next) this.queues.delete(phone);
    });
  }

  async process({ message, chatJid, identityJid, phone }) {
    const text = String(message.text || '').trim();
    const normalized = normalize(text);

    try {
      if (STOP_WORDS.has(normalized)) {
        await this.audience.optOut(phone);
        await this.updateConversation(phone, { state: 'idle' });
        await this.reply(
          chatJid,
          'You have been unsubscribed from Quick Ads promotional messages. 🙏\n\nReply START if you would like to receive them again.',
        );
        logger.info({ phone }, 'recipient unsubscribed');
        return;
      }

      // STOP is persistent: another ordinary message must not silently opt the
      // contact back in. Only START resumes promotional messages.
      if (!START_WORDS.has(normalized) && this.audience?.isUnsubscribed?.(phone)) {
        await this.reply(
          chatJid,
          'You are currently unsubscribed from Quick Ads promotional messages. Reply START whenever you would like to receive them again. 🙏',
        );
        return;
      }

      const result = await this.audience.registerOptIn({
        phone,
        whatsappId: identityJid,
        displayName: message.pushName || '',
        source: message.source || 'inbound_message',
      });

      if (result?.welcomeNeeded) {
        const note =
          result.approvalStatus === 'pending'
            ? '\n\n⏳ Your request is waiting for approval. You can still explore, and we will keep your preferences saved.'
            : '';
        const sent = await this.reply(chatJid, `${WELCOME_MESSAGE}${note}`);
        if (sent) {
          await this.audience.markWelcome(phone).catch(() => undefined);
          await this.updateConversation(phone, { state: 'menu', markMenu: true });
        }
        return;
      }

      const conversation = await this.getConversation(phone);

      if (START_WORDS.has(normalized)) {
        await this.reply(chatJid, `Welcome back! 👋\n\n${MENU_MESSAGE}`);
        await this.updateConversation(phone, { state: 'menu', markMenu: true });
        return;
      }

      if (normalized === '/stop' || normalized === 'stop ads') {
        await this.audience.optOut(phone);
        await this.reply(chatJid, 'Promotional messages are now stopped. Reply START to resume.');
        return;
      }

      if (conversation.state === 'interests' || normalized === '/interests' || normalized === 'interests') {
        await this.handleInterests(chatJid, phone, text);
        return;
      }

      if (conversation.state === 'search' || normalized === '/search' || normalized === 'find something') {
        await this.handleSearch(chatJid, phone, text, conversation.state === 'search');
        return;
      }

      if (normalized === '/trending' || normalized === 'trending' || normalized === 'explore trending ads') {
        const interests = conversation.interests || [];
        await this.explore(chatJid, phone, { categories: interests.slice(0, 3) });
        return;
      }

      if (
        normalized === '/advertise' ||
        normalized === 'advertise' ||
        normalized === 'post my own ad' ||
        normalized === '4'
      ) {
        await this.reply(chatJid, ADVERTISE_MESSAGE);
        return;
      }

      if (normalized === '/help' || normalized === 'help' || normalized === '5') {
        await this.reply(chatJid, HELP_MESSAGE);
        return;
      }

      if (MENU_WORDS.has(normalized) || normalized === '1' || normalized === '2' || normalized === '3') {
        if (normalized === '1') {
          await this.explore(chatJid, phone, {});
          return;
        }
        if (normalized === '2') {
          await this.reply(chatJid, SEARCH_PROMPT);
          await this.updateConversation(phone, { state: 'search' });
          return;
        }
        if (normalized === '3') {
          await this.reply(chatJid, INTERESTS_MESSAGE);
          await this.updateConversation(phone, { state: 'interests' });
          return;
        }
        await this.reply(chatJid, `Welcome back! 👋\n\n${MENU_MESSAGE}`);
        await this.updateConversation(phone, { state: 'menu', markMenu: true });
        return;
      }

      const directCategory = findCategory(normalized);
      if (directCategory) {
        await this.explore(chatJid, phone, { categories: [directCategory] });
        return;
      }

      await this.fallback(chatJid, phone, conversation);
    } catch (error) {
      logger.error({ phone, error: errorMessage(error) }, 'inbound conversation failed');
    }
  }

  async handleInterests(chatJid, phone, text) {
    const normalized = normalize(text);
    if (normalized === '/interests' || normalized === 'interests') {
      const conversation = await this.getConversation(phone);
      if (conversation.state !== 'interests') {
        await this.reply(chatJid, INTERESTS_MESSAGE);
        await this.updateConversation(phone, { state: 'interests' });
        return;
      }
    }

    const interests = parseInterests(text);
    if (interests.length === 0) {
      if (text.trim().length >= 3) {
        await this.handleSearch(chatJid, phone, text, false);
        return;
      }
      await this.reply(chatJid, INTERESTS_MESSAGE);
      return;
    }

    await this.updateConversation(phone, { interests, state: 'idle' });
    await this.reply(
      chatJid,
      `Saved! ✨ I'll look out for ${interestsLabel(interests)}.\n\n` +
        'Reply TRENDING to see fresh advertisements in your interests, or /menu for more options.',
    );
  }

  async handleSearch(chatJid, phone, text, alreadyPrompted) {
    const normalized = normalize(text);
    const query = ['/search', 'find something', 'search'].includes(normalized) ? '' : text.trim();
    if (!query || query.length < 2) {
      await this.reply(chatJid, SEARCH_PROMPT);
      await this.updateConversation(phone, { state: 'search' });
      return;
    }
    if (!alreadyPrompted) {
      // A category mentioned inside the interests flow is stored as an
      // interest as well, so the next discovery is more relevant.
      const category = findCategory(query);
      if (category) {
        const conversation = await this.getConversation(phone);
        await this.updateConversation(phone, {
          interests: [...new Set([...(conversation.interests || []), category])],
          state: 'idle',
        });
      }
    }
    await this.explore(chatJid, phone, { query: query.slice(0, 80) });
  }

  async explore(chatJid, phone, input) {
    await this.updateConversation(phone, { state: 'discovering' });
    try {
      const result = await this.client.discover(phone, { ...input, limit: 2 });
      if (result?.eligible === false) {
        await this.reply(
          chatJid,
          'Your Quick Ads request is still waiting for approval. ⏳ Once it is approved, you will be able to explore advertisements here.',
        );
        return;
      }

      const ads = Array.isArray(result?.ads) ? result.ads.slice(0, 2) : [];
      if (ads.length === 0) {
        await this.reply(chatJid, `${NO_RESULTS_MESSAGE}\n\n${ADVERTISE_MESSAGE}`);
        return;
      }

      for (const ad of ads) {
        await sleep(1200);
        try {
          await this.sender.sendToRecipient(
            { whatsappId: chatJid, phone },
            ad,
            { includeContactCard: true },
          );
          await this.client.recordDiscovery(phone, ad.id).catch((error) => {
            logger.warn(
              { phone, advertisementId: ad.id, error: errorMessage(error) },
              'could not record discovery send',
            );
          });
        } catch (error) {
          logger.warn(
            { phone, advertisementId: ad.id, error: errorMessage(error) },
            'could not send a discovery advertisement',
          );
        }
      }

      await this.reply(chatJid, `${CLOSING_MESSAGE}\n\n${ADVERTISE_MESSAGE}`);
    } catch (error) {
      logger.error({ phone, error: errorMessage(error) }, 'discovery failed');
      await this.reply(
        chatJid,
        "Sorry, I couldn't load advertisements right now. Please try again in a moment. 🙏",
      );
    } finally {
      await this.updateConversation(phone, { state: 'idle' }).catch(() => undefined);
    }
  }

  async fallback(chatJid, phone, conversation) {
    const last = Date.parse(conversation?.lastFallbackAt || '');
    if (Number.isFinite(last) && Date.now() - last < FALLBACK_COOLDOWN_MS) {
      // The contact is in an active conversation and just sent something we
      // did not understand. Do not repeat the same long fallback every time.
      return;
    }
    await this.reply(chatJid, FALLBACK_MESSAGE);
    await this.updateConversation(phone, { markFallback: true });
  }

  async getConversation(phone) {
    try {
      const result = await this.client.conversation(phone);
      return result?.conversation || { state: 'idle', interests: [], lastFallbackAt: null };
    } catch (error) {
      logger.warn({ phone, error: errorMessage(error) }, 'could not read conversation state');
      return { state: 'idle', interests: [], lastFallbackAt: null };
    }
  }

  async updateConversation(phone, input) {
    try {
      return await this.client.updateConversation(phone, input);
    } catch (error) {
      logger.warn({ phone, error: errorMessage(error) }, 'could not persist conversation state');
      return null;
    }
  }

  async reply(jid, text) {
    try {
      await this.connection.sendMessage(jid, { text });
      return true;
    } catch (error) {
      logger.warn({ jid, error: errorMessage(error) }, 'could not send inbound reply');
      return false;
    }
  }
}
