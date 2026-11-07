import { config } from '../config.js';
import { logger } from '../logger.js';
import { errorMessage } from '../utils/errors.js';
import {
  ASSISTANT_CATEGORIES,
  categoryByIndex,
  classifyIntent,
  detectCategories,
  extractDiscoveryQuery,
  findCategory,
} from '../assistant/intents.js';

const EMOJIS = {
  'Phones & Electronics': '📱',
  'Cars & Vehicles': '🚗',
  'Fashion & Clothing': '👗',
  'Music & Entertainment': '🎵',
  'Property & Accommodation': '🏠',
  'Jobs & Opportunities': '💼',
  'Food & Restaurants': '🍽️',
  Education: '🎓',
  'General Products & Services': '🛍️',
};

export const CATEGORY_OPTIONS = ASSISTANT_CATEGORIES.map((name) => ({ name, emoji: EMOJIS[name] }));

const WEBSITE = config.websiteUrl;
const FALLBACK_COOLDOWN_MS = 15 * 60 * 1000;
const GREETING_WINDOW_MS = 6 * 60 * 60 * 1000;
const ADVERTISE_INVITE_MS = 24 * 60 * 60 * 1000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const WELCOME_MESSAGE =
  "Hey there! Welcome to Quick Ads! 👋\n\n" +
  "I'm your advertising and discovery assistant.\n\n" +
  'I can help you:\n' +
  '• Discover interesting advertisements.\n' +
  '• Find products and services.\n' +
  '• Explore trending offers.\n' +
  '• Search for something specific.\n' +
  '• Advertise your own business.\n\n' +
  'Are you looking for something interesting today?\n\n' +
  '1️⃣ Find Something\n' +
  '2️⃣ Trending Ads\n' +
  '3️⃣ Browse Categories\n' +
  '4️⃣ Advertise With Us\n' +
  '5️⃣ ℹ️ About Quick Ads';

export const MENU_MESSAGE =
  'What would you like to do? 😊\n\n' +
  '1️⃣ Find Something\n' +
  '2️⃣ Trending Ads\n' +
  '3️⃣ Browse Categories\n' +
  '4️⃣ Advertise With Us\n' +
  '5️⃣ ℹ️ About Quick Ads\n\n' +
  'Reply with a number, or simply tell me what you are looking for.';

const RETURNING_GREETING =
  'Welcome back! 👋 Ready to discover something interesting?\n\n' + MENU_MESSAGE;

const ABOUT_MESSAGE =
  "I'm Quick Ads! Quick Ads is an advertising and discovery platform that helps people discover products, services, businesses and interesting offers.\n\n" +
  "You can explore advertisements, find things you're interested in, and even advertise your own business. Think of me as your personal guide to discovering what's available on Quick Ads!\n\n" +
  `Explore or create your own advertisement here:\n${WEBSITE}`;

const ABOUT_SHORT =
  `Quick Ads is the advertising and discovery platform you're already chatting with. You can search for products and services, explore categories, or advertise your own business here:\n${WEBSITE}`;

const HELP_MESSAGE =
  "I'm Quick Ads, your advertising and discovery assistant. Here's what I can help with:\n\n" +
  '• Discover products and services.\n' +
  '• Search for advertisements.\n' +
  '• Explore trending offers.\n' +
  '• Find advertisements by category.\n' +
  '• Advertise your own business.\n' +
  '• Learn about Quick Ads.\n\n' +
  'Just tell me what you are looking for, or choose an option from the menu.\n\n' +
  MENU_MESSAGE;

const SEARCH_PROMPT =
  'Sure! What are you looking for? 🔎\n\n' +
  'Tell me a product, service or category — for example “phones”, “houses for rent”, “cars” or “food”.';

const CATEGORY_PROMPT =
  'Which category would you like to explore? ✨\n\n' +
  CATEGORY_OPTIONS.map((item, index) => `${index + 1}. ${item.emoji} ${item.name}`).join('\n') +
  '\n\nReply with a number or the category name. Reply 0 for the main menu.';

const INTERESTS_PROMPT =
  'Which categories interest you? ✨\n\n' +
  CATEGORY_OPTIONS.map((item, index) => `${index + 1}. ${item.emoji} ${item.name}`).join('\n') +
  '\n\nYou can choose one or more (for example 1, 3, 7).';

const NO_RESULTS_MESSAGE =
  "Ah, we don't have any advertisements matching that request right now. But don't worry! We're continuously adding new products and services.\n\n" +
  'Stay tuned, and check back soon!\n\n' +
  'Would you like to explore another category?';

const DISCOVERY_OPTIONS =
  'What would you like to do next?\n\n' +
  '1. See another advertisement.\n' +
  '2. Explore another category.\n' +
  '3. Search for something else.\n' +
  '4. Advertise my business.\n' +
  '5. Main menu.';

const ADVERTISE_MESSAGE =
  "Have something you'd like people to discover? ✨\n\n" +
  'You can advertise your own product, service or business on Quick Ads. Choose a package, create your advertisement and pay securely — Quick Ads handles the distribution.\n\n' +
  `Create your advertisement here:\n${WEBSITE}`;

const PRICING_MESSAGE =
  'Our current advertising packages:\n\n' +
  '• Small — ₦2,000 · 100 recipients · 7 days\n' +
  '• Medium — ₦5,000 · 500 recipients · 14 days\n' +
  '• Mega — ₦10,000 · 1,000 recipients · 30 days\n\n' +
  'Distribution runs gradually over the package period and respects recipient frequency limits. Prices and availability are shown on the website:\n' +
  WEBSITE;

const ADVERTISE_INVITE =
  "By the way, do you have a product, service or business you'd like people to discover? You can advertise it on Quick Ads!\n\n" +
  `Create your advertisement here:\n${WEBSITE}`;

const CONTACT_FALLBACK =
  "I don't have an advertisement to share contact details for yet. Tell me what you're looking for and I'll find something relevant. 🔎";

const CLOSING_MESSAGE = "That's what I found for you! 😊";

const FALLBACK_MESSAGE =
  "Sorry! 🙏 I didn't quite understand that message.\n\n" +
  "I'm Quick Ads, your advertising and discovery assistant. Here's what I can help you with:\n\n" +
  '1. Discover products and services.\n' +
  '2. Search for advertisements.\n' +
  '3. Explore trending offers.\n' +
  '4. Find advertisements by category.\n' +
  '5. Advertise your own business.\n' +
  '6. Learn about Quick Ads.\n\n' +
  "You can also simply tell me what you're looking for!\n\n" +
  `For more information, visit:\n${WEBSITE}\n\n` +
  'Reply /menu to see the options.';

const STOP_MESSAGE =
  'You have been unsubscribed from Quick Ads promotional messages. 🙏\n\n' +
  'Reply START if you would like to receive them again.';

function replyJid(jid) {
  return jid?.includes('@') ? jid : `${String(jid || '').replace(/\D/g, '')}@s.whatsapp.net`;
}

function normalize(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function parseInterests(value) {
  const selected = new Set();
  for (const token of String(value || '').split(/[,\n;]+/)) {
    const item = token.trim();
    if (!item) continue;
    if (/^\d+$/.test(item)) {
      const category = categoryByIndex(item);
      if (category) selected.add(category);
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
      const emoji = EMOJIS[name] || '✨';
      return `${emoji} ${name}`;
    })
    .join(', ');
}

function categoryList(selected) {
  return selected.map((name) => `${EMOJIS[name] || '✨'} ${name}`).join(', ');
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
    if (chatJid.endsWith('@g.us')) {
      await this.handleGroupCommand(message, chatJid).catch((error) =>
        logger.warn({ groupJid: chatJid, error: errorMessage(error) }, 'group command failed'),
      );
      return;
    }
    if (chatJid.endsWith('@broadcast')) return;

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

  /**
   * Group admins may explicitly authorize or revoke promotional publishing in
   * their own group. The bot verifies the sender against WhatsApp's group
   * metadata; no group member phone numbers are imported or messaged.
   */
  async handleGroupCommand(message, groupJid) {
    const text = normalize(message.text).replace(/[.!?]+$/g, '');
    const authorize = ['quick ads approve', 'quick ads authorize', 'authorize quick ads', 'quick ads allow'].includes(text);
    const revoke = ['quick ads revoke', 'quick ads disable', 'quick ads remove'].includes(text);
    if (!authorize && !revoke) return;

    const participant = message.participant || message.senderPn || '';
    if (!participant) return;
    const info = await this.connection.groupAuthorizationInfo?.(groupJid, participant);
    if (!info) {
      await this.reply(groupJid, 'I could not verify this group right now. Please try again later.');
      return;
    }
    if (!info.isAdmin) {
      await this.reply(groupJid, 'Only a group admin can authorize Quick Ads advertisements for this group.');
      return;
    }

    await this.audience.syncGroups({
      groups: [
        {
          ...info.group,
          authorized: authorize,
          allowsPromotions: authorize ? info.group.allowsPromotions : false,
        },
      ],
    });
    await this.reply(
      groupJid,
      authorize
        ? info.group.allowsPromotions
          ? '✅ Quick Ads advertisement publishing is now authorized for this group. The service owner can still review or revoke it.'
          : 'Authorization recorded, but WhatsApp group permissions currently prevent the Quick Ads account from posting here. An admin may need to allow the bot to send messages.'
        : 'Quick Ads advertisement publishing has been disabled for this group.',
    );
  }

  async process({ message, chatJid, identityJid, phone }) {
    const text = String(message.text || '').trim();
    const normalized = normalize(text);

    try {
      if (normalized === 'stop' || normalized === '/stop' || normalized === 'stop ads' ||
          normalized === 'unsubscribe' || normalized === 'opt out' || normalized === 'opt-out' ||
          normalized === 'optout' || normalized === 'remove me' || normalized === 'cancel') {
        await this.audience.optOut(phone);
        await this.updateConversation(phone, { state: 'idle', lastIntent: 'unsubscribed' });
        await this.reply(chatJid, STOP_MESSAGE);
        logger.info({ phone }, 'recipient unsubscribed');
        return;
      }

      // STOP is persistent: another ordinary message must not silently opt the
      // contact back in. Only START resumes promotional messages.
      if (!['start', '/start', 'resume ads'].includes(normalized) && this.audience?.isUnsubscribed?.(phone)) {
        const serviceIntent = classifyIntent(text).intent;
        if (serviceIntent === 'about') {
          await this.reply(
            chatJid,
            `${ABOUT_SHORT}\n\nYou are currently unsubscribed from promotional messages. Reply START whenever you would like to receive them again.`,
          );
        } else if (serviceIntent === 'capabilities') {
          await this.reply(
            chatJid,
            'I can help you discover products and services, but promotional messages are currently paused. Reply START to resume them, or /stop to keep them off. 🙏',
          );
        } else if (serviceIntent === 'preferences') {
          await this.reply(
            chatJid,
            'Your saved preferences are still stored, but promotional messages are paused. Reply START to resume them. You can also reply /stop at any time to keep them off. 🙏',
          );
        } else {
          await this.reply(
            chatJid,
            'You are currently unsubscribed from Quick Ads promotional messages. Reply START whenever you would like to receive them again. 🙏',
          );
        }
        return;
      }

      const result = await this.audience.registerOptIn({
        phone,
        whatsappId: identityJid,
        displayName: message.pushName || '',
        source: message.source || 'inbound_message',
      });

      let welcomeSent = false;
      if (result?.welcomeNeeded) {
        const note =
          result.approvalStatus === 'pending'
            ? '\n\n⏳ Your request is waiting for approval. You can still explore, and we will keep your preferences saved.'
            : '';
        welcomeSent = await this.reply(chatJid, `${WELCOME_MESSAGE}${note}`);
        if (welcomeSent) {
          await this.audience.markWelcome(phone).catch(() => undefined);
          await this.updateConversation(phone, {
            state: 'menu',
            lastIntent: 'menu',
            markMenu: true,
            markGreeting: true,
          });
        }
      }

      const conversation = await this.getConversation(phone);
      const intent = classifyIntent(text);

      // Numbers are stateful: "1" means "more" after a discovery sequence and
      // "Find Something" in the main menu.
      if (/^\d+$/.test(normalized)) {
        if (welcomeSent && ['1', '2', '3', '4', '5'].includes(normalized)) {
          // The welcome message already showed the menu, but still honour the
          // selection instead of making the person repeat it.
        }
        await this.handleNumeric(chatJid, phone, normalized, conversation);
        return;
      }

      if (intent.intent === 'start') {
        await this.sendMenu(chatJid, phone);
        return;
      }

      if (normalized === '/interests' || normalized === 'interests') {
        await this.browseCategories(chatJid, phone, 'edit_interests');
        return;
      }

      if (normalized.includes('browse') && normalized.includes('categor')) {
        await this.browseCategories(chatJid, phone, 'browse_categories');
        return;
      }

      if (['find something', 'search', '/search', 'look for something'].includes(normalized)) {
        await this.askForSearch(chatJid, phone);
        return;
      }

      if (intent.intent === 'greeting') {
        if (welcomeSent) return;
        await this.sendGreeting(chatJid, phone, conversation);
        return;
      }

      if (intent.intent === 'about') {
        await this.sendAbout(chatJid, phone, conversation);
        return;
      }

      if (intent.intent === 'capabilities') {
        await this.reply(chatJid, HELP_MESSAGE);
        await this.updateConversation(phone, { state: 'menu', lastIntent: 'menu', markMenu: true });
        return;
      }

      if (intent.intent === 'pricing') {
        await this.reply(chatJid, `${PRICING_MESSAGE}\n\n${MENU_MESSAGE}`);
        await this.updateConversation(phone, { state: 'menu', lastIntent: 'menu', markMenu: true });
        return;
      }

      if (intent.intent === 'advertise') {
        await this.sendAdvertise(chatJid, phone);
        return;
      }

      if (intent.intent === 'preferences') {
        await this.sendPreferences(chatJid, phone, conversation);
        return;
      }

      if (intent.intent === 'more') {
        await this.exploreMore(chatJid, phone, conversation);
        return;
      }

      if (intent.intent === 'contact') {
        await this.sendContact(chatJid, phone, conversation);
        return;
      }

      if (intent.intent === 'end') {
        await this.reply(chatJid, `Thanks for chatting with Quick Ads! 👋\n\nWhenever you're ready, reply HI to discover something new.`);
        await this.updateConversation(phone, { state: 'idle', lastIntent: 'ended' });
        return;
      }

      if (intent.intent === 'trending') {
        await this.explore(chatJid, phone, {});
        return;
      }

      if (intent.intent === 'menu') {
        await this.sendMenu(chatJid, phone);
        return;
      }

      if (intent.intent === 'search') {
        await this.handleSearch(chatJid, phone, intent, conversation);
        return;
      }

      const directCategory = findCategory(text);
      if (directCategory) {
        await this.explore(chatJid, phone, { categories: [directCategory] });
        return;
      }

      await this.fallback(chatJid, phone, conversation);
    } catch (error) {
      logger.error({ phone, error: errorMessage(error) }, 'inbound conversation failed');
    }
  }

  async handleNumeric(chatJid, phone, value, conversation) {
    const number = Number(value);
    if (number === 0) return this.sendMenu(chatJid, phone);

    if (conversation.state === 'discovering' && conversation.lastIntent === 'post_no_results') {
      if (number === 1) return this.browseCategories(chatJid, phone, 'browse_categories');
      if (number === 2) return this.askForSearch(chatJid, phone);
      if (number === 3) return this.sendMenu(chatJid, phone);
      return this.reply(chatJid, '1. Explore another category\n2. Search for something else\n3. Main menu');
    }

    if (conversation.state === 'discovering' && conversation.lastIntent === 'post_discovery') {
      if (number === 1) return this.exploreMore(chatJid, phone, conversation);
      if (number === 2) return this.browseCategories(chatJid, phone, 'browse_categories');
      if (number === 3) return this.askForSearch(chatJid, phone);
      if (number === 4) return this.sendAdvertise(chatJid, phone);
      if (number === 5) return this.sendMenu(chatJid, phone);
      return this.reply(chatJid, DISCOVERY_OPTIONS);
    }

    if (conversation.state === 'interests') {
      if (conversation.lastIntent === 'browse_categories') {
        const category = categoryByIndex(value);
        if (!category) {
          await this.reply(chatJid, CATEGORY_PROMPT);
          return;
        }
        return this.explore(chatJid, phone, { categories: [category] });
      }
      const interests = parseInterests(value);
      if (!interests.length) {
        await this.reply(chatJid, INTERESTS_PROMPT);
        return;
      }
      const merged = [...new Set([...(conversation.interests || []), ...interests])];
      await this.updateConversation(phone, {
        interests: merged,
        state: 'menu',
        lastIntent: 'menu',
        markMenu: true,
      });
      await this.reply(
        chatJid,
        `Saved! ✨ I'll look out for ${interestsLabel(merged)}.\n\n` +
          'Reply 2 for trending advertisements, or tell me what you are looking for.',
      );
      return;
    }

    if (conversation.state === 'search') {
      await this.reply(chatJid, `${SEARCH_PROMPT}\n\n${MENU_MESSAGE}`);
      return;
    }

    if (number === 1) return this.askForSearch(chatJid, phone);
    if (number === 2) return this.explore(chatJid, phone, {});
    if (number === 3) return this.browseCategories(chatJid, phone, 'browse_categories');
    if (number === 4) return this.sendAdvertise(chatJid, phone);
    if (number === 5) return this.sendAbout(chatJid, phone, conversation);
    await this.reply(chatJid, `${FALLBACK_MESSAGE}`);
  }

  async sendGreeting(chatJid, phone, conversation) {
    const last = Date.parse(conversation?.lastGreetingAt || '');
    const returning = Number.isFinite(last) && Date.now() - last < GREETING_WINDOW_MS;
    await this.reply(chatJid, returning ? RETURNING_GREETING : WELCOME_MESSAGE);
    await this.updateConversation(phone, {
      state: 'menu',
      lastIntent: 'menu',
      markGreeting: true,
      markMenu: true,
    });
  }

  async sendMenu(chatJid, phone) {
    await this.reply(chatJid, MENU_MESSAGE);
    await this.updateConversation(phone, {
      state: 'menu',
      lastIntent: 'menu',
      markMenu: true,
    });
  }

  async sendAbout(chatJid, phone, conversation) {
    const already = Boolean(conversation?.aboutSentAt);
    await this.reply(chatJid, already ? `${ABOUT_SHORT}\n\n${MENU_MESSAGE}` : `${ABOUT_MESSAGE}\n\n${MENU_MESSAGE}`);
    await this.updateConversation(phone, {
      state: 'menu',
      lastIntent: 'about',
      markAbout: true,
      markMenu: true,
    });
  }

  async sendAdvertise(chatJid, phone) {
    await this.reply(chatJid, ADVERTISE_MESSAGE);
    await this.updateConversation(phone, {
      state: 'menu',
      lastIntent: 'advertise',
      markAdvertise: true,
    });
  }

  async sendPreferences(chatJid, phone, conversation) {
    const interests = conversation.interests || [];
    const saved = interests.length
      ? `Your saved interests: ${interestsLabel(interests)}.`
      : "You haven't saved any interests yet.";
    await this.reply(
      chatJid,
      `${saved}\n\nReply INTERESTS to change them, or /stop to withdraw advertising consent and stop promotional messages.`,
    );
    await this.updateConversation(phone, { state: 'menu', lastIntent: 'preferences' });
  }

  async askForSearch(chatJid, phone) {
    await this.reply(chatJid, SEARCH_PROMPT);
    await this.updateConversation(phone, { state: 'search', lastIntent: 'search' });
  }

  async browseCategories(chatJid, phone, mode = 'browse_categories') {
    await this.reply(chatJid, mode === 'edit_interests' ? INTERESTS_PROMPT : CATEGORY_PROMPT);
    await this.updateConversation(phone, {
      state: 'interests',
      lastIntent: mode,
    });
  }

  async handleSearch(chatJid, phone, intent, conversation) {
    const query = String(intent.query || '').slice(0, 80);
    const categories = Array.isArray(intent.categories) ? intent.categories.slice(0, 3) : [];
    if (!query && categories.length === 0) {
      await this.askForSearch(chatJid, phone);
      return;
    }
    if (categories.length) {
      await this.updateConversation(phone, {
        interests: [...new Set([...(conversation.interests || []), ...categories])],
      });
    }
    await this.explore(chatJid, phone, { query, categories });
  }

  async exploreMore(chatJid, phone, conversation) {
    await this.explore(chatJid, phone, {
      categories: conversation.lastCategories || [],
      query: conversation.lastSearch || '',
      more: true,
    });
  }

  async explore(chatJid, phone, input) {
    const categories = (input.categories || []).filter((value) => ASSISTANT_CATEGORIES.includes(value)).slice(0, 3);
    const query = String(input.query || '').slice(0, 80);
    await this.updateConversation(phone, {
      state: 'discovering',
      lastIntent: 'discovery',
      lastSearch: query,
      lastCategories: categories,
    });

    try {
      const result = await this.client.discover(phone, { categories, query, limit: 2 });
      if (result?.eligible === false) {
        await this.reply(
          chatJid,
          'Your Quick Ads request is still waiting for approval. ⏳ Once it is approved, you will be able to explore advertisements here.',
        );
        await this.updateConversation(phone, { state: 'menu', lastIntent: 'approval' });
        return;
      }

      const ads = Array.isArray(result?.ads) ? result.ads.slice(0, 2) : [];
      if (ads.length === 0) {
        await this.reply(
          chatJid,
          `${NO_RESULTS_MESSAGE}\n\n1. Explore another category\n2. Search for something else\n3. Main menu`,
        );
        await this.updateConversation(phone, {
          state: 'discovering',
          lastIntent: 'post_no_results',
          lastSearch: query,
          lastCategories: categories,
        });
        await this.maybeAdvertiseInvite(chatJid, phone);
        return;
      }

      const current = await this.getConversation(phone);
      const presented = [...(current.presentedAds || [])];
      let sentCount = 0;

      for (const ad of ads) {
        await sleep(1200);
        try {
          await this.sender.sendToRecipient(
            { whatsappId: chatJid, phone, recipientId: current.recipientId || undefined },
            { ...ad, discovery: true },
            { includeContactCard: true },
          );
          sentCount += 1;
          presented.push({
            id: String(ad.id),
            title: String(ad.title || ''),
            category: String(ad.category || ''),
            contactPhone: String(ad.contactPhone || ad.whatsappNumber || ''),
            websiteUrl: String(ad.websiteUrl || ''),
            presentedAt: new Date().toISOString(),
          });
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

      if (sentCount === 0) {
        await this.reply(
          chatJid,
          `I couldn't send those advertisements just now. Please try again in a moment. 🙏\n\n${MENU_MESSAGE}`,
        );
        await this.updateConversation(phone, { state: 'menu', lastIntent: 'menu', markMenu: true });
        return;
      }

      const seen = new Set();
      const deduped = presented
        .filter((ad) => {
          if (!ad.id || seen.has(ad.id)) return false;
          seen.add(ad.id);
          return true;
        })
        .slice(-20);

      await this.updateConversation(phone, {
        state: 'discovering',
        lastIntent: 'post_discovery',
        lastSearch: query,
        lastCategories: categories,
        presentedAds: deduped,
      });
      await this.reply(chatJid, `${CLOSING_MESSAGE}\n\n${DISCOVERY_OPTIONS}`);
      await this.maybeAdvertiseInvite(chatJid, phone);
    } catch (error) {
      logger.error({ phone, error: errorMessage(error) }, 'discovery failed');
      await this.reply(
        chatJid,
        `Sorry, I couldn't load advertisements right now. Please try again in a moment. 🙏\n\n${MENU_MESSAGE}`,
      );
      await this.updateConversation(phone, { state: 'menu', lastIntent: 'menu', markMenu: true });
    }
  }

  async sendContact(chatJid, phone, conversation) {
    const last = (conversation.presentedAds || []).at(-1);
    if (!last) {
      await this.reply(chatJid, `${CONTACT_FALLBACK}\n\n${MENU_MESSAGE}`);
      return;
    }
    const number = String(last.contactPhone || '').replace(/\D/g, '');
    const lines = [`*${last.title || 'Advertisement'}*`];
    if (number) lines.push(`📞 Contact: +${number}\nhttps://wa.me/${number}`);
    if (last.websiteUrl) lines.push(`🔗 ${last.websiteUrl}`);
    if (!number && !last.websiteUrl) {
      lines.push('The advertiser did not include contact details in this advertisement.');
    }
    lines.push(`\n${DISCOVERY_OPTIONS}`);
    await this.reply(chatJid, lines.join('\n\n'));
  }

  async maybeAdvertiseInvite(chatJid, phone) {
    const conversation = await this.getConversation(phone);
    const last = Date.parse(conversation.advertiseSentAt || '');
    if (Number.isFinite(last) && Date.now() - last < ADVERTISE_INVITE_MS) return;
    if (conversation.lastIntent === 'advertise') return;
    await this.reply(chatJid, ADVERTISE_INVITE);
    await this.updateConversation(phone, { markAdvertise: true });
  }

  async fallback(chatJid, phone, conversation) {
    const last = Date.parse(conversation?.lastFallbackAt || '');
    if (Number.isFinite(last) && Date.now() - last < FALLBACK_COOLDOWN_MS) {
      // Preserve an active discovery session; a misunderstood message should
      // not destroy the current category or presented advertisements.
      return;
    }
    await this.reply(chatJid, FALLBACK_MESSAGE);
    await this.updateConversation(phone, { markFallback: true });
  }

  async getConversation(phone) {
    try {
      const result = await this.client.conversation(phone);
      return (
        result?.conversation || {
          state: 'idle',
          interests: [],
          lastIntent: '',
          lastSearch: '',
          lastCategories: [],
          presentedAds: [],
          recipientId: null,
          aboutSentAt: null,
          advertiseSentAt: null,
          lastGreetingAt: null,
          lastFallbackAt: null,
        }
      );
    } catch (error) {
      logger.warn({ phone, error: errorMessage(error) }, 'could not read conversation state');
      return {
        state: 'idle',
        interests: [],
        lastIntent: '',
        lastSearch: '',
        lastCategories: [],
        presentedAds: [],
        recipientId: null,
        aboutSentAt: null,
        advertiseSentAt: null,
        lastGreetingAt: null,
        lastFallbackAt: null,
      };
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
