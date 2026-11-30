/**
 * Delivery pacing.
 *
 * One connected account sends at most one message per advertisement inside a
 * window. A single waiting advertisement uses the whole fleet and moves in
 * six-hour steps. Each additional advertisement sharing a group adds a step,
 * up to twelve hours, so every campaign keeps moving without any worker
 * sending twice to the same advertisement inside that window.
 *
 * src/lib/db/capacity.ts mirrors this rule for the website's estimates.
 */

export const MIN_WINDOW_HOURS = 6;
export const MAX_WINDOW_HOURS = 12;
export const MAX_AD_GROUPS = 5;

export function windowHours(activeAdvertisements, groups) {
  const ads = Math.max(1, Math.trunc(Number(activeAdvertisements)) || 1);
  const lanes = Math.max(1, Math.min(MAX_AD_GROUPS, Math.trunc(Number(groups)) || 1));
  const waves = Math.ceil(ads / lanes);
  return Math.min(MAX_WINDOW_HOURS, MIN_WINDOW_HOURS * waves);
}
