#!/usr/bin/env node
/* encode_audio tests — the film's true peak must survive the encode.
 *
 *   node bin/encode_audio_tests.mjs
 *
 * The defect this locks: the limiter ran before the resampler, so a 96 kHz mix
 * limited to -1.5 dBTP came out of the 48 kHz film at -1.21 dBTP (measured on
 * Roanoke V6). The first case below runs the OLD chain and must FAIL the
 * ceiling; the rest run the film's real path — prepareFilmAudio (4x oversample,
 * limit, back to 48 kHz, measure the file that was written, correct until under)
 * and then filmAudioArgs, the AAC encode that ships — and must hold it. A test
 * that only checked the new chain would pass on the broken code too.
 *
 * The instrument matters as much as the chain: lavfi's `sine` source leaves a
 * file at about -18 dBFS, so a sine never reaches the limiter and both chains
 * "passed" a ceiling they never touched. The sources here are a full-scale
 * 96 kHz square (sample peak +2.0 dBFS, the shape resampling rounds into peaks)
 * and band-limited loud noise (source true peak +0.7 dBTP). Measured on both.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { filmAudioArgs, prepareFilmAudio, truePeakOf } from "../engine/encode_audio.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "encaudio-"));
const run = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8" });

function source(name, lavfi, filter) {
  const out = path.join(tmp, `${name}.wav`);
  const args = ["-v", "error", "-y", "-f", "lavfi", "-i", lavfi];
  if (filter) args.push("-af", filter);
  args.push("-c:a", "pcm_f32le", out);
  const r = run("ffmpeg", args);
  if (r.status !== 0) throw new Error(`could not build the ${name} source: ${String(r.stderr).slice(-200)}`);
  return out;
}

const SOURCES = {
  square: source("square", "aevalsrc='0.99*sgn(sin(2*PI*220*t))':s=96000:d=3"),
  noise: source("noise", "anoisesrc=color=white:amplitude=0.99:duration=3:sample_rate=96000", "lowpass=f=19000"),
};

const cases = [];
const add = (name, ok, note) => cases.push({ name, ok, note });

/* the old chain: limit at the source rate, then resample, attack 5 ms */
{
  const out = path.join(tmp, "old.m4a");
  const r = run("ffmpeg", ["-v", "error", "-y", "-i", SOURCES.square,
    "-af", "alimiter=limit=0.794:attack=5:release=50:level=false",
    "-c:a", "aac", "-b:a", "448k", "-ar", "48000", out]);
  const tp = r.status === 0 ? truePeakOf(run, out) : null;
  add("the old chain (limit before resample) must break the ceiling", tp != null && tp > -1.5, `TP ${tp} dBTP`);
}

/* the film's real path, on both materials */
for (const [name, src] of Object.entries(SOURCES)) {
  try {
    const prep = prepareFilmAudio({ run, input: src, out: path.join(tmp, `${name}_prep.wav`) });
    const out = path.join(tmp, `${name}.m4a`);
    const r = run("ffmpeg", ["-v", "error", "-y", "-i", prep.file, ...filmAudioArgs({ codec: "aac" }), out]);
    if (r.status !== 0) throw new Error(String(r.stderr).slice(-200));
    const tp = truePeakOf(run, out);
    add(`the film's path holds the -1.5 dBTP ceiling on ${name}`, tp != null && tp <= -1.45,
      `prepared ${prep.true_peak_db} dBTP · encoded ${tp} dBTP`);
  } catch (e) {
    add(`the film's path holds the -1.5 dBTP ceiling on ${name}`, false, e.message);
  }
}

/* the ceiling is a parameter, not a constant in the encoder */
try {
  const prep = prepareFilmAudio({ run, input: SOURCES.noise, out: path.join(tmp, "strict_prep.wav"), ceilingDb: -3.0 });
  const out = path.join(tmp, "strict.m4a");
  const r = run("ffmpeg", ["-v", "error", "-y", "-i", prep.file, ...filmAudioArgs({ codec: "aac", truePeakCeilingDb: -3.0 }), out]);
  const tp = r.status === 0 ? truePeakOf(run, out) : null;
  add("a stricter ceiling passed in is honoured", tp != null && tp <= -2.95, `TP ${tp} dBTP (asked -3.0)`);
} catch (e) {
  add("a stricter ceiling passed in is honoured", false, e.message);
}

let bad = 0;
for (const c of cases) {
  console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}  (${c.note})`);
  if (!c.ok) bad++;
}
console.log(bad ? `${bad} test(s) failed` : "ENCODE AUDIO TESTS PASS: every case measures the file that ships");
process.exit(bad ? 1 : 0);
