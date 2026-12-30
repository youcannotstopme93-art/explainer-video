/**
 * subscribe_rule.mjs — the subscribe button's schedule, in one place.
 *
 * The approved rule (owner, config/constitution.json · SUBSCRIBE_BUTTON):
 *   - one appearance at 05:00 (300s) on every episode;
 *   - a second at 10:00 (600s) when the episode runs 10 minutes or more;
 *   - a film shorter than 10 minutes needs the 05:00 appearance only, and the
 *     absence of a 600s appearance is not a failure of any kind;
 *   - two appearances are never forced on every episode.
 *
 * "10 minutes or more" includes a film of exactly 600s, so the second
 * appearance is required from 600s up, not above 600s. The gate modules and the
 * button checker all read this file, so the rule cannot drift between them.
 */
export const SUBSCRIBE_AT_FIRST = 300;
export const SUBSCRIBE_AT_SECOND = 600;
export const SUBSCRIBE_SECOND_MIN_DURATION = 600;
export const SUBSCRIBE_MATCH_TOLERANCE = 1;

/** The appearance times this film's duration makes mandatory. */
export function requiredSubscribeTimes(duration) {
  const d = Number(duration);
  if (!Number.isFinite(d) || d <= 0) return [];
  const required = [SUBSCRIBE_AT_FIRST];
  if (d >= SUBSCRIBE_SECOND_MIN_DURATION) required.push(SUBSCRIBE_AT_SECOND);
  return required.filter((t) => t <= d);
}

/** Required appearances the episode has not declared (within tolerance). */
export function missingSubscribeTimes(duration, declared) {
  const times = (Array.isArray(declared) ? declared : []).map(Number).filter(Number.isFinite);
  return requiredSubscribeTimes(duration).filter(
    (r) => !times.some((t) => Math.abs(t - r) <= SUBSCRIBE_MATCH_TOLERANCE));
}

/** True when the duration is too short for the rule to place any appearance. */
export function shorterThanFirstAppearance(duration) {
  const d = Number(duration);
  return !Number.isFinite(d) || d < SUBSCRIBE_AT_FIRST;
}
