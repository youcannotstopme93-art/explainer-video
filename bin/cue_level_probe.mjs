/* One cue, measured against the narrator by subtraction, not by the mix gate.
 *
 * The film's audio is the approved narrator+music bed with the SFX added on
 * top (mix.m4a). So the cue's own level in a window can be recovered: take the
 * same window from the approved audio and from the film, remove the film's
 * global gain (read from a voice-only window), and what is left is the cue.
 *
 *   residual_dB = 10*log10(10^(mix/10) - 10^((voice+gain)/10))
 *   under_voice = (voice + gain) - residual
 *
 * Usage: node bin/cue_level_probe.mjs <approvedAudio> <filmAudio> <cueAt> <voiceAt> [seconds]
 */
import { spawnSync } from "node:child_process";

const [approved, film, cueAt, voiceAt, secs = "1.5"] = process.argv.slice(2);
const rms = (file, at, t) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-ss", String(at), "-t", String(t), "-i", file,
    "-af", "astats=metadata=1:reset=0", "-f", "null", "-"], { encoding: "utf8" });
  const m = String(r.stderr).match(/RMS level dB:\s*(-?[0-9.]+)/);
  return m ? Number(m[1]) : null;
};
const db = (x) => Math.pow(10, x / 10);
const out = (x) => 10 * Math.log10(x);

const vA = rms(approved, voiceAt, secs), vF = rms(film, voiceAt, secs);
const cA = rms(approved, cueAt, secs), cF = rms(film, cueAt, secs);
if ([vA, vF, cA, cF].some((x) => x == null)) { console.log(JSON.stringify({ error: "rms failed" })); process.exit(1); }
const gain = vF - vA;                       // the film's own gain over the approved audio
const voiceInCueWindow = cA + gain;         // what the narrator would be there, in the film
const cuePower = db(cF) - db(voiceInCueWindow);
const residual = cuePower > 0 ? out(cuePower) : null;
const result = {
  cue_at: Number(cueAt), voice_ref_at: Number(voiceAt), seconds: Number(secs),
  approved_voice_ref_dB: vA, film_voice_ref_dB: vF, film_gain_dB: +gain.toFixed(2),
  approved_cue_window_dB: cA, film_cue_window_dB: cF,
  voice_in_cue_window_dB: +voiceInCueWindow.toFixed(2),
  cue_residual_dB: residual == null ? null : +residual.toFixed(2),
  cue_under_voice_dB: residual == null ? "> 20 (below the measurement floor)" : +(voiceInCueWindow - residual).toFixed(2),
};
console.log(JSON.stringify(result, null, 1));
