/* audio_rule — the master's audio bitrate is a rule, not a preference.
 *
 * The owner agreed aac 320k for every master from the start; the delivered
 * master shipped 192k. The number that can actually be measured on a finished
 * file is the container's stream bitrate, and an encoder told 320k lands a
 * little under it: the 320k master of this episode measures 315,312 bps, and
 * the same file at 192k measures 200,013 bps. So the floor sits between them:
 * 310 kbps rejects anything encoded at 256k or below and accepts a real 320k
 * encode, which is the shape the owner asked for.
 */
export const MASTER_AUDIO_TARGET_KBPS = 320;
export const MASTER_AUDIO_MIN_BPS = 310000;

export function audioBitrateVerdict(bps, minBps = MASTER_AUDIO_MIN_BPS) {
  const n = Number(bps);
  if (!Number.isFinite(n) || n <= 0) return { pass: false, why: "no audio bitrate to measure" };
  if (n < minBps) return { pass: false, why: `${Math.round(n / 1000)} kbps is under the ${Math.round(minBps / 1000)} kbps floor — a 320k master measures about 315 kbps` };
  return { pass: true, why: `${Math.round(n / 1000)} kbps meets the 320k master rule` };
}
