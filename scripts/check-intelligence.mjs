import assert from 'node:assert/strict';
import { DistributionIntelligence } from '../src/intelligence/engine.js';

const NOW = Date.parse('2026-11-07T10:00:00.000Z');
const now = () => NOW;

function candidate(index) {
  return {
    type: 'recipient',
    address: `23480${String(index).padStart(8, '0')}`,
    recipient: { recipientId: `recipient-${index}`, whatsappId: `23480${String(index).padStart(8, '0')}` },
  };
}

function submission(packageCode, packageName, target, days) {
  return {
    advertisementId: `ad-${packageCode}`,
    title: `${packageName} campaign`,
    packageCode,
    packageName,
    category: 'Fashion',
    packageTarget: target,
    campaign: {
      targetReach: target,
      uniqueReached: 0,
      remainingTarget: target,
      dailyQuota: Math.ceil(target / days),
      dailyRemaining: Math.ceil(target / days),
      endsAt: new Date(NOW + days * 86_400_000).toISOString(),
      durationDays: days,
    },
  };
}

function profilesFor(candidates) {
  return Object.fromEntries(
    candidates.map((item, index) => [
      item.address,
      {
        interests: index % 3 === 0 ? ['Fashion', 'Lifestyle'] : ['General'],
        lastAdvertisementAt: index % 5 === 0 ? '2026-11-06T10:00:00.000Z' : '2026-10-01T10:00:00.000Z',
        lastAdvertisementId: `previous-${index}`,
      },
    ]),
  );
}

function planFor({ packageCode, packageName, target, days, pool }) {
  const engine = new DistributionIntelligence({ now, batchIntervalMs: 60_000 });
  engine.setConnection(true);
  const sub = submission(packageCode, packageName, target, days);
  const candidates = Array.from({ length: pool }, (_, index) => candidate(index + 1));
  engine.beginCampaign(sub, sub.campaign);
  const plan = engine.plan({
    submission: sub,
    campaign: sub.campaign,
    targetReach: target,
    reached: 0,
    dailyQuota: sub.campaign.dailyQuota,
    dailyRemaining: sub.campaign.dailyRemaining,
    candidateCount: candidates.length,
    eligibleCandidates: candidates,
    excluded: { ineligible: 0, daily: 0, weekly: 0, alreadyReceived: 0 },
    settings: { batchSize: 20 },
    profiles: profilesFor(candidates),
    failureRate: 0,
  });
  return { engine, sub, candidates, plan };
}

const small = planFor({ packageCode: 'small', packageName: 'Small Campaign', target: 100, days: 7, pool: 100 });
assert.ok(small.plan.batchSize > 0);
assert.ok(small.plan.batchSize <= 30, 'Small campaign must respect its ~30/day ceiling');
assert.ok(small.plan.batchSize <= small.sub.campaign.dailyQuota, 'Batch must respect campaign daily capacity');
assert.equal(small.plan.addresses.length, small.plan.batchSize);
assert.equal(new Set(small.plan.addresses).size, small.plan.batchSize, 'Selected candidates must be unique');
assert.equal(small.plan.decision.exclusionReasons.alreadyReceived, 0);
assert.match(small.plan.decision.headline, /Selected \d+ of 100/);
assert.ok(small.plan.decision.reasons.some((reason) => /consent, approval, duplicate and frequency/.test(reason)));
assert.ok(
  small.plan.decision.reasons.some((reason) => /campaign category/.test(reason)),
  'Relevance reason must be explainable',
);

const medium = planFor({ packageCode: 'medium', packageName: 'Medium Campaign', target: 500, days: 14, pool: 500 });
const mega = planFor({ packageCode: 'mega', packageName: 'Mega Campaign', target: 1000, days: 30, pool: 1000 });
assert.ok(medium.plan.batchSize > 0 && mega.plan.batchSize > 0);
assert.ok(medium.plan.batchSize <= 60, 'Medium campaign must respect its package ceiling');
assert.ok(mega.plan.batchSize <= 100, 'Mega campaign must respect its package ceiling');
assert.notEqual(medium.plan.batchSize, small.plan.batchSize, 'Packages must not all use the same batch size');

// Health degradation is real and visible, not a random animation.
const unhealthy = new DistributionIntelligence({ now, batchIntervalMs: 60_000 });
unhealthy.setConnection(false);
unhealthy.beginCampaign(submission('small', 'Small Campaign', 100, 7), {
  targetReach: 100,
  uniqueReached: 0,
  endsAt: new Date(NOW + 7 * 86_400_000).toISOString(),
});
const unhealthyPlan = unhealthy.plan({
  submission: submission('small', 'Small Campaign', 100, 7),
  campaign: { targetReach: 100, uniqueReached: 0, endsAt: new Date(NOW + 7 * 86_400_000).toISOString() },
  targetReach: 100,
  reached: 0,
  dailyQuota: 15,
  dailyRemaining: 15,
  candidateCount: 100,
  eligibleCandidates: Array.from({ length: 100 }, (_, index) => candidate(index + 1)),
  excluded: { ineligible: 0, daily: 0, weekly: 0, alreadyReceived: 0 },
  settings: { batchSize: 20 },
  profiles: {},
  failureRate: 0,
});
assert.equal(unhealthyPlan.batchSize, 0, 'A disconnected service must not select a dispatch batch');

// Exclusions must be visible and must not inflate the selected count.
const excludedEngine = new DistributionIntelligence({ now, batchIntervalMs: 60_000 });
excludedEngine.setConnection(true);
const excludedSub = submission('small', 'Small Campaign', 100, 7);
excludedEngine.beginCampaign(excludedSub, excludedSub.campaign);
const excludedPlan = excludedEngine.plan({
  submission: excludedSub,
  campaign: excludedSub.campaign,
  targetReach: 100,
  reached: 0,
  dailyQuota: 15,
  dailyRemaining: 15,
  candidateCount: 20,
  eligibleCandidates: Array.from({ length: 3 }, (_, index) => candidate(index + 1)),
  excluded: { ineligible: 5, daily: 7, weekly: 3, alreadyReceived: 2 },
  settings: { batchSize: 20 },
  profiles: {},
});
assert.equal(excludedPlan.decision.evaluated, 20);
assert.equal(excludedPlan.decision.eligible, 3);
assert.equal(excludedPlan.decision.excluded, 17);
assert.equal(excludedPlan.batchSize, 3);
assert.equal(excludedPlan.decision.exclusionReasons.alreadyReceived, 2);

// No private identifier may appear in the snapshot sent to the browser.
const snapshot = JSON.stringify(small.engine.snapshot());
assert.ok(!snapshot.includes('23480'), 'Snapshot must not contain recipient phone numbers');
assert.ok(!snapshot.includes('recipient-1'), 'Snapshot must not expose internal recipient ids');
assert.ok(snapshot.includes('Small Campaign'));
assert.ok(small.engine.snapshot().events.some((event) => event.kind === 'selection'));

// Selection and dispatch telemetry is tied to actual calls.
const dispatchEngine = new DistributionIntelligence({ now, batchIntervalMs: 60_000 });
dispatchEngine.setConnection(true);
const dispatchSub = submission('small', 'Small Campaign', 100, 7);
dispatchEngine.beginCampaign(dispatchSub, dispatchSub.campaign);
dispatchEngine.plan({
  submission: dispatchSub,
  campaign: dispatchSub.campaign,
  targetReach: 100,
  reached: 0,
  dailyQuota: 15,
  dailyRemaining: 15,
  candidateCount: 2,
  eligibleCandidates: [candidate(1), candidate(2)],
  settings: { batchSize: 2 },
  profiles: {},
});
const selectedIds = dispatchEngine.selectedRecipientIds();
assert.deepEqual(selectedIds.sort(), ['recipient-1', 'recipient-2']);
dispatchEngine.recordDispatch(candidate(1));
dispatchEngine.completeBatch({ outcome: 'deferred', sent: 1, failed: 0, skipped: 0, uniqueReached: 1, targetReach: 100 });
assert.equal(dispatchEngine.snapshot().lastBatch.sent, 1);
assert.equal(dispatchEngine.snapshot().stats.sent, 1);
assert.ok(dispatchEngine.snapshot().events.some((event) => event.kind === 'batch'));

// Target completion is represented accurately.
const completeEngine = new DistributionIntelligence({ now, batchIntervalMs: 60_000 });
completeEngine.setConnection(true);
completeEngine.beginCampaign(dispatchSub, dispatchSub.campaign);
completeEngine.completeBatch({ outcome: 'published', sent: 100, failed: 0, skipped: 0, uniqueReached: 100, targetReach: 100 });
assert.equal(completeEngine.snapshot().phase, 'completed');
assert.match(completeEngine.snapshot().message, /target reached/i);

console.log('intelligence checks: 24 passed');
