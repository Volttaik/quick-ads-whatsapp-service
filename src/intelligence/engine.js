const MAX_EVENTS = 60;
const MAX_DECISIONS = 8;
const WEEK_MS = 7 * 86_400_000;

const PHASE_LABELS = {
  initializing: 'Initialising',
  analysing: 'Analysing',
  selecting: 'Selecting recipients',
  scheduling: 'Scheduling',
  distributing: 'Distributing',
  monitoring: 'Monitoring',
  paused: 'Paused',
  completed: 'Completed',
  error: 'Attention required',
};

const PACKAGE_MAX_BATCH = {
  small: 30,
  medium: 60,
  mega: 100,
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

function nowIso() {
  return new Date().toISOString();
}

function nextUtcMidnight(from = new Date()) {
  const value = new Date(from);
  value.setUTCHours(24, 0, 0, 0);
  return value;
}

/** Stable, non-cryptographic ordering key. No recipient detail is exposed. */
function stableNumber(value) {
  let hash = 2166136261;
  const text = String(value || '');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function parseInterests(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim().toLowerCase()).filter(Boolean);
  }
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.map((item) => String(item).trim().toLowerCase()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

function categoryMatch(category, interests) {
  const target = String(category || '').trim().toLowerCase();
  if (!target) return false;
  return interests.some(
    (interest) => interest === target || interest.includes(target) || target.includes(interest),
  );
}

function daysSince(value, now = Date.now()) {
  const at = Date.parse(value || '');
  if (!Number.isFinite(at)) return 999;
  return Math.max(0, (now - at) / 86_400_000);
}

function packageKey(code, name) {
  const value = String(code || name || '').toLowerCase();
  if (value.includes('mega')) return 'mega';
  if (value.includes('medium')) return 'medium';
  if (value.includes('small')) return 'small';
  return '';
}

function formatBatchAt(value) {
  if (!value) return 'when capacity becomes available';
  return new Date(value).toLocaleString('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Explainable distribution intelligence.
 *
 * This is deliberately a deterministic adaptive policy, not a fabricated
 * neural network. It combines persisted campaign state, the website's
 * frequency gate, recipient interests/last-ad history, package terms and
 * observable delivery health. Every number in the dashboard comes from this
 * object or the website's Turso records.
 */
export class DistributionIntelligence {
  constructor({ batchIntervalMs = 60_000, now = () => Date.now() } = {}) {
    this.batchIntervalMs = Math.max(15_000, Number(batchIntervalMs) || 60_000);
    this.now = now;
    this.phase = 'initializing';
    this.message = 'Engine starting; waiting for the WhatsApp service.';
    this.currentCampaign = null;
    this.decision = null;
    this.decisions = [];
    this.events = [];
    this.lastBatch = null;
    this.connectionHealthy = false;
    this.updatedAt = nowIso();
    this.sequence = 0;
    this.selectedIds = new Set();
    this.selectedPhones = new Set();
    this.stats = {
      evaluated: 0,
      eligible: 0,
      excluded: 0,
      selected: 0,
      batches: 0,
      decisions: 0,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      skipped: 0,
    };
  }

  setPhase(phase, message, meta = {}) {
    this.phase = PHASE_LABELS[phase] ? phase : 'monitoring';
    if (message) this.message = String(message).slice(0, 500);
    this.updatedAt = nowIso();
    if (meta.event !== false) {
      this.recordEvent(phase === 'error' ? 'error' : 'status', this.message, meta);
    }
  }

  recordEvent(kind, message, meta = {}) {
    const event = {
      id: `evt_${++this.sequence}`,
      at: nowIso(),
      kind,
      message: String(message || '').slice(0, 500),
      campaign: this.currentCampaign?.title || '',
      ...meta,
    };
    this.events.unshift(event);
    this.events = this.events.slice(0, MAX_EVENTS);
    this.updatedAt = event.at;
    return event;
  }

  setConnection(healthy) {
    const next = Boolean(healthy);
    if (this.connectionHealthy === next) return;
    this.connectionHealthy = next;
    if (!next) {
      this.setPhase('paused', 'WhatsApp is disconnected; dispatch is paused until the connection returns.');
    } else if (!this.currentCampaign || this.phase === 'paused') {
      this.setPhase('monitoring', 'WhatsApp connected. Monitoring paid campaigns for the next eligible window.');
    }
  }

  beginCampaign(submission, campaign) {
    this.currentCampaign = {
      advertisementId: submission.advertisementId || '',
      title: submission.title || 'Untitled campaign',
      packageCode: submission.packageCode || '',
      packageName: submission.packageName || 'Campaign',
      category: submission.category || '',
      targetReach: Number(campaign?.targetReach || submission.packageTarget) || 0,
      uniqueReached: Number(campaign?.uniqueReached) || 0,
      remainingTarget: Number(campaign?.remainingTarget) || 0,
      startsAt: campaign?.startsAt || null,
      endsAt: campaign?.endsAt || null,
      durationDays: Number(campaign?.durationDays) || 0,
    };
    this.decision = null;
    this.selectedIds.clear();
    this.selectedPhones.clear();
    this.setPhase(
      'analysing',
      `Analysing the eligible audience for ${this.currentCampaign.title}.`,
      { event: false },
    );
    this.recordEvent(
      'analysis',
      `Campaign identified: ${this.currentCampaign.title} · ${this.currentCampaign.packageName}.`,
      { campaign: this.currentCampaign.title },
    );
  }

  /**
   * Scores eligible candidates and returns an authoritative batch.
   *
   * The website's eligibility endpoint has already enforced consent, approval,
   * same-advertisement exclusion, the Lagos-day cap and the rolling seven-day
   * cap. This method only orders the remaining pool and chooses a safe slice.
   */
  plan({
    submission,
    campaign,
    targetReach = 0,
    reached = 0,
    dailyQuota = 0,
    dailyRemaining = null,
    globalRemaining = null,
    candidateCount = 0,
    eligibleCandidates = [],
    excluded = {},
    settings = {},
    profiles = {},
    failureRate = 0,
    sliceCap = 0,
    pacingMs = 0,
  }) {
    const at = this.now();
    const remaining = Math.max(0, Number(targetReach) - Number(reached));
    const end = campaign?.endsAt ? Date.parse(campaign.endsAt) : NaN;
    const daysLeft = Number.isFinite(end)
      ? Math.max(1, Math.ceil((end - at) / 86_400_000))
      : campaign
        ? 1
        : 365;
    const configuredBatch = clamp(settings.batchSize || 20, 1, 100);
    const packageMax = PACKAGE_MAX_BATCH[packageKey(submission?.packageCode, submission?.packageName)] || 100;
    const pacing = remaining > 0 ? Math.ceil(remaining / Math.min(daysLeft, 365)) : configuredBatch;
    const failureRateValue = clamp(failureRate, 0, 1);
    const healthFactor =
      !this.connectionHealthy ? 0 : failureRateValue >= 0.5 ? 0.5 : failureRateValue >= 0.25 ? 0.75 : 1;
    // The configured batch is a safe baseline. A campaign may widen it within
    // its package and daily capacity when the remaining time requires it.
    const adaptiveTarget = Math.ceil(Math.max(configuredBatch, pacing) * healthFactor);
    const dailyCap = dailyRemaining === null ? Number.POSITIVE_INFINITY : Math.max(0, Number(dailyRemaining));
    const globalCap =
      globalRemaining === null || globalRemaining === undefined
        ? Number.POSITIVE_INFINITY
        : Math.max(0, Number(globalRemaining));
    const candidateLimit = Math.max(0, Number(eligibleCandidates.length) || 0);
    // The processor divides the day's remaining allowance by the slots left
    // before midnight, so a batch never empties the day in one burst.
    const sliceLimit = Number(sliceCap) > 0 ? Number(sliceCap) : Number.POSITIVE_INFINITY;
    const batchSize = Math.max(
      0,
      Math.min(
        candidateLimit,
        dailyCap,
        globalCap,
        packageMax,
        sliceLimit,
        Number.isFinite(adaptiveTarget) ? adaptiveTarget : candidateLimit,
      ),
    );

    const category = String(submission?.category || '').trim();
    const scored = eligibleCandidates
      .map((candidate) => {
        const profile = profiles[candidate.address] || {};
        const interests = parseInterests(profile.interests);
        const match = categoryMatch(category, interests);
        const lastAt = profile.lastAdvertisementAt || null;
        const days = daysSince(lastAt, at);
        const recency =
          days < 2 ? -12 : days < 7 ? 2 : days < 30 ? 7 : days < 90 ? 5 : 1;
        const sameCampaign = profile.lastAdvertisementId === submission?.advertisementId;
        const stable = stableNumber(candidate.address) % 1000 / 1000;
        const score =
          50 +
          (match ? 25 : 0) +
          (interests.length ? 3 : 0) +
          recency +
          (sameCampaign ? -60 : 0) +
          stable;
        return {
          candidate,
          score,
          match,
          interests,
          lastAt,
          days,
          sameCampaign,
          stable,
        };
      })
      .sort((left, right) => right.score - left.score || left.stable - right.stable);

    const selected = scored.slice(0, batchSize);
    const selectedAddresses = selected.map((item) => item.candidate.address);
    const excludedCounts = {
      ineligible: Number(excluded.ineligible) || 0,
      daily: Number(excluded.daily) || 0,
      weekly: Number(excluded.weekly) || 0,
      spacing: Number(excluded.spacing) || 0,
      alreadyReceived: Number(excluded.alreadyReceived) || 0,
    };
    const excludedTotal = Object.values(excludedCounts).reduce((total, value) => total + value, 0);
    const matchedInterests = selected.filter((item) => item.match).length;
    const nextIntervalMs = Number(pacingMs) > 0 ? Number(pacingMs) : this.batchIntervalMs;
    const nextAt =
      dailyCap !== Number.POSITIVE_INFINITY && dailyCap <= 0
        ? nextUtcMidnight(new Date(at)).toISOString()
        : batchSize === 0
          ? new Date(at + Math.max(this.batchIntervalMs, 5 * 60 * 1000)).toISOString()
          : dailyCap !== Number.POSITIVE_INFINITY && dailyCap - batchSize <= 0
            ? nextUtcMidnight(new Date(at)).toISOString()
            : new Date(at + nextIntervalMs).toISOString();

    const reasons = [
      `Evaluated ${candidateCount} candidate record${candidateCount === 1 ? '' : 's'} for ${this.currentCampaign?.title || 'this campaign'}.`,
      `${candidateLimit} passed STOP, duplicate, spacing and frequency checks.`,
    ];
    if (excludedTotal > 0) {
      const parts = [];
      if (excludedCounts.alreadyReceived) parts.push(`${excludedCounts.alreadyReceived} already received this ad`);
      if (excludedCounts.spacing) parts.push(`${excludedCounts.spacing} inside the 48-hour spacing window`);
      if (excludedCounts.daily) parts.push(`${excludedCounts.daily} at the daily cap`);
      if (excludedCounts.weekly) parts.push(`${excludedCounts.weekly} at the 7-day cap`);
      if (excludedCounts.ineligible) parts.push(`${excludedCounts.ineligible} not eligible`);
      reasons.push(`Excluded ${excludedTotal}: ${parts.join(', ')}.`);
    }
    if (Number.isFinite(globalCap) && globalCap < candidateLimit) {
      reasons.push(
        `${candidateLimit - globalCap} held back by the global hourly/daily send ceiling.`,
      );
    }
    if (batchSize > 0) {
      reasons.push(
        `Selected ${batchSize} for this batch using relevance, recency and a stable tie-break.`,
      );
      if (matchedInterests) {
        reasons.push(
          `${matchedInterests} selected recipient${matchedInterests === 1 ? '' : 's'} match the campaign category.`,
        );
      }
    } else {
      reasons.push('No eligible recipient is available for this batch.');
    }
    if (failureRateValue > 0) {
      reasons.push(
        `Delivery health is throttling the batch (${Math.round(failureRateValue * 100)}% recent failures).`,
      );
    }
    reasons.push(
      dailyQuota > 0
        ? `Daily allowance: ${dailyQuota} for this campaign, spread across the day; next check ${formatBatchAt(nextAt)}.`
        : `Next check ${formatBatchAt(nextAt)}.`,
    );

    this.selectedIds = new Set(
      selected.map((item) => item.candidate.recipient?.recipientId).filter(Boolean),
    );
    this.selectedPhones = new Set(selectedAddresses);
    this.stats.evaluated += Number(candidateCount) || 0;
    this.stats.eligible += candidateLimit;
    this.stats.excluded += excludedTotal;
    this.stats.selected += batchSize;
    this.stats.decisions += 1;

    const decision = {
      id: `decision_${++this.sequence}`,
      at: new Date(at).toISOString(),
      advertisementId: submission?.advertisementId || '',
      title: this.currentCampaign?.title || submission?.title || 'Campaign',
      packageName: this.currentCampaign?.packageName || submission?.packageName || 'Campaign',
      category,
      evaluated: Number(candidateCount) || 0,
      eligible: candidateLimit,
      excluded: excludedTotal,
      exclusionReasons: excludedCounts,
      batchSize,
      dailyQuota,
      dailyRemaining: Number.isFinite(dailyCap) ? dailyCap : null,
      globalRemaining: Number.isFinite(globalCap) ? globalCap : null,
      configuredBatch,
      adaptiveTarget,
      packageMax,
      pacing,
      dailySlice: Number.isFinite(sliceLimit) ? sliceLimit : null,
      failureRate: failureRateValue,
      healthFactor,
      nextBatchAt: nextAt,
      reasons,
      headline:
        batchSize > 0
          ? `Selected ${batchSize} of ${candidateLimit} eligible recipient${candidateLimit === 1 ? '' : 's'}.`
          : 'No eligible recipients are available for this cycle.',
    };

    this.decision = decision;
    this.decisions.unshift(decision);
    this.decisions = this.decisions.slice(0, MAX_DECISIONS);
    this.updatedAt = decision.at;
    this.recordEvent('selection', decision.headline, {
      count: batchSize,
      evaluated: decision.evaluated,
      campaign: decision.title,
    });
    if (batchSize === 0) {
      this.setPhase('monitoring', 'Waiting for an eligible recipient pool.', { event: false });
    } else {
      this.setPhase(
        'scheduling',
        `${batchSize} recipient${batchSize === 1 ? '' : 's'} selected; scheduling the next controlled batch.`,
        { event: false },
      );
    }
    return {
      batchSize,
      addresses: selectedAddresses,
      decision,
      nextBatchAt: batchSize > 0 ? nextAt : null,
    };
  }

  recordDispatch(destination) {
    if (!destination) return;
    this.stats.sent += 1;
    if (destination.recipient?.recipientId) this.selectedIds.add(destination.recipient.recipientId);
    this.selectedPhones.add(destination.address);
    this.updatedAt = nowIso();
  }

  recordFailure(destination, error = '') {
    if (!destination) return;
    this.stats.failed += 1;
    this.updatedAt = nowIso();
    if (error) {
      this.events.unshift({
        id: `evt_${++this.sequence}`,
        at: this.updatedAt,
        kind: 'error',
        message: String(error).slice(0, 300),
        campaign: this.currentCampaign?.title || '',
      });
      this.events = this.events.slice(0, MAX_EVENTS);
    }
  }

  recordSkipped() {
    this.stats.skipped += 1;
    this.updatedAt = nowIso();
  }

  recordReceipts(receipts, contexts = new Map()) {
    let delivered = 0;
    let read = 0;
    for (const receipt of receipts || []) {
      const context = contexts.get(receipt.messageId);
      if (!context || context.type !== 'recipient') continue;
      if (receipt.status === 'read') read += 1;
      else if (receipt.status === 'delivered') delivered += 1;
    }
    if (!delivered && !read) return;
    this.stats.delivered += delivered;
    this.stats.read += read;
    this.updatedAt = nowIso();
    this.recordEvent('receipt', `Delivery confirmations received: ${delivered} delivered, ${read} read.`, {
      delivered,
      read,
    });
  }

  completeBatch({ outcome, sent = 0, failed = 0, skipped = 0, uniqueReached = 0, targetReach = 0, deferSeconds = 0, error = '' } = {}) {
    const at = nowIso();
    this.stats.batches += 1;
    this.lastBatch = {
      at,
      outcome,
      sent: Number(sent) || 0,
      failed: Number(failed) || 0,
      skipped: Number(skipped) || 0,
      uniqueReached: Number(uniqueReached) || 0,
      targetReach: Number(targetReach) || 0,
      nextBatchAt: deferSeconds > 0 ? new Date(Date.now() + deferSeconds * 1000).toISOString() : null,
    };
    this.updatedAt = at;
    if (outcome === 'published' && targetReach > 0 && uniqueReached >= targetReach) {
      this.setPhase('completed', `Campaign target reached: ${uniqueReached} unique recipients.`);
    } else if (outcome === 'failed') {
      this.setPhase('error', error || 'The last batch could not be delivered.');
    } else if (outcome === 'published') {
      this.setPhase('completed', `Campaign window completed with ${uniqueReached} unique recipients reached.`);
    } else {
      this.setPhase(
        'monitoring',
        `Batch complete: ${sent} sent, ${failed} failed. Next controlled check scheduled.`,
      );
    }
    this.recordEvent(
      outcome === 'failed' ? 'error' : 'batch',
      `Batch complete: ${sent} sent, ${failed} failed, ${skipped} skipped.`,
      { sent, failed, skipped, uniqueReached, targetReach },
    );
  }

  noteIdle(message = 'Monitoring paid campaigns. No batch is due right now.') {
    if (['distributing', 'analysing', 'selecting', 'completed', 'error'].includes(this.phase)) return;
    this.phase = 'monitoring';
    this.message = message;
    this.updatedAt = nowIso();
  }

  selectedRecipientIds() {
    return [...this.selectedIds];
  }

  selectedPhonesSnapshot() {
    return [...this.selectedPhones];
  }

  snapshot() {
    return {
      phase: this.phase,
      label: PHASE_LABELS[this.phase] || this.phase,
      message: this.message,
      campaign: this.currentCampaign,
      decision: this.decision,
      decisions: this.decisions,
      stats: { ...this.stats },
      events: this.events,
      lastBatch: this.lastBatch,
      selectedCount: this.selectedIds.size,
      connectionHealthy: this.connectionHealthy,
      updatedAt: this.updatedAt,
    };
  }
}
