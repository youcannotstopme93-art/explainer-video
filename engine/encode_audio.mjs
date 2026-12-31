/* encode_audio — the film's audio bitrate.
 *
 * The master must measure about 315 kbps for a 320k AAC. The film encode asked
 * for 256k and produced 261 kbps, so MASTER_AUDIO_320K failed on a film that was
 * otherwise complete. The bitrate is one setting: an episode may raise it, and a
 * request below the master floor is refused rather than honoured, because a film
 * encoded under the floor cannot pass and would only be discovered later.
 */
export const MASTER_AUDIO_FLOOR_K = 310;

export function filmAudioBitrateK(ep = {}) {
  const asked = Number(ep && ep.audioBitrateK);
  if (Number.isFinite(asked) && asked >= MASTER_AUDIO_FLOOR_K) return Math.round(asked);
  return 320;
}
