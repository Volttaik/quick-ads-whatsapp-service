import path from 'node:path';

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function positiveInt(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function list(name) {
  return String(process.env[name] || '')
    .split(/[\s,]+/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function bool(name, fallback) {
  const value = process.env[name];
  if (value === undefined) return fallback;
  return !['0', 'false', 'no', 'off'].includes(String(value).trim().toLowerCase());
}

const secret = required('WHATSAPP_SERVICE_SECRET');
if (secret.length < 24) throw new Error('WHATSAPP_SERVICE_SECRET must be at least 24 characters.');

const mainAppUrl = required('QUICK_ADS_API_URL').replace(/\/$/, '');
try {
  const parsed = new URL(mainAppUrl);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('invalid protocol');
} catch {
  throw new Error('QUICK_ADS_API_URL must be a valid absolute URL, including https://.');
}

const dataDir = path.resolve(process.env.WHATSAPP_DATA_DIR || './data');
const ownerPassword = process.env.OWNER_PASSWORD?.trim() || '';
if (ownerPassword && ownerPassword.length < 12) {
  throw new Error('OWNER_PASSWORD must be at least 12 characters when set.');
}

const recipients = list('DISTRIBUTION_RECIPIENTS');
const groups = list('DISTRIBUTION_GROUPS');

export const config = {
  port: positiveInt('PORT', 3001),
  mainAppUrl,
  secret,
  dataDir,
  authDir: path.resolve(process.env.WHATSAPP_AUTH_DIR || path.join(dataDir, 'auth')),
  logLevel: process.env.LOG_LEVEL || 'info',
  // Cold WhatsApp outreach is the highest ban risk. A slow base gap plus
  // random jitter is deliberate; faster values are not safe defaults.
  messageDelayMs: positiveInt('MESSAGE_DELAY_MS', 8000),
  messageJitterMs: positiveInt('MESSAGE_JITTER_MS', 3000),
  // First contact: introduction, then the advertisement 3-5 seconds later.
  introDelayMs: Math.min(5000, Math.max(3000, positiveInt('FIRST_CONTACT_DELAY_MS', 4000))),
  // Larger campaigns are spread over batches; a deferred batch resumes after
  // this pause rather than blasting the whole audience in one run.
  batchIntervalMs: Math.max(15_000, positiveInt('BATCH_INTERVAL_MS', 60_000)),
  // A campaign's daily allowance is divided across the day. Two hours between
  // slots means ten messages arrive spread out, never as a single burst.
  dailyBatchIntervalMinutes: Math.min(
    1_440,
    Math.max(15, positiveInt('DAILY_BATCH_INTERVAL_MINUTES', 120)),
  ),
  // Public website used in friendly invitations and fallback messages.
  websiteUrl: (process.env.QUICK_ADS_WEBSITE_URL?.trim() || mainAppUrl).replace(/\/$/, ''),
  maxRetries: Math.min(positiveInt('SUBMISSION_MAX_RETRIES', 3), 6),
  pollIntervalMs: positiveInt('POLL_INTERVAL_MS', 15_000),
  heartbeatMs: positiveInt('LEASE_HEARTBEAT_MS', 120_000),
  mediaWaitMs: positiveInt('CONNECTION_WAIT_MS', 300_000),
  audienceCacheMs: positiveInt('AUDIENCE_CACHE_MS', 30_000),
  // Recipient names/pictures are cached for a week by default. This avoids
  // repeated WhatsApp profile requests while still picking up changes.
  profileCacheMs: positiveInt('PROFILE_CACHE_MS', 7 * 24 * 60 * 60 * 1000),
  groupSyncIntervalMs: positiveInt('GROUP_SYNC_INTERVAL_MS', 600_000),
  ownerPassword,
  ownerSessionSecret: process.env.OWNER_SESSION_SECRET?.trim() || secret,
  publicUrl: process.env.PUBLIC_URL?.trim() || '',
  serviceName: 'quick-ads-whatsapp-service',
  distribution: {
    recipients,
    groups,
    publishStatus: bool('PUBLISH_STATUS', true),
    includeContactCard: bool('INCLUDE_CONTACT_CARD', true),
  },
};
