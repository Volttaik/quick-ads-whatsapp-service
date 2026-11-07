import assert from 'node:assert/strict';
import {
  categoryByIndex,
  classifyIntent,
  detectCategories,
  extractDiscoveryQuery,
} from '../src/assistant/intents.js';

const cases = [
  ['Hi', 'greeting'],
  ['Hello there', 'greeting'],
  ['Good morning', 'greeting'],
  ['Who are you?', 'about'],
  ['What is Quick Ads?', 'about'],
  ['What can you do?', 'about'],
  ['How much does advertising cost?', 'pricing'],
  ['I want to advertise my business', 'advertise'],
  ['Show me more', 'more'],
  ['Contact advertiser', 'contact'],
  ['STOP', 'stop'],
  ['START', 'start'],
  ['Menu', 'menu'],
  ['trending ads', 'trending'],
  ['My interests', 'preferences'],
  ['Bye', 'end'],
];

for (const [message, expected] of cases) {
  assert.equal(classifyIntent(message).intent, expected, `"${message}" should be ${expected}`);
}

const searches = [
  ["I'm looking for a phone", 'Phones & Electronics'],
  ['I need a house', 'Property & Accommodation'],
  ['Show me cars', 'Cars & Vehicles'],
  ['Do you have jewelry?', 'Fashion & Clothing'],
  ["I'm looking for clothes", 'Fashion & Clothing'],
  ['Any laptops available?', 'Phones & Electronics'],
  ['Show me businesses offering delivery', 'General Products & Services'],
];

for (const [message, category] of searches) {
  const result = classifyIntent(message);
  assert.equal(result.intent, 'search', `"${message}" should be a search`);
  assert.ok(result.categories.includes(category), `"${message}" should map to ${category}`);
}

assert.equal(extractDiscoveryQuery("I'm looking for a phone"), 'phone');
assert.equal(categoryByIndex('3'), 'Fashion & Clothing');
assert.deepEqual(detectCategories('cars and phones'), ['Phones & Electronics', 'Cars & Vehicles']);
assert.equal(classifyIntent('the weather is nice').intent, 'unknown');

console.log(`intent checks: ${cases.length + searches.length + 4} passed`);
