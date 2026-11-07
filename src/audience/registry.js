import { config } from '../config.js';
import { logger } from '../logger.js';
import { errorMessage } from '../utils/errors.js';

/**
 * The website's Turso database is the single source of truth for consent.
 * This registry only caches the current snapshot so a queue poll does not
 * make an extra HTTP round trip per advertisement.
 */
export class AudienceRegistry {
  constructor(client) {
    this.client = client;
    this.snapshot = { recipients: [], groups: [], unsubscribed: new Set(), at: 0 };
    this.loading = null;
    this.lastError = '';
  }

  async refresh(force = false) {
    if (!force && Date.now() - this.snapshot.at < config.audienceCacheMs) return this.snapshot;
    if (this.loading) return this.loading;

    this.loading = (async () => {
      try {
        const [audience, groups, optOuts] = await Promise.all([
          this.client.listAudience('subscribed'),
          this.client.listGroups(true),
          // Needed so an operator allowlist entry can never override a STOP.
          this.client.listAudience('unsubscribed'),
        ]);
        this.snapshot = {
          recipients: (audience.recipients || []).filter(
            (recipient) => recipient.consentStatus === 'subscribed' && recipient.phone,
          ),
          groups: groups.groups || [],
          unsubscribed: new Set(
            (optOuts.recipients || []).map((recipient) => String(recipient.phone || '').replace(/\D/g, '')),
          ),
          at: Date.now(),
        };
        this.lastError = '';
      } catch (error) {
        // Keep the previous snapshot: a brief website/API outage must not turn
        // an already authorized audience into "nobody" and fail submissions.
        this.snapshot = { ...this.snapshot, at: Date.now() };
        this.lastError = errorMessage(error);
        logger.warn({ error: this.lastError }, 'could not refresh the WhatsApp audience');
      } finally {
        this.loading = null;
      }
      return this.snapshot;
    })();

    return this.loading;
  }

  recipients() {
    return this.snapshot.recipients;
  }

  groups() {
    return this.snapshot.groups;
  }

  isUnsubscribed(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    return Boolean(digits) && this.snapshot.unsubscribed.has(digits);
  }

  invalidate() {
    this.snapshot = { ...this.snapshot, at: 0 };
  }

  async registerOptIn(input) {
    const result = await this.client.registerOptIn(input);
    this.invalidate();
    return result;
  }

  async optOut(phone) {
    const result = await this.client.optOut(phone);
    this.invalidate();
    return result;
  }

  markWelcome(phone) {
    return this.client.markWelcome(phone);
  }

  async syncGroups(groups) {
    const result = await this.client.syncGroups(groups);
    this.invalidate();
    return result;
  }

  status() {
    return {
      subscribed: this.snapshot.recipients.length,
      unsubscribed: this.snapshot.unsubscribed.size,
      authorizedGroups: this.snapshot.groups.length,
      refreshedAt: this.snapshot.at ? new Date(this.snapshot.at).toISOString() : null,
      lastError: this.lastError,
    };
  }
}
