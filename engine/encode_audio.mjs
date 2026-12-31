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

/* The mix is already AAC. Re-encoding it for the film costs a second lossy
 * generation and lands under the master floor (a 320k request measured 283 kbps
 * from an AAC source). The film copies the stream it was given; a non-AAC mix is
 * encoded at the resolved bitrate. */
export function filmAudioArgs({ codec, bitrateK } = {}) {
  const c = String(codec || "").toLowerCase();
  /* Owner decision 2026-12-31 19:52: the film's sound is 48 kHz, not the mix's
   * 96 kHz. A 96 kHz film is not more quality — the recording is not 96 kHz and
   * YouTube downsamples to 48 anyway — it only makes the file bigger. The film
   * re-encodes the mix at 48 kHz with headroom over the 320 kbps floor, because
   * a copy would carry the mix's sample rate into the delivery. */
  if (c === "aac") return ["-c:a", "aac", "-b:a", "448k", "-ar", "48000"];
  const k = Number(bitrateK);
  return ["-c:a", "aac", "-b:a", `${Number.isFinite(k) && k >= MASTER_AUDIO_FLOOR_K ? Math.round(k) : 320}k`];
}
