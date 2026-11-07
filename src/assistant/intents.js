/**
 * Focused language understanding for Quick Ads. This is deliberately not a
 * general-purpose chatbot: it classifies the small set of advertising and
 * discovery intents the service supports, and maps everyday product words to
 * the categories stored on advertisements.
 */

export const ASSISTANT_CATEGORIES = [
  'Phones & Electronics',
  'Cars & Vehicles',
  'Fashion & Clothing',
  'Music & Entertainment',
  'Property & Accommodation',
  'Jobs & Opportunities',
  'Food & Restaurants',
  'Education',
  'General Products & Services',
];

const CATEGORY_KEYWORDS = {
  'Phones & Electronics': [
    'phone', 'phones', 'iphone', 'android', 'smartphone', 'laptop', 'laptops',
    'computer', 'computers', 'tv', 'television', 'electronics', 'gadget',
    'gadgets', 'airpods', 'earbuds', 'charger', 'tablet', 'camera', 'console',
  ],
  'Cars & Vehicles': [
    'car', 'cars', 'vehicle', 'vehicles', 'suv', 'bike', 'bikes', 'motorcycle',
    'toyota', 'honda', 'lexus', 'bus', 'van', 'truck', 'spare parts',
  ],
  'Fashion & Clothing': [
    'cloth', 'clothes', 'clothing', 'fashion', 'shoe', 'shoes', 'sneaker',
    'sneakers', 'bag', 'bags', 'dress', 'dresses', 'shirt', 'shirts', 'wear',
    'outfit', 'jewelry', 'jewellery', 'ring', 'rings', 'necklace', 'watch',
    'watches', 'beauty', 'perfume', 'wig', 'wigs',
  ],
  'Property & Accommodation': [
    'house', 'houses', 'home', 'homes', 'rent', 'rental', 'apartment',
    'apartments', 'land', 'property', 'properties', 'accommodation',
    'shortlet', 'office space', 'room', 'rooms',
  ],
  'Food & Restaurants': [
    'food', 'restaurant', 'restaurants', 'eat', 'meal', 'meals', 'cake',
    'cakes', 'drink', 'drinks', 'catering', 'kitchen', 'snack', 'snacks',
  ],
  'Music & Entertainment': [
    'music', 'entertainment', 'event', 'events', 'concert', 'party', 'movie',
    'movies', 'film', 'dj', 'ticket', 'tickets', 'show',
  ],
  Education: [
    'education', 'school', 'schools', 'course', 'courses', 'tutorial',
    'lesson', 'lessons', 'training', 'learn', 'learning', 'academy',
  ],
  'Jobs & Opportunities': [
    'job', 'jobs', 'work', 'vacancy', 'vacancies', 'employment',
    'opportunity', 'opportunities', 'career', 'hiring', 'internship',
  ],
  'General Products & Services': [
    'business', 'businesses', 'service', 'services', 'delivery', 'product',
    'products', 'offer', 'offers', 'general', 'supplier', 'supplies',
  ],
};

const GREETING_WORDS = new Set([
  'hi', 'hello', 'hey', 'yo', 'hiya', 'howdy', 'good morning',
  'good afternoon', 'good evening', 'good day', 'how far', 'hey there',
  'hello there', 'hi there',
]);

const ADVERTISE_WORDS = [
  'advertise', 'advertising', 'advert', 'promote', 'promotion', 'post my ad',
  'post an ad', 'post my advertisement', 'list my business', 'market my business',
];
const PRICING_WORDS = [
  'how much', 'price', 'prices', 'pricing', 'cost', 'costs', 'package',
  'packages', 'plan', 'plans', 'rate', 'rates',
];
const ABOUT_WORDS = [
  'who are you', 'what is quick ads', 'what is this', 'what do you do',
  'about quick ads', 'about you', 'tell me about quick ads', 'what can you do',
  'what can i do here', 'who am i chatting with',
];
const CAPABILITY_WORDS = [
  'help', 'commands', 'what can you help with', 'how does this work',
  'how does quick ads work',
];
const PREFERENCE_WORDS = [
  'my interests', 'my preferences', 'saved preferences', 'what are my interests',
  'change my interests', 'edit my interests', 'my profile',
];
const MORE_WORDS = [
  'more', 'show me more', 'see more', 'another', 'another one', 'next',
  'view another advertisement', 'view another ad', 'more products',
  'more advertisements', 'more ads',
];
const CONTACT_WORDS = [
  'contact advertiser', 'contact the advertiser', 'contact seller',
  'contact the seller', 'seller phone', 'advertiser phone',
  'advertiser contact', 'phone number of the advertiser', 'how do i contact',
];
const END_WORDS = [
  'bye', 'goodbye', 'end conversation', 'end chat', 'stop chatting',
  'that is all', "that's all", 'no thanks', 'no thank you',
];
const TRENDING_WORDS = [
  'trending', 'trending ads', 'trending advertisements', 'explore',
  'explore trending', 'what is available', 'what do you have', 'browse ads',
];

const SEARCH_PREFIXES = [
  "i'm looking for", 'i am looking for', 'i’m looking for', 'looking for',
  'i need', 'i want', 'i would like', 'i will like', 'do you have',
  'do you sell', 'show me', 'find me', 'find', 'search for', 'search',
  'any', 'please show me', 'can i see', 'i am searching for',
  'i’m searching for', 'searching for',
];

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9'&\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWord(text, word) {
  return new RegExp(`(^|\\s)${escapeRegex(word)}(\\s|$)`, 'i').test(text);
}

export function categoryByIndex(value) {
  const index = Number(String(value || '').replace(/[^\d]/g, ''));
  if (!Number.isInteger(index) || index < 1 || index > ASSISTANT_CATEGORIES.length) return '';
  return ASSISTANT_CATEGORIES[index - 1];
}

export function findCategory(value) {
  const text = normalize(value);
  if (!text) return '';
  const direct = ASSISTANT_CATEGORIES.find((name) => normalize(name) === text);
  if (direct) return direct;
  const partial = ASSISTANT_CATEGORIES.find((name) => {
    const short = normalize(name).replace(/ & .*/, '');
    return text === short || text.includes(normalize(name));
  });
  if (partial) return partial;
  const mapped = detectCategories(text);
  return mapped[0] || '';
}

export function detectCategories(value) {
  const text = normalize(value);
  if (!text) return [];
  const found = [];
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((word) => hasWord(text, word))) found.push(category);
  }
  return found;
}

/** Removes conversational filler so the search API receives useful keywords. */
export function extractDiscoveryQuery(value) {
  let text = normalize(value);
  if (!text) return '';
  for (const prefix of SEARCH_PREFIXES) {
    const normalizedPrefix = normalize(prefix);
    if (text === normalizedPrefix) return '';
    if (text.startsWith(`${normalizedPrefix} `)) {
      text = text.slice(normalizedPrefix.length + 1);
      break;
    }
  }
  text = text
    .replace(/^(please|kindly)\s+/, '')
    .replace(/\s+(available|please|for me|right now|today)$/g, '')
    .replace(/^(a|an|the|any|some)\s+/, '')
    .trim();
  return text.slice(0, 80);
}

function stripped(value) {
  return normalize(value).replace(/[?.!]+$/g, '').trim();
}

/**
 * Classifies a natural WhatsApp message. Numbers are intentionally left to the
 * conversation-state handler because "1" means different things in the main
 * menu and in a discovery session.
 */
export function classifyIntent(value) {
  const text = stripped(value);
  if (!text) return { intent: 'unknown', query: '', categories: [] };

  if (['stop', '/stop', 'stop ads', 'unsubscribe', 'opt out', 'opt-out', 'optout', 'remove me', 'cancel'].includes(text)) {
    return { intent: 'stop', query: '', categories: [] };
  }
  if (['start', '/start', 'resume ads'].includes(text)) {
    return { intent: 'start', query: '', categories: [] };
  }
  if (['/menu', 'menu', 'main menu'].includes(text)) {
    return { intent: 'menu', query: '', categories: [] };
  }
  if (['/trending', '/search', '/interests', '/advertise', '/help'].includes(text)) {
    return {
      intent: text === '/help' ? 'capabilities' : text.slice(1),
      query: '',
      categories: [],
    };
  }

  if (GREETING_WORDS.has(text) || /^(hi|hello|hey)\b/.test(text)) {
    return { intent: 'greeting', query: '', categories: [] };
  }
  if (ABOUT_WORDS.some((phrase) => hasWord(text, phrase) || text.includes(phrase))) {
    return { intent: 'about', query: '', categories: [] };
  }
  if (CONTACT_WORDS.some((phrase) => text.includes(phrase))) {
    return { intent: 'contact', query: '', categories: [] };
  }
  if (PRICING_WORDS.some((phrase) => text.includes(phrase))) {
    return { intent: 'pricing', query: '', categories: [] };
  }
  if (ADVERTISE_WORDS.some((phrase) => text.includes(phrase))) {
    return { intent: 'advertise', query: '', categories: [] };
  }
  if (CAPABILITY_WORDS.some((phrase) => text.includes(phrase))) {
    return { intent: 'capabilities', query: '', categories: [] };
  }
  if (PREFERENCE_WORDS.some((phrase) => text.includes(phrase))) {
    return { intent: 'preferences', query: '', categories: [] };
  }
  if (MORE_WORDS.some((phrase) => text === phrase || text.includes(phrase))) {
    return { intent: 'more', query: '', categories: [] };
  }
  if (END_WORDS.some((phrase) => text === phrase || text.includes(phrase))) {
    return { intent: 'end', query: '', categories: [] };
  }
  if (TRENDING_WORDS.some((phrase) => text === phrase || text.includes(phrase))) {
    return { intent: 'trending', query: '', categories: [] };
  }

  const looksLikeSearch =
    SEARCH_PREFIXES.some((prefix) => text.startsWith(normalize(prefix)) || text.includes(` ${normalize(prefix)} `)) ||
    detectCategories(text).length > 0;
  if (looksLikeSearch) {
    const query = extractDiscoveryQuery(text);
    return {
      intent: 'search',
      query,
      categories: detectCategories(query || text),
    };
  }

  return { intent: 'unknown', query: '', categories: [] };
}
