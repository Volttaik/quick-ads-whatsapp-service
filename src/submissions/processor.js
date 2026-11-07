import { randomUUID } from 'node:crypto';
import os from 'node:os';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { downloadMedia } from '../media/download.js';
import { RateLimiter } from '../queue/rate-limiter.js';
import { IntroLedger } from '../distribution/intro-ledger.js';
import { MessageSender } from '../distribution/sender.js';
import { DistributionIntelligence } from '../intelligence/engine.js';
import { errorMessage, isPermanentWhatsAppError, isRateLimitError } from '../utils/errors.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const MAX_TRACKED_MESSAGES = 2000;

function secondsUntilUtcMidnight() {
  const now = new Date();
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  return Math.max(60, Math.ceil((next.getTime() - now.getTime()) / 1000));
}

/**
 * How many recipients may be messaged in one controlled batch so that the
 * day's allowance is spread out instead of sent in a single burst. The
 * remaining allowance is divided by the number of batch slots left before UTC
 * midnight, which keeps a steady cadence through the day.
 */
function dailySliceSize(remaining) {
  const left = Number(remaining);
  if (!Number.isFinite(left) || left <= 0) return 0;
  const now = new Date();
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  const minutesLeft = Math.max(1, (next.getTime() - now.getTime()) / 60_000);
  const interval = Math.max(15, Number(config.dailyBatchIntervalMinutes) || 120);
  const slots = Math.max(1, Math.ceil(minutesLeft / interval));
  return Math.max(1, Math.ceil(left / slots));
}

function digits(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizeGroupAddress(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return raw.includes('@') ? raw : `${raw}@g.us`;
}

function sentKey(type, address) {
  return `${type}:${address}`;
}

export class SubmissionProcessor {
  constructor({ client, connection, sender, audience }) {
    this.client = client;
    this.connection = connection;
    this.sender = sender || new MessageSender(connection);
    this.audience = audience;
    this.workerId = `${os.hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
    this.intelligence = new DistributionIntelligence({ batchIntervalMs: config.batchIntervalMs });
    this.limiter = new RateLimiter(config.messageDelayMs, config.messageJitterMs);
    this.timer = null;
    this.busy = false;
    this.stopping = false;
    this.leaseLost = false;
    this.paused = false;
    this.current = null;
    this.lastError = '';
    this.lastResult = null;
    // Empty-audience claims are still needed so expired campaigns can close,
    // but they must not hammer the queue every poll interval.
    this.lastEmptyClaimAt = 0;
    this.counts = { published: 0, failed: 0, deferred: 0 };
    this.recentErrors = [];
    this.recentDestinations = [];
    // messageId -> delivery context, used to turn receipts into real numbers.
    this.sentMessages = new Map();
    // Introduction message ids are tracked separately so their acknowledgements
    // update the persisted introduction status too.
    this.introMessages = new Set();
    this.introLedger = new IntroLedger({ dir: config.dataDir });
    this.pendingReceipts = new Map();
    this.receiptTimer = null;
    this.unsubscribeReceipts = null;
    this.intelligence.setConnection(this.connection.isConnected());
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
        introDelayMs: config.introDelayMs,
      },
      'submission queue polling started',
    );
  }

  recordError(message) {
    this.lastError = message;
    this.recentErrors.unshift({ at: new Date().toISOString(), message });
    this.recentErrors = this.recentErrors.slice(0, 20);
  }

  /**
   * Recipients come from the website's consented audience plus the operator's
   * explicit allowlist. Groups must be discovered, owner-authorized and
   * promotion-friendly. The bot's own number is never a destination.
   *
   * A paid package supplies a reach target. Only that many *unique* recipients
   * are allocated per campaign; destinations already messaged in an earlier
   * attempt are excluded, so a retry continues where it stopped instead of
   * re-sending to reach the target. Authorized groups are included once each.
   *
   * `eligible` is the website's frequency gate. When supplied, only those
   * phones are considered. `batchSize` limits one run so larger campaigns are
   * spread across several controlled batches.
   */
  buildDestinations({ targetReach = 0, alreadySent = new Set(), eligible = null, batchSize = 0 } = {}) {
    // Group participants are messageable without opt-in; STOP is enforced by
    // the website gate, this registry snapshot and the per-batch re-check.
    const messageableConsent = new Set(['subscribed', 'group_participant']);
    const ownNumber = digits(this.connection.phoneNumber);
    const recipients = new Map();
    const groups = new Map();
    const consented = new Set(
      (this.audience?.recipients?.() || [])
        .map((member) => digits(member.phone))
        .filter(Boolean),
    );

    const addRecipient = (phone, whatsappId, recipientId = '') => {
      const number = digits(phone || whatsappId);
      if (!number || number.length < 8 || number.length > 15) return;
      if (ownNumber && number === ownNumber) return;
      // A STOP always wins, even over an operator allowlist entry.
      if (this.audience?.isUnsubscribed?.(number)) return;
      if (recipients.has(number)) return;
      recipients.set(number, {
        type: 'recipient',
        address: number,
        recipient: {
          whatsappId: whatsappId || number,
          recipientId: recipientId || undefined,
          consentStatus: 'subscribed',
        },
      });
    };

    for (const member of this.audience?.recipients?.() || []) {
      if (member.consentStatus && !messageableConsent.has(member.consentStatus)) continue;
      addRecipient(member.phone, member.whatsappId, member.id);
    }
    // DISTRIBUTION_RECIPIENTS is an additional allowlist, never a way to
    // bypass STOP or add an unknown number. Any entry not present in the
    // messageable audience snapshot is ignored.
    for (const phone of config.distribution.recipients) {
      const number = digits(phone);
      if (consented.has(number)) addRecipient(phone, phone);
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

    const reached = new Set(
      [...alreadySent]
        .filter((key) => key.startsWith('recipient:'))
        .map((key) => key.slice('recipient:'.length)),
    );
    const remaining =
      Number(targetReach) > 0 ? Math.max(0, Number(targetReach) - reached.size) : Number.POSITIVE_INFINITY;

    let recipientList = [...recipients.values()]
      .filter((item) => !alreadySent.has(sentKey('recipient', item.address)))
      .filter((item) => !eligible || eligible.has(item.address))
      .slice(0, remaining === Number.POSITIVE_INFINITY ? undefined : remaining);
    if (batchSize > 0) recipientList = recipientList.slice(0, batchSize);
    const groupList = [...groups.values()].filter(
      (item) => !alreadySent.has(sentKey('group', item.address)),
    );
    const statusAudience =
      config.distribution.publishStatus &&
      recipients.size > 0 &&
      !alreadySent.has(sentKey('status', 'status@broadcast'))
        ? [{ type: 'status', address: 'status@broadcast' }]
        : [];

    return [...recipientList, ...groupList, ...statusAudience];
  }

  async tick() {
    if (this.busy || this.stopping) return;
    this.intelligence.setConnection(this.connection.isConnected());
    // Refresh the consented audience (cached) before deciding whether there
    // is anywhere legitimate to deliver to.
    await this.audience.refresh();
    const destinations = this.buildDestinations();
    if (destinations.length === 0) {
      this.lastError =
        'No authorized distribution destinations yet. Wait for group participants or authorize a group in the owner console.';
      this.intelligence.noteIdle('Monitoring paid campaigns. No messageable recipient pool is available right now.');
      // An empty audience must not stop an expired campaign from being claimed
      // and closed. Throttle these claims so polling does not continuously
      // requeue the same campaign while there is nobody to message.
      if (Date.now() - this.lastEmptyClaimAt < 5 * 60 * 1000) return;
      this.lastEmptyClaimAt = Date.now();
    } else {
      this.lastEmptyClaimAt = 0;
      if (!this.connection.isConnected()) {
        this.lastError = 'Waiting for the WhatsApp connection before claiming submissions.';
        this.intelligence.setConnection(false);
        return;
      }
      this.intelligence.setConnection(true);
    }

    this.busy = true;
    try {
      const data = await this.client.claimSubmission(this.workerId);
      const submission = data?.submission;
      if (!submission) {
        this.intelligence.noteIdle('Monitoring paid campaigns. No batch is due right now.');
        return;
      }
      this.lastError = '';
      await this.process(submission);
    } catch (error) {
      this.recordError(errorMessage(error));
      this.intelligence.setPhase('error', this.lastError || 'The distribution cycle could not complete.');
      logger.error({ error: this.lastError }, 'submission claim failed');
    } finally {
      this.busy = false;
    }
  }

  destinations() {
    return this.buildDestinations();
  }

  async process(submission) {
    const alreadySent = new Set(
      (submission.alreadySent || []).map((item) => sentKey(item.type, item.address)),
    );
    const targetReach = Number(submission.packageTarget) || 0;
    const campaign = submission.campaign || null;
    this.intelligence.beginCampaign(submission, campaign);
    const campaignExpired = Boolean(
      campaign?.expired === true ||
        (campaign?.endsAt && Date.parse(campaign.endsAt) <= Date.now()),
    );
    // The website sweeps expired campaigns before claiming, but a batch may
    // already be in progress when the period ends. Close it without sending.
    if (campaignExpired) {
      await this.client
        .reportResult(submission.submissionId, {
          workerId: this.workerId,
          outcome: 'published',
          error: '',
          summary: {
            target: Number(campaign?.targetReach) || targetReach,
            uniqueReached: Number(campaign?.uniqueReached) || 0,
            shortfall: Number(campaign?.remainingTarget) || 0,
          },
        })
        .catch((error) =>
          this.recordError(`Could not close the expired campaign: ${errorMessage(error)}`),
        );
      this.intelligence.setPhase(
        'completed',
        `Campaign period ended with ${Number(campaign?.uniqueReached) || 0} unique recipients reached.`,
      );
      return;
    }
    const dailyRemaining = campaign
      ? Math.max(0, Number(campaign.dailyRemaining) || 0)
      : null;

    // The advertiser may have paused after this batch was claimed. Do not
    // send anything; leave the submission pending for a later resume.
    if (submission.paused) {
      await this.client
        .reportResult(submission.submissionId, {
          workerId: this.workerId,
          outcome: 'deferred',
          deferSeconds: 900,
          error: '',
          summary: {
            target: Number(campaign?.targetReach) || targetReach,
            uniqueReached: Number(campaign?.uniqueReached) || 0,
            shortfall: Number(campaign?.remainingTarget) || 0,
          },
        })
        .catch((error) => this.recordError(`Could not defer the paused campaign: ${errorMessage(error)}`));
      this.intelligence.setPhase('paused', 'The advertiser paused this advertisement; nothing was sent.');
      return;
    }

    // Spread the day's allowance over the remaining hours instead of emptying
    // it in one batch. At ten messages a day this is roughly one every two
    // hours; larger campaigns keep their faster daily pacing.
    const sliceCap = dailyRemaining === null ? 0 : dailySliceSize(dailyRemaining);

    // Build the full candidate set first, then apply the persisted frequency
    // gate and take only one batch. This is what lets a Mega campaign run in
    // controlled waves instead of messaging everyone at once.
    const candidates = this.buildDestinations({ targetReach, alreadySent });
    const candidateRecipients = candidates.filter((item) => item.type === 'recipient');
    const candidateGroups = candidates.filter((item) => item.type === 'group');
    const candidateStatus = candidates.filter((item) => item.type === 'status');
    const cachedSettings = this.audience?.settings?.() || {};
    let gate = {
      settings: cachedSettings,
      eligible: candidateRecipients.map((item) => item.address),
      excluded: { ineligible: 0, daily: 0, weekly: 0, spacing: 0, alreadyReceived: 0 },
    };
    if (candidateRecipients.length > 0) {
      try {
        gate = await this.client.checkEligibility(
          submission.advertisementId,
          candidateRecipients.map((item) => item.address),
        );
      } catch (error) {
        const message = `Could not check recipient frequency limits: ${errorMessage(error)}`;
        this.recordError(message);
        await this.client
          .reportResult(submission.submissionId, {
            workerId: this.workerId,
            outcome: 'failed',
            error: message,
            summary: { target: targetReach },
          })
          .catch(() => undefined);
        return;
      }
    }

    const eligibleSet = new Set(gate.eligible || []);
    const eligibleCandidates = candidateRecipients.filter((item) => eligibleSet.has(item.address));
    const profiles = {};
    for (const candidate of eligibleCandidates) {
      profiles[candidate.address] = {
        ...(this.audience?.recipient?.(candidate.address) || {}),
        ...(gate.profiles?.[candidate.address] || {}),
      };
    }
    const performance = submission.campaign?.performance || {};
    const attempted = (Number(performance.sent) || 0) + (Number(performance.failed) || 0);
    const failureRate = attempted > 0 ? (Number(performance.failed) || 0) / attempted : 0;
    const capacity = gate.capacity || null;
    const globalRemaining = capacity
      ? Math.min(Number(capacity.hourlyRemaining) || 0, Number(capacity.dailyRemaining) || 0)
      : null;
    const capacityPaused = globalRemaining !== null && globalRemaining <= 0;
    const plan = this.intelligence.plan({
      submission,
      campaign,
      targetReach,
      reached: Number(campaign?.uniqueReached) || 0,
      dailyQuota: Number(campaign?.dailyQuota) || 0,
      dailyRemaining,
      globalRemaining,
      candidateCount: candidateRecipients.length,
      eligibleCandidates,
      excluded: gate.excluded,
      settings: gate.settings,
      profiles,
      failureRate,
      sliceCap,
      pacingMs: config.dailyBatchIntervalMinutes * 60_000,
    });
    const batchSize = plan.batchSize;
    const byAddress = new Map(eligibleCandidates.map((candidate) => [candidate.address, candidate]));
    const recipientBatch = plan.addresses.map((address) => byAddress.get(address)).filter(Boolean);
    const frequencyPaused =
      candidateRecipients.length > eligibleCandidates.length &&
      (Number(gate.excluded?.daily) || 0) +
        (Number(gate.excluded?.weekly) || 0) +
        (Number(gate.excluded?.spacing) || 0) >
        0;
    const destinations = [...recipientBatch, ...candidateGroups, ...candidateStatus];
    this.intelligence.setPhase(
      'distributing',
      destinations.length
        ? `Dispatching ${recipientBatch.length} individual message${recipientBatch.length === 1 ? '' : 's'} in a controlled batch.`
        : 'No destination is ready for this cycle.',
      { event: false },
    );
    const startedAt = new Date().toISOString();
    this.current = {
      submissionId: submission.submissionId,
      advertisementId: submission.advertisementId,
      title: submission.title,
      packageName: submission.packageName || '',
      targetReach,
      startedAt,
      processed: 0,
      total: destinations.length,
    };
    this.leaseLost = false;
    this.paused = Boolean(submission.paused);

    const heartbeat = setInterval(() => {
      this.client
        .heartbeat(submission.submissionId, this.workerId)
        .then((result) => {
          if (result?.paused) {
            this.paused = true;
            this.recordError('The advertiser paused this advertisement; finishing the current message only.');
            logger.info({ submissionId: submission.submissionId }, 'submission paused by advertiser');
          }
        })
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
      {
        submissionId: submission.submissionId,
        title: submission.title,
        package: submission.packageName || 'legacy',
        targetReach,
        destinations: destinations.length,
        eligibleRecipients: eligibleCandidates.length,
        excludedByFrequency: gate.excluded || null,
        batchSize,
        alreadySent: alreadySent.size,
      },
      'processing advertisement submission batch',
    );

    const results = [];
    let media = null;
    let fatal = '';
    let rateLimited = false;
    let consecutiveFailures = 0;

    try {
      if (submission.media?.url) {
        // Download the R2 object once per submission, then reuse the buffer
        // for every destination. The image is sent as real media, never as a
        // URL in the message text.
        media = await downloadMedia(submission.media.url);
      }

      for (const destination of destinations) {
        if (this.leaseLost || this.paused) break;

        // A STOP received after this batch was prepared still wins.
        if (
          destination.type === 'recipient' &&
          this.audience?.isUnsubscribed?.(destination.address)
        ) {
          const skipped = {
            ...this.resultFor(destination),
            status: 'skipped',
            error: 'Recipient opted out before this batch reached them.',
          };
          results.push(skipped);
          this.intelligence.recordSkipped();
          this.current.processed += 1;
          continue;
        }

        if (alreadySent.has(sentKey(destination.type, destination.address))) {
          const skipped = {
            ...this.resultFor(destination),
            status: 'skipped',
            alreadySent: true,
            error: 'Already sent in an earlier attempt; skipped to avoid a duplicate.',
          };
          results.push(skipped);
          this.intelligence.recordSkipped();
          this.current.processed += 1;
          continue;
        }

        if (!(await this.waitForConnection())) {
          fatal = 'WhatsApp stayed disconnected while the submission was processing.';
          this.intelligence.recordFailure(destination, fatal);
          results.push({ ...this.resultFor(destination), status: 'failed', error: fatal });
          break;
        }
        if (!(await this.limiter.wait(() => this.leaseLost || this.paused || this.stopping))) break;

        const result = await this.deliver(submission, destination, media);
        if (result.status === 'sent') {
          consecutiveFailures = 0;
          this.intelligence.recordDispatch(destination);
        } else if (result.status === 'failed') {
          this.intelligence.recordFailure(destination, result.error);
          consecutiveFailures += 1;
          if (isRateLimitError(result.error) || consecutiveFailures >= 3) {
            rateLimited = true;
            this.recordError('WhatsApp signalled rate limiting or repeated failures; pausing this batch.');
            this.intelligence.setPhase('paused', 'WhatsApp rate limiting detected; the rest of this batch is paused.');
            results.push(result);
            this.current.processed += 1;
            break;
          }
        } else {
          this.intelligence.recordSkipped();
        }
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

    const preservedCount = results.filter((item) => item.alreadySent).length;
    const attemptedSent = results.filter((item) => item.status === 'sent').length;
    const sent = attemptedSent + preservedCount;
    const failed = results.filter((item) => item.status === 'failed').length;
    const skipped = results.filter((item) => item.status === 'skipped').length;

    // Unique recipients actually reached is measured from the persisted sends
    // across attempts. A message accepted by WhatsApp is not a fabricated view.
    const reached = new Set(
      [...alreadySent]
        .filter((key) => key.startsWith('recipient:'))
        .map((key) => key.slice('recipient:'.length)),
    );
    for (const result of results) {
      if (result.type === 'recipient' && result.status === 'sent') reached.add(result.address);
    }
    const uniqueReached = reached.size;
    const shortfall = targetReach > 0 ? Math.max(0, targetReach - uniqueReached) : 0;

    const targetMet = targetReach > 0 && uniqueReached >= targetReach;
    // A scheduled campaign keeps running until its target is reached or its
    // purchased period ends. When nothing is eligible today it is deferred,
    // not silently marked complete with a shortfall.
    const deferred =
      !targetMet &&
      !campaignExpired &&
      (rateLimited || destinations.length === 0 || failed < destinations.length);
    const outcome = campaignExpired
      ? 'published'
      : deferred
        ? 'deferred'
        : sent > 0 || (failed === 0 && preservedCount > 0)
          ? 'published'
          : 'failed';
    const error =
      fatal ||
      (outcome === 'failed'
        ? results.find((item) => item.error && !item.alreadySent)?.error ||
          'No destination accepted the advertisement.'
        : '');
    // Wait for the next daily slot rather than immediately re-claiming, so a
    // campaign's allowance cannot be delivered as a burst.
    const deferSeconds =
      dailyRemaining !== null && dailyRemaining <= 0
        ? secondsUntilUtcMidnight()
        : rateLimited
          ? 1800
          : capacityPaused
            ? 900
            : frequencyPaused && sent === 0
              ? 3600
              : Math.max(
                  60,
                  Math.round((config.dailyBatchIntervalMinutes * 60_000) / 1000),
                );

    const summary = {
      total: Math.max(results.length, destinations.length),
      sent,
      failed,
      skipped,
      target: targetReach,
      uniqueReached,
      shortfall,
      destinations: results.map(({ alreadySent: _ignored, ...rest }) => rest),
    };

    try {
      await this.client.reportResult(submission.submissionId, {
        workerId: this.workerId,
        outcome,
        error: String(error || '').slice(0, 2000),
        deferSeconds,
        summary,
      });
      this.counts[outcome] = (this.counts[outcome] || 0) + 1;
      this.lastResult = {
        submissionId: submission.submissionId,
        title: submission.title,
        outcome,
        sent,
        skipped,
        failed,
        uniqueReached,
        targetReach,
        shortfall,
        deferSeconds,
        at: new Date().toISOString(),
      };
      this.intelligence.completeBatch({
        outcome,
        sent,
        failed,
        skipped,
        uniqueReached,
        targetReach,
        deferSeconds,
        error,
      });
      logger.info(
        {
          submissionId: submission.submissionId,
          outcome,
          sent,
          skipped,
          failed,
          uniqueReached,
          targetReach,
          shortfall,
        },
        'submission result reported',
      );
    } catch (reportError) {
      this.recordError(`Could not report the result: ${errorMessage(reportError)}`);
      this.intelligence.setPhase('error', 'The batch result could not be saved to the website.');
    }
  }

  resultFor(destination) {
    return {
      address: destination.address,
      type: destination.type,
      status: 'failed',
      recipientId: destination.recipient?.recipientId || undefined,
    };
  }

  /**
   * Refreshes cached WhatsApp profile metadata at most once per cache window.
   * Never blocks or fails a delivery: names and pictures are a display nicety.
   */
  async syncRecipientProfile(address) {
    const member = this.audience?.recipient?.(address);
    const syncedAt = Date.parse(member?.profileSyncedAt || '');
    if (Number.isFinite(syncedAt) && Date.now() - syncedAt < config.profileCacheMs) return;
    const profile = await this.connection.profileFor?.(address);
    if (!profile) return;
    await this.audience.cacheProfile(address, profile);
  }

  /**
   * First contact is a two-message sequence: a standalone introduction, then
   * the advertisement 3-5 seconds later. The introduction is recorded before
   * the advert is attempted, so a retry or restart never repeats it.
   */
  async ensureIntroduction(destination) {
    const address = destination.address;
    const already = await this.audience.introAlreadySent(address);
    if (already) return;

    // Reserve the one-time introduction on disk before sending. If Railway
    // restarts between WhatsApp accepting the message and the website storing
    // it, the reservation still prevents a duplicate introduction.
    const reserved = await this.introLedger.reserve(address).catch((error) => {
      logger.warn({ error: errorMessage(error) }, 'could not persist the introduction reservation');
      return true;
    });
    if (!reserved) return;

    const intro = await this.sender.sendIntro(destination.recipient);
    const introId = intro?.key?.id;
    if (!introId) throw new Error('WhatsApp did not return a message id for the introduction.');

    this.trackIntro(introId);
    await this.introLedger.mark(address, { messageId: introId }).catch((error) => {
      logger.warn({ error: errorMessage(error) }, 'could not mark the introduction reservation');
    });

    try {
      await this.audience.markIntroSent(address, introId);
    } catch (error) {
      // The advert must still go out. The local reservation and the next
      // check-before-send both prevent a duplicate introduction.
      this.recordError(`Could not record the introduction: ${errorMessage(error)}`);
      logger.error(
        { address: destination.address, error: errorMessage(error) },
        'could not persist first-contact introduction',
      );
    }

    await sleep(config.introDelayMs);
  }

  trackIntro(messageId) {
    this.introMessages.add(messageId);
    if (this.introMessages.size > MAX_TRACKED_MESSAGES) {
      this.introMessages.delete(this.introMessages.values().next().value);
    }
  }

  async deliver(submission, destination, media) {
    const ad = {
      title: submission.title,
      description: submission.message,
      contactPhone: submission.contactPhone,
      whatsappNumber: submission.contactPhone,
      websiteUrl: submission.websiteUrl,
      // The message carries only the advertiser's own contact information.
      // Every private campaign message tells the recipient how to stop, since
      // group participants can now be messaged without a prior opt-in.
      unsubscribeFooter: destination.type === 'recipient',
      mediaType: submission.media?.type || null,
      mimeType: submission.media?.mimeType || null,
      includeContactCard: config.distribution.includeContactCard,
    };
    const options = {
      media,
      includeContactCard: config.distribution.includeContactCard,
    };

    if (destination.type === 'recipient') {
      try {
        await this.syncRecipientProfile(destination.address);
      } catch (error) {
        logger.warn(
          { address: destination.address, error: errorMessage(error) },
          'could not cache the recipient profile',
        );
      }
      try {
        await this.ensureIntroduction(destination);
      } catch (error) {
        return {
          ...this.resultFor(destination),
          status: 'failed',
          error: `Introduction failed: ${errorMessage(error)}`.slice(0, 500),
        };
      }
    }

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
            recipientId: destination.recipient?.recipientId || undefined,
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
      recipientId: destination.recipient?.recipientId || undefined,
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
    if (!messageId) return;
    // Introductions are tracked separately from campaign messages, but their
    // delivery acknowledgements are just as useful.
    if (!this.sentMessages.has(messageId) && !this.introMessages.has(messageId)) return;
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
    const contexts = new Map(
      receipts
        .filter((receipt) => this.sentMessages.has(receipt.messageId))
        .map((receipt) => [receipt.messageId, this.sentMessages.get(receipt.messageId)]),
    );
    this.pendingReceipts.clear();
    try {
      await this.client.reportReceipts(receipts);
      // Only campaign contexts feed the engine's receipt counters; intro
      // receipts are persisted by the website instead.
      this.intelligence.recordReceipts(
        receipts.filter((receipt) => contexts.has(receipt.messageId)),
        contexts,
      );
    } catch (error) {
      // Receipts are an enhancement, not the delivery record. Losing a batch
      // must not affect the advertisement's published status.
      logger.warn({ error: errorMessage(error) }, 'could not report delivery receipts');
    }
  }

  async waitForConnection() {
    const started = Date.now();
    while (!this.leaseLost && !this.paused && !this.stopping && Date.now() - started < config.mediaWaitMs) {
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
      intelligence: this.intelligence.snapshot(),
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
