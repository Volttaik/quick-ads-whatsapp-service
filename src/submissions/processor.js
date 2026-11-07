import { randomUUID } from 'node:crypto';
import os from 'node:os';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { downloadMedia } from '../media/download.js';
import { RateLimiter } from '../queue/rate-limiter.js';
import { MessageSender } from '../distribution/sender.js';
import { errorMessage, isPermanentWhatsAppError } from '../utils/errors.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const MAX_TRACKED_MESSAGES = 2000;

function digits(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizeGroupAddress(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return raw.includes('@') ? raw : `${raw}@g.us`;
}

export class SubmissionProcessor {
  constructor({ client, connection, sender, audience }) {
    this.client = client;
    this.connection = connection;
    this.sender = sender || new MessageSender(connection);
    this.audience = audience;
    this.workerId = `${os.hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
    this.limiter = new RateLimiter(config.messageDelayMs);
    this.timer = null;
    this.busy = false;
    this.stopping = false;
    this.leaseLost = false;
    this.current = null;
    this.lastError = '';
    this.lastResult = null;
    this.counts = { published: 0, failed: 0 };
    this.recentErrors = [];
    this.recentDestinations = [];
    // messageId -> delivery context, used to turn receipts into real numbers.
    this.sentMessages = new Map();
    this.pendingReceipts = new Map();
    this.receiptTimer = null;
    this.unsubscribeReceipts = null;
  }

  start() {
    this.unsubscribeReceipts = this.connection.onReceipt((messageId, status) => {
      this.queueReceipt(messageId, status);
    });
    void this.audience.refresh(true);
    void this.tick();
    this.timer = setInterval(() => void this.tick(), config.pollIntervalMs);
    logger.info(
      {
        pollIntervalMs: config.pollIntervalMs,
        operatorRecipients: config.distribution.recipients.length,
        operatorGroups: config.distribution.groups.length,
        publishStatus: config.distribution.publishStatus,
      },
      'submission queue polling started',
    );
  }

  recordError(message) {
    this.lastError = message;
    this.recentErrors.unshift({ at: new Date().toISOString(), message });
    this.recentErrors = this.recentErrors.slice(0, 20);
  }

  optInUrl() {
    if (config.optInUrl) return config.optInUrl;
    const number = digits(this.connection.phoneNumber);
    return number ? `https://wa.me/${number}?text=JOIN` : '';
  }

  /**
   * Recipients come from the website's consented audience plus the operator's
   * explicit allowlist. Groups must be discovered, owner-authorized and
   * promotion-friendly. The bot's own number is never a destination.
   */
  buildDestinations() {
    const ownNumber = digits(this.connection.phoneNumber);
    const recipients = new Map();
    const groups = new Map();

    const addRecipient = (phone, whatsappId) => {
      const number = digits(phone || whatsappId);
      if (!number || number.length < 8 || number.length > 15) return;
      if (ownNumber && number === ownNumber) return;
      // A STOP always wins, even over an operator allowlist entry.
      if (this.audience?.isUnsubscribed?.(number)) return;
      if (recipients.has(number)) return;
      recipients.set(number, {
        type: 'recipient',
        address: number,
        recipient: { whatsappId: whatsappId || number, consentStatus: 'subscribed' },
      });
    };

    for (const phone of config.distribution.recipients) addRecipient(phone, phone);
    for (const member of this.audience?.recipients?.() || []) {
      if (member.consentStatus && member.consentStatus !== 'subscribed') continue;
      addRecipient(member.phone, member.whatsappId);
    }

    const addGroup = (value, { authorized = true, allowsPromotions = true } = {}) => {
      const address = normalizeGroupAddress(value);
      if (!address || groups.has(address)) return;
      if (!authorized || !allowsPromotions) return;
      groups.set(address, {
        type: 'group',
        address,
        group: { whatsappGroupId: address, allowsPromotions: true },
      });
    };

    // DISTRIBUTION_GROUPS is explicit owner configuration and therefore
    // pre-authorized. Discovered groups need the owner's approval.
    for (const jid of config.distribution.groups) addGroup(jid);
    for (const group of this.audience?.groups?.() || []) {
      if (group.status !== 'joined') continue;
      addGroup(group.whatsappGroupId, {
        authorized: Boolean(group.authorized),
        allowsPromotions: Boolean(group.allowsPromotions),
      });
    }

    const recipientList = [...recipients.values()];
    const groupList = [...groups.values()];
    const statusAudience =
      config.distribution.publishStatus && recipientList.length > 0
        ? [{ type: 'status', address: 'status@broadcast' }]
        : [];

    return [...recipientList, ...groupList, ...statusAudience];
  }

  async tick() {
    if (this.busy || this.stopping) return;
    // Refresh the consented audience (cached) before deciding whether there
    // is anywhere legitimate to deliver to.
    await this.audience.refresh();
    const destinations = this.buildDestinations();
    if (destinations.length === 0) {
      this.lastError =
        'No authorized distribution destinations yet. Wait for opted-in recipients or authorize a group in the owner console.';
      return;
    }
    if (!this.connection.isConnected()) {
      this.lastError = 'Waiting for the WhatsApp connection before claiming submissions.';
      return;
    }

    this.busy = true;
    try {
      const data = await this.client.claimSubmission(this.workerId);
      const submission = data?.submission;
      if (!submission) return;
      this.lastError = '';
      await this.process(submission);
    } catch (error) {
      this.recordError(errorMessage(error));
      logger.error({ error: this.lastError }, 'submission claim failed');
    } finally {
      this.busy = false;
    }
  }

  destinations() {
    return this.buildDestinations();
  }

  async process(submission) {
    const destinations = this.buildDestinations();
    const startedAt = new Date().toISOString();
    this.current = {
      submissionId: submission.submissionId,
      advertisementId: submission.advertisementId,
      title: submission.title,
      startedAt,
      processed: 0,
      total: destinations.length,
    };
    this.leaseLost = false;

    const heartbeat = setInterval(() => {
      this.client
        .heartbeat(submission.submissionId, this.workerId)
        .catch((error) => {
          if (Number(error?.status || error?.statusCode) === 409) {
            this.leaseLost = true;
            this.recordError('The submission lease was lost or reclaimed.');
            logger.error({ submissionId: submission.submissionId }, 'submission lease lost');
          }
        });
    }, config.heartbeatMs);
    heartbeat.unref?.();

    logger.info(
      { submissionId: submission.submissionId, title: submission.title, destinations: destinations.length },
      'processing advertisement submission',
    );

    const alreadySent = new Set(
      (submission.alreadySent || []).map((item) => `${item.type}:${item.address}`),
    );
    const results = [];
    let media = null;
    let fatal = '';

    try {
      if (submission.media?.url) {
        // Download the R2 object once per submission, then reuse the buffer
        // for every destination. The image is sent as real media, never as a
        // URL in the message text.
        media = await downloadMedia(submission.media.url);
      }

      for (const destination of destinations) {
        if (this.leaseLost) break;

        if (alreadySent.has(`${destination.type}:${destination.address}`)) {
          const skipped = {
            ...this.resultFor(destination),
            status: 'skipped',
            alreadySent: true,
            error: 'Already sent in an earlier attempt; skipped to avoid a duplicate.',
          };
          results.push(skipped);
          this.current.processed += 1;
          continue;
        }

        if (!(await this.waitForConnection())) {
          fatal = 'WhatsApp stayed disconnected while the submission was processing.';
          results.push({ ...this.resultFor(destination), status: 'failed', error: fatal });
          break;
        }
        if (!(await this.limiter.wait(() => this.leaseLost || this.stopping))) break;

        const result = await this.deliver(submission, destination, media);
        results.push(result);
        this.recentDestinations.unshift(result);
        this.recentDestinations = this.recentDestinations.slice(0, 30);
        this.current.processed += 1;
      }
    } catch (error) {
      fatal = errorMessage(error);
      if (results.length === 0) {
        results.push({ address: 'media', type: 'recipient', status: 'failed', error: fatal });
      }
    } finally {
      clearInterval(heartbeat);
      this.current = null;
    }

    if (this.leaseLost) {
      this.recordError('Result not reported because the submission lease was lost.');
      return;
    }

    const attemptedSent = results.filter((item) => item.status === 'sent').length;
    const preservedCount = results.filter((item) => item.alreadySent).length;
    // Destinations sent before a retry are still delivered for this
    // submission, so they count toward the reported total.
    const sent = attemptedSent + preservedCount;
    const failed = results.filter((item) => item.status === 'failed').length;
    const skipped = results.filter((item) => item.status === 'skipped').length;
    const preserved = preservedCount > 0;
    const summary = {
      total: Math.max(results.length, destinations.length),
      sent,
      failed,
      skipped,
      destinations: results.map(({ alreadySent: _ignored, ...rest }) => rest),
    };
    const outcome = sent > 0 || (failed === 0 && preserved) ? 'published' : 'failed';
    const error =
      fatal ||
      (outcome === 'failed'
        ? results.find((item) => item.error && !item.alreadySent)?.error || 'No destination accepted the advertisement.'
        : '');

    try {
      await this.client.reportResult(submission.submissionId, {
        workerId: this.workerId,
        outcome,
        error: String(error || '').slice(0, 2000),
        summary,
      });
      this.counts[outcome] += 1;
      this.lastResult = {
        submissionId: submission.submissionId,
        title: submission.title,
        outcome,
        sent,
        skipped,
        failed,
        at: new Date().toISOString(),
      };
      logger.info({ submissionId: submission.submissionId, outcome, sent, skipped, failed }, 'submission result reported');
    } catch (reportError) {
      this.recordError(`Could not report the result: ${errorMessage(reportError)}`);
    }
  }

  resultFor(destination) {
    return {
      address: destination.address,
      type: destination.type,
      status: 'failed',
    };
  }

  async deliver(submission, destination, media) {
    // The website payload uses `message` for the advertisement body; the
    // sender renders it as the caption description.
    const ad = {
      title: submission.title,
      description: submission.message,
      contactPhone: submission.contactPhone,
      whatsappNumber: submission.contactPhone,
      websiteUrl: submission.websiteUrl,
      instagramUrl: submission.instagramUrl,
      facebookUrl: submission.facebookUrl,
      otherSocialUrl: submission.otherSocialUrl,
      mediaType: submission.media?.type || null,
      mimeType: submission.media?.mimeType || null,
      includeContactCard: config.distribution.includeContactCard,
    };
    const options = {
      media,
      includeContactCard: config.distribution.includeContactCard,
      // Group posts invite members to opt in themselves. Private messages and
      // Status posts do not carry the invitation.
      optInUrl: destination.type === 'group' ? this.optInUrl() : '',
    };

    for (let attempt = 1; attempt <= config.maxRetries; attempt += 1) {
      if (this.leaseLost || this.stopping) {
        return { ...this.resultFor(destination), status: 'failed', error: 'Processing stopped before this destination was attempted.' };
      }
      try {
        let sent;
        if (destination.type === 'recipient') sent = await this.sender.sendToRecipient(destination.recipient, ad, options);
        else if (destination.type === 'group') sent = await this.sender.sendToGroup(destination.group, ad, options);
        else sent = await this.sender.sendToStatus(config.distribution.recipients.map((phone) => ({ whatsappId: phone })), ad, options);

        const messageId = sent?.key?.id;
        if (!messageId) throw new Error('WhatsApp did not return a message id.');

        this.trackMessage(messageId, submission, destination);
        // Record immediately so a later crash or retry cannot send this
        // advertisement to the same destination again.
        try {
          await this.client.recordSent(submission.submissionId, this.workerId, {
            address: destination.address,
            type: destination.type,
            messageId,
          });
        } catch (recordError) {
          logger.warn(
            { submissionId: submission.submissionId, address: destination.address, error: errorMessage(recordError) },
            'could not persist the destination record before reporting',
          );
        }

        return { ...this.resultFor(destination), status: 'sent', messageId };
      } catch (error) {
        const permanent = isPermanentWhatsAppError(error);
        const message = errorMessage(error);
        if (permanent || attempt >= config.maxRetries) {
          return { ...this.resultFor(destination), status: 'failed', error: message.slice(0, 500) };
        }
        const backoff = Math.min(20_000, 1_500 * 2 ** (attempt - 1));
        logger.info({ address: destination.address, attempt, backoff, error: message }, 'retrying destination');
        await sleep(backoff);
      }
    }
    return { ...this.resultFor(destination), status: 'failed', error: 'Destination retries exhausted.' };
  }

  trackMessage(messageId, submission, destination) {
    this.sentMessages.set(messageId, {
      at: Date.now(),
      submissionId: submission.submissionId,
      address: destination.address,
      type: destination.type,
    });
    if (this.sentMessages.size > MAX_TRACKED_MESSAGES) {
      this.sentMessages.delete(this.sentMessages.keys().next().value);
    }
  }

  /**
   * Baileys reports delivery/read acknowledgements for messages we sent. Only
   * ids we tracked are forwarded, so the website never records a receipt for
   * an unknown message.
   */
  queueReceipt(messageId, status) {
    if (!messageId || !this.sentMessages.has(messageId)) return;
    if (status !== 'delivered' && status !== 'read') return;
    const existing = this.pendingReceipts.get(messageId);
    if (existing === 'read') return;
    this.pendingReceipts.set(messageId, status === 'read' ? 'read' : existing || 'delivered');
    if (this.receiptTimer) return;
    this.receiptTimer = setTimeout(() => void this.flushReceipts(), 5000);
    this.receiptTimer.unref?.();
  }

  async flushReceipts() {
    this.receiptTimer = null;
    if (this.pendingReceipts.size === 0) return;
    const receipts = [...this.pendingReceipts.entries()].map(([messageId, status]) => ({ messageId, status }));
    this.pendingReceipts.clear();
    try {
      await this.client.reportReceipts(receipts);
    } catch (error) {
      // Receipts are an enhancement, not the delivery record. Losing a batch
      // must not affect the advertisement's published status.
      logger.warn({ error: errorMessage(error) }, 'could not report delivery receipts');
    }
  }

  async waitForConnection() {
    const started = Date.now();
    while (!this.leaseLost && !this.stopping && Date.now() - started < config.mediaWaitMs) {
      if (this.connection.isConnected()) return true;
      await sleep(1000);
    }
    return this.connection.isConnected();
  }

  status() {
    const destinations = this.buildDestinations();
    return {
      workerId: this.workerId,
      configured: destinations.length > 0,
      destinationCount: destinations.length,
      audience: this.audience?.status?.() || null,
      busy: this.busy,
      current: this.current,
      counts: this.counts,
      lastError: this.lastError,
      lastResult: this.lastResult,
      recentErrors: this.recentErrors,
      recentDestinations: this.recentDestinations,
    };
  }

  stop() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.receiptTimer) clearTimeout(this.receiptTimer);
    this.receiptTimer = null;
    this.unsubscribeReceipts?.();
    this.unsubscribeReceipts = null;
  }
}
