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
    // Safe defaults until the website returns the persisted settings.
    this.settingsSnapshot = {
      // The website is authoritative. This matches its safe default until the
      // persisted setting is loaded.
      autoApprove: false,
      dailyAdLimit: 1,
      weeklyAdLimit: 3,
      batchSize: 20,
    };
    this.loading = null;
    this.lastError = '';
    // Phones already known to have received the Quick Ads introduction. The
    // website remains authoritative; this is only a per-process fast path.
    this.introduced = new Set();
  }

  async refresh(force = false) {
    if (!force && Date.now() - this.snapshot.at < config.audienceCacheMs) return this.snapshot;
    if (this.loading) return this.loading;

    this.loading = (async () => {
      try {
        const [audience, groups, optOuts, settings] = await Promise.all([
          this.client.listAudience('subscribed'),
          this.client.listGroups(true),
          // Needed so an operator allowlist entry can never override a STOP.
          this.client.listAudience('unsubscribed'),
          this.client.getSettings(),
        ]);
        if (settings?.settings) this.settingsSnapshot = settings.settings;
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

  settings() {
    return this.settingsSnapshot;
  }

  async updateSettings(input) {
    const result = await this.client.updateSettings(input);
    if (result?.settings) this.settingsSnapshot = result.settings;
    return result;
  }

  async approveRecipient(phone, approve) {
    const result = await this.client.approveAudience(phone, approve);
    this.invalidate();
    return result;
  }

  recipient(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return null;
    return (
      this.snapshot.recipients.find(
        (member) => String(member.phone || '').replace(/\D/g, '') === digits,
      ) || null
    );
  }

  /** Persists the profile the bot read and updates the in-memory snapshot. */
  async cacheProfile(phone, profile) {
    const result = await this.client.updateAudienceProfile(phone, profile);
    const digits = String(phone || '').replace(/\D/g, '');
    this.snapshot.recipients = this.snapshot.recipients.map((member) =>
      String(member.phone || '').replace(/\D/g, '') === digits
        ? {
            ...member,
            displayName: profile.displayName || member.displayName || '',
            profilePictureUrl: profile.profilePictureUrl || '',
            profileSyncedAt: new Date().toISOString(),
          }
        : member,
    );
    return result;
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
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits) {
      // Apply the STOP to the in-process snapshot immediately so a batch that
      // is already in progress cannot send one more advertisement.
      this.snapshot.unsubscribed.add(digits);
      this.snapshot.recipients = this.snapshot.recipients.filter(
        (recipient) => String(recipient.phone || '').replace(/\D/g, '') !== digits,
      );
    }
    this.invalidate();
    return result;
  }

  markWelcome(phone) {
    return this.client.markWelcome(phone);
  }

  /**
   * Asks the website whether this recipient has already received the
   * introduction. A failed check throws so the destination is retried later
   * instead of risking a duplicate introduction.
   */
  async introAlreadySent(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return false;
    if (this.introduced.has(digits)) return true;
    const state = await this.client.introState(digits);
    if (state?.introSent) {
      this.introduced.add(digits);
      return true;
    }
    return false;
  }

  async markIntroSent(phone, messageId) {
    const digits = String(phone || '').replace(/\D/g, '');
    const state = await this.client.markIntro(digits, messageId);
    if (state?.introSent) this.introduced.add(digits);
    return state;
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
      settings: this.settingsSnapshot,
      refreshedAt: this.snapshot.at ? new Date(this.snapshot.at).toISOString() : null,
      lastError: this.lastError,
    };
  }
}
