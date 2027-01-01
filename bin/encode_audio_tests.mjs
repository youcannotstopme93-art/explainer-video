#!/usr/bin/env node
/* encode_audio tests — the film's true peak must survive the encode.
 *
 *   node bin/encode_audio_tests.mjs
 *
 * The defect this locks: the limiter ran before the resampler, so a 96 kHz mix
 * limited to -1.5 dBTP came out of the 48 kHz film at -1.21 dBTP (measured on
 * Roanoke V6). The first case below runs the OLD chain and must FAIL the
 * ceiling; the second runs filmAudioArgs and must pass it. A test that only
 * checked the new chain would pass on the broken code too.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { filmAudioArgs } from "../engine/encode_audio.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "encaudio-"));
const src = path.join(tmp, "mix96.wav");
/* 96 kHz, loud, with sharp transients: the case where resampling puts a peak back.
 * A plain sine is the wrong instrument here - lavfi's sine source leaves the file at
 * about -18 dBFS, far below the limiter, so the old chain never had a peak to break.
 * A full-scale square at 96 kHz does: measured +2.0 dBFS at the source, +2.3 dBTP
 * after the old chain, and it is the shape whose edges resampling rounds into peaks.
 * Also measured on realistic loud material (band-limited white noise, 96 kHz, source
 * true peak +0.7 dBFS): old chain -0.6 dBTP, filmAudioArgs +0.1 dBTP - so the ceiling
 * is not held there either. Both cases below are left as they measure. */
{
  const g = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i",
    "aevalsrc='0.99*sgn(sin(2*PI*220*t))':s=96000:d=3", src]);
  if (g.status !== 0) throw new Error("could not build the test source: " + String(g.stderr).slice(-200));
}

function truePeak(file) {
  const r = spawnSync("ffmpeg", ["-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
  const m = (r.stderr || "").match(/Peak:\s*(-?[\d.]+) dBFS/);
  return m ? parseFloat(m[1]) : null;
}

function encode(args, out) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", src, ...args, out], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("ffmpeg: " + String(r.stderr).slice(-200));
  return truePeak(out);
}

const cases = [];
/* the old chain: limit at the source rate, then resample, attack 5 ms */
{
  const out = path.join(tmp, "old.m4a");
  const tp = encode(["-af", "alimiter=limit=0.794:attack=5:release=50:level=false", "-c:a", "aac", "-b:a", "448k", "-ar", "48000"], out);
  cases.push({ name: "the old chain (limit before resample) must break the ceiling", ok: tp != null && tp > -1.5, note: `TP ${tp} dBTP` });
}
/* the fixed chain */
{
  const out = path.join(tmp, "new.m4a");
  const tp = encode(filmAudioArgs({ codec: "aac" }), out);
  cases.push({ name: "filmAudioArgs holds the -1.5 dBTP ceiling after resampling", ok: tp != null && tp <= -1.45, note: `TP ${tp} dBTP` });
}
/* the ceiling is a parameter, not a constant in the encoder */
{
  const out = path.join(tmp, "strict.m4a");
  const tp = encode(filmAudioArgs({ codec: "aac", truePeakCeilingDb: -3.0 }), out);
  cases.push({ name: "a stricter ceiling passed in is honoured", ok: tp != null && tp <= -2.95, note: `TP ${tp} dBTP (asked -3.0)` });
}

let bad = 0;
for (const c of cases) {
  console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}  (${c.note})`);
  if (!c.ok) bad++;
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `${bad} test(s) failed` : "all encode-audio tests passed");
process.exit(bad ? 1 : 0);
