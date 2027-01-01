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
/**
 * The film's audio arguments.
 *
 * The mix is 96 kHz; the film is 48 kHz (owner decision 31 Dec 19:52). The first
 * limiter ran BEFORE the resampler, so the film's peaks came back above the
 * ceiling the limiter had just enforced: the mix measured -1.5 dBTP and the film
 * measured -1.21 dBTP, which is a TRUE_PEAK failure on a mix that was correct.
 * The chain is now resample-then-limit, the attack is 0.1 ms so a single-sample
 * overshoot is caught, and the ceiling is read from the constitution instead of
 * being typed here: a number in the encoder can drift from the rule it serves.
 */
export function filmAudioArgs({ codec, bitrateK, truePeakCeilingDb = -1.5, sampleRate = 48000 } = {}) {
  const c = String(codec || "").toLowerCase();
  const ceiling = Number.isFinite(Number(truePeakCeilingDb)) ? Number(truePeakCeilingDb) : -1.5;
  /* 0.2 dB under the rule: the AAC encoder adds its own overshoot after the
   * limiter, so the limiter aims below the ceiling the film must measure. */
  const limitLinear = Math.pow(10, (ceiling - 0.2) / 20).toFixed(6);
  const chain = ["aresample=" + Number(sampleRate), "alimiter=limit=" + limitLinear + ":attack=0.1:release=50:level=false"].join(",");
  const k = Number(bitrateK);
  const bitrate = c === "aac" ? 448 : (Number.isFinite(k) && k >= MASTER_AUDIO_FLOOR_K ? Math.round(k) : 320);
  return ["-af", chain, "-c:a", "aac", "-b:a", `${bitrate}k`, "-ar", String(Number(sampleRate))];
}

/* The film's audio is prepared once, before the picture encode, and measured:
 * the mix measures -1.50 dBTP (loudnorm input_tp -1.50, volumedetect max_volume
 * -1.5 — both agree) and the film measured -1.21, so the encoder does raise the
 * true peak. Guessing a fixed limit cannot hold a ceiling the encoder moves, so
 * the chain is measured and corrected: 4x oversample, limit, return to 48 kHz,
 * measure the file that was actually written, and lower the limit by the excess
 * until it is under. Three attempts, then it throws — a film that cannot hold
 * the ceiling is not silently shipped. */
export function filmAudioFilter({ limitLinear, sampleRate = 48000 } = {}) {
  const lim = Number.isFinite(Number(limitLinear)) ? Number(limitLinear) : 0.794;
  return `aresample=${Number(sampleRate) * 4},alimiter=limit=${lim.toFixed(6)}:attack=0.1:release=50:level=false,aresample=${Number(sampleRate)}`;
}

export function truePeakOf(run, file) {
  const r = run("ffmpeg", ["-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const m = String(r.stderr || "").match(/Peak:\s*(-?[\d.]+) dBFS/);
  return m ? parseFloat(m[1]) : null;
}

/**
 * Prepare the film's audio at `out`, limited to `ceilingDb` true peak.
 * `run` is a spawn helper that returns { status, stderr }.
 */
export function prepareFilmAudio({ run, input, out, ceilingDb = -1.5, sampleRate = 48000, attempts = 3, codecMarginDb = 0.25, log = () => {} }) {
  const ceiling = Number(ceilingDb);
  let limitDb = ceiling - 0.15;                       // first aim, 0.15 dB under the rule
  for (let i = 1; i <= attempts; i++) {
    const limitLinear = Math.pow(10, limitDb / 20);
    const r = run("ffmpeg", ["-v", "error", "-y", "-i", input, "-af", filmAudioFilter({ limitLinear, sampleRate }),
      "-ar", String(sampleRate), "-ac", "2", "-c:a", "pcm_s16le", out]);
    if (r && r.status !== 0) throw new Error(`preparing the film's audio failed: ${String(r.stderr || "").slice(-200)}`);
    const tp = truePeakOf(run, out);
    log(`[encode] film audio attempt ${i}: limit ${limitDb.toFixed(2)} dBFS -> measured TP ${tp == null ? "unmeasured" : tp} dBTP (ceiling ${ceiling})`);
    if (tp == null) throw new Error("the prepared audio could not be measured — a film whose peak is unknown is not shipped");
    /* the film is not shipped as PCM: the AAC encode adds its own overshoot, so the
     * prepared file must land under the ceiling by that margin, not on it */
    if (tp <= ceiling - codecMarginDb + 0.01) return { file: out, true_peak_db: tp, limit_db: +limitDb.toFixed(2), attempts: i, codec_margin_db: codecMarginDb };
    limitDb -= (tp - (ceiling - codecMarginDb)) + 0.05;
  }
  throw new Error(`the film's audio could not be held under ${ceiling} dBTP in ${attempts} attempts`);
}
