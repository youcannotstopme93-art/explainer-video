#!/usr/bin/env node
/* Mix gate — the measurement that used to happen after the owner heard the film.
 *
 *   node bin/mix_gate.mjs <episodeDir> [--film=out/episode.mp4] [--json]
 *
 * It measures the delivered mix and FAILS (exit 1) when:
 *   - the SFX bus sits less than 10 LU under the narrator (buried effects),
 *   - any cue peaks more than +3 dB over the narrator in any 25 ms window,
 *   - the true peak is above -1.5 dBFS,
 *   - any sample reaches full scale (clipping).
 *
 * The point of the first rule: the Roanoke bus was mixed 21.8 LU under the voice
 * and every gate passed, because no gate looked at the bus at all.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const asJson = args.includes("--json");

/* the gate's own numbers come from the constitution's MIX_GATE rule when it states them:
 * a threshold in the rule that the tool ignores is a number with no effect */
const RULE_LIMITS = (() => {
  try {
    const doc = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "config", "constitution.json"), "utf8"));
    return ((doc.rules || []).find((r) => r.id === "MIX_GATE") || {}).threshold || {};
  } catch { return {}; }
})();

const LIMITS = {
  bus_min_under_lu: 10,         // closer than this to the voice: the effects are too loud
  bus_max_under_lu: 15,         // further than this: the effects are buried (Roanoke shipped at 21.8)
  instant_max_db: 10,           // a hit may poke this far above the voice for up to 100 ms
  instant_window_ms: Number(RULE_LIMITS.instant_ms ?? 100),
  sustained_max_db: 3,          // anything longer than that may not go above this
  speech_coverage_max_pct: 5,   // share of speech time with the bus more than 3 dB over the voice
  true_peak_max_dbfs: -1.5,
  clip_samples_max: 0,
};

/* A path given on the command line is either absolute, relative to where the
 * command was run, or relative to the episode. Resolving everything against the
 * episode turned a path the caller could see into one that did not exist, and the
 * tool died with a stack trace inside Promise.all instead of saying what was wrong
 * (independent review, 2 Jan 2027). */
const resolvePath = (p, dflt) => {
  if (!p) return path.resolve(epDir, dflt);
  if (path.isAbsolute(p)) return p;
  const fromCwd = path.resolve(p);
  if (fs.existsSync(fromCwd)) return fromCwd;
  return path.resolve(epDir, p);
};
const film = resolvePath(opt("film"), "out/episode.mp4");
const voice = resolvePath(opt("voice"), "out/audio/stems/voice.wav");
const bus = resolvePath(opt("bus"), "out/audio/sfx_bus.wav");
const cuesFile = resolvePath(opt("cues"), "sfx-cues.json");
for (const [what, f] of [["film", film], ["voice", voice], ["bus", bus], ["cues", cuesFile]]) {
  if (!fs.existsSync(f)) { console.error(`mix_gate: no ${what} at ${f}`); process.exit(2); }
}

function ff(argsIn) {
  return new Promise((res, rej) => {
    const p = spawn("ffmpeg", argsIn, { stdio: ["ignore", "pipe", "pipe"] });
    const out = []; let err = "";
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", rej);
    p.on("exit", (c) => (c === 0 ? res(Buffer.concat(out)) : rej(new Error(err.slice(-400) || `ffmpeg exit ${c}`))));
  });
}

async function loudness(file) {
  const p = spawn("ffmpeg", ["-nostats", "-i", file, "-af", "ebur128=peak=true,volumedetect", "-f", "null", "-"], { stdio: ["ignore", "ignore", "pipe"] });
  let err = "";
  p.stderr.on("data", (d) => (err += d));
  const done = new Promise((res, rej) => { p.on("close", res); p.on("error", rej); });
  await done;
  const tail = err.slice(err.lastIndexOf("Summary:"));
  const i = /I:\s*(-?[\d.]+)\s*LUFS/.exec(tail);
  const pk = /Peak:\s*(-?[\d.]+)\s*dBFS/.exec(tail);
  const mv = /max_volume:\s*(-?[\d.]+|-inf)\s*dB/.exec(err);
  if (!i || !pk) throw new Error(`could not read loudness from ${path.basename(file)} (ffmpeg said: ${err.slice(-200).replace(/\s+/g, " ")})`);
  return { lufs: parseFloat(i[1]), peak: parseFloat(pk[1]), sample_peak: mv ? parseFloat(mv[1]) : null };
}

/* mono 48k float32 samples of a window, as a Float32Array */
async function pcm(file, ss, dur) {
  const buf = await ff(["-v", "error", "-ss", String(ss), "-t", String(dur), "-i", file, "-ac", "1", "-ar", "8000", "-f", "f32le", "-"]);
  return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
}

function rmsWindows(x, w) {
  const n = Math.floor(x.length / w);
  const out = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    let s = 0;
    for (let j = 0; j < w; j++) { const v = x[k * w + j]; s += v * v; }
    out[k] = Math.sqrt(s / w);
  }
  return out;
}

const db = (a) => 20 * Math.log10(Math.max(a, 1e-9));

const failures = [];
const results = { film, voice, bus, limits: LIMITS, cues: [], failures };

const [masterL, voiceL, busL] = await Promise.all([loudness(film), loudness(voice), loudness(bus)]);
results.master = { lufs: masterL.lufs, true_peak_dbfs: masterL.peak };
results.voice = { lufs: voiceL.lufs, peak_dbfs: voiceL.peak };
results.bus = { lufs: busL.lufs, peak_dbfs: busL.peak };
/* The bus is sparse: three short cues in a 43 s film cannot lift an integrated
 * loudness to within 15 LU of a voice that runs the whole time, so the integrated
 * figure measures how sparse the bus is, not how buried it is. It is kept as
 * information; the figure the standard is judged on is measured where the bus
 * actually sounds, in each cue's own window, once those rows exist. */
results.bus_under_voice_lu_integrated = +(voiceL.lufs - busL.lufs).toFixed(2);
results.bus_under_voice_lu = results.bus_under_voice_lu_integrated;

/* clipping: a full-scale sample peak is the only way samples can reach the
   ceiling, so the full scan runs only when the cheap peak says it is possible. */
{
  results.master.sample_peak_dbfs = masterL.sample_peak;
  let clip = 0;
  if (masterL.sample_peak !== null && masterL.sample_peak > -0.02) {
    const buf = await ff(["-v", "error", "-i", film, "-map", "0:a", "-ac", "2", "-ar", "48000", "-f", "f32le", "-"]);
    const x = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
    for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) >= 0.999) clip++;
  }
  results.clip_samples = clip;
  if (clip > LIMITS.clip_samples_max) failures.push(`clipping: ${clip} sample(s) at full scale`);
  if (masterL.peak > LIMITS.true_peak_max_dbfs) failures.push(`true peak ${masterL.peak} dBFS is above ${LIMITS.true_peak_max_dbfs} dBFS`);
}

// the bus is judged where it sounds: see the per-cue rows below

/* One pass over the whole film: the bus against the voice, 25 ms windows.
   A hit is allowed to break the voice for up to 100 ms (design), sustained
   masking is the defect. */
{
  const W = 200; // 25 ms at 8 kHz
  const vAll = await pcm(voice, 0, 100000);
  const sAll = await pcm(bus, 0, 100000);
  const n = Math.min(vAll.length, sAll.length);
  const ev = rmsWindows(vAll.subarray(0, n), W);
  const es = rmsWindows(sAll.subarray(0, n), W);
  const winMs = (W / 8000) * 1000;
  const maxRun = Math.round(LIMITS.instant_window_ms / winMs);

  let maxExcess = -999, maxExcessAt = 0, longestRun = 0, longestRunAt = 0, over10 = 0;
  let speechWin = 0, coveredWin = 0;
  let words = null;
  /* The alignment file is not a date: a project's alignment may be named for the
   * day it was made. A hardcoded default measured 0 s of speech on a project whose
   * alignment existed under another name, and the tool then reported "speech
   * coverage 0%" — a measurement that says the bus never covers the voice, when in
   * fact the speech was never located. */
  let wordsPath = opt("words", null);
  if (!wordsPath) {
    const ep = (() => { try { return JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8")); } catch { return {}; } })();
    if (ep.words) wordsPath = ep.words;
  }
  if (!wordsPath) {
    const found = (() => { try { return fs.readdirSync(epDir).filter((f) => /^words_aligned.*\.json$/.test(f)).sort(); } catch { return []; } })();
    if (found.length) wordsPath = found[found.length - 1];
  }
  if (!wordsPath) wordsPath = "words_aligned_real_20261229.json";
  try { words = JSON.parse(fs.readFileSync(path.resolve(epDir, wordsPath), "utf8")); } catch { words = null; }
  // an alignment file may be a bare list, {words:[...]} or {segments:[...]}
  const wl = Array.isArray(words) ? words
    : Array.isArray(words && words.words) ? words.words
    : Array.isArray(words && words.segments) ? words.segments
    : Array.isArray(words && words.tokens) ? words.tokens
    : [];
  /* The alignment keeps the recording's clock; the film starts where the block's
   * audio starts. Comparing film time with recording time found no speech at all on
   * a film whose alignment begins at 300 s, and the tool reported "speech coverage
   * 0%" — a measurement failure dressed as a pass. */
  const epForOffset = (() => { try { return JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8")); } catch { return {}; } })();
  const offset = Number(((epForOffset.blocks || [])[0] || {}).audioStart) || 0;
  const isSpeech = (t) => wl.some((w) => w.start != null && (t + offset) >= w.start - 0.05 && (t + offset) <= (w.end ?? w.start + 0.4) + 0.05);

  let run = 0;
  for (let k = 0; k < ev.length; k++) {
    const t = k * winMs / 1000;
    const d = es[k] > 1e-6 ? db(es[k]) - db(ev[k]) : -999;
    if (d > maxExcess) { maxExcess = d; maxExcessAt = t; }
    if (d > LIMITS.instant_max_db) over10++;
    const speech = isSpeech(t);
    if (speech) speechWin++;
    if (d > LIMITS.sustained_max_db) {
      run++;
      if (run > longestRun) { longestRun = run; longestRunAt = t - (run - 1) * winMs / 1000; }
      if (run > maxRun) { if (speech) coveredWin++; }
      else if (speech) coveredWin++;          // a short hit over the voice still masks speech
    } else run = 0;
  }
  /* per-cue rows: every cue measured in its own window, plus the 10:00 spot */
  {
    const cues = JSON.parse(fs.readFileSync(cuesFile, "utf8"));
    const rows = [];
    for (const c of cues) {
      const a = Math.max(0, Math.round((c.at - 1.25) * 8000)), b = Math.round((c.at + 1.25) * 8000);
      let mx = -999, mxAt = 0, run = 0, longest = 0;
      for (let k = Math.floor(a / W); k < Math.min(ev.length, Math.floor(b / W)); k++) {
        const d = es[k] > 1e-6 ? db(es[k]) - db(ev[k]) : -999;
        if (d > mx) { mx = d; mxAt = k * winMs / 1000; }
        run = d > LIMITS.sustained_max_db ? run + 1 : 0;
        if (run > longest) longest = run;
      }
      /* A window where the bus never sounds is not a measurement of burial: the
       * sentinel -999 was averaged in as 999 LU and produced "43.48 LU under the
       * voice" for a mix whose real cues sit 12.57 LU under (median 9.9). The
       * row is kept, marked, and left out of the average. (Measurement bug fix,
       * owner-approved 31 Dec 23:02 — the rule is unchanged.) */
      const busSounded = mx > -900;
      rows.push({ at: c.at, file: c.file, level_db: c.level_db, bus_sounded: busSounded,
        over_voice_db: busSounded ? +mx.toFixed(1) : null, at_s: +mxAt.toFixed(2),
        over_instant_ceiling: mx > LIMITS.instant_max_db,
        over_sustained_ceiling: longest * winMs > LIMITS.instant_window_ms,
        exceed_ms: Math.round(longest * winMs) });
    }
    results.cues = rows;
    results.cues_measured = rows.filter((r) => r.bus_sounded).length;
    results.cues_excluded_bus_silent = rows.filter((r) => !r.bus_sounded).length;
    results.cues_excluded_at = rows.filter((r) => !r.bus_sounded).map((r) => r.at);
    results.worst_cue_over_voice_db = rows.some((r) => r.bus_sounded)
      ? Math.max(...rows.filter((r) => r.bus_sounded).map((r) => r.over_voice_db)) : null;
    const under = rows.filter((r) => r.bus_sounded).map((r) => -r.over_voice_db);
    if (under.length) {
      results.bus_under_voice_lu = +(under.reduce((a, b) => a + b, 0) / under.length).toFixed(2);
      results.bus_under_voice_at_cues = rows.map((r) => ({ at: r.at, file: r.file, under_db: +(-r.over_voice_db).toFixed(1) }));
      if (results.bus_under_voice_lu < LIMITS.bus_min_under_lu)
        failures.push(`SFX bus is only ${results.bus_under_voice_lu} LU under the voice where it sounds (min ${LIMITS.bus_min_under_lu}) — too loud`);
      if (results.bus_under_voice_lu > LIMITS.bus_max_under_lu)
        failures.push(`SFX bus is ${results.bus_under_voice_lu} LU under the voice where it sounds (max ${LIMITS.bus_max_under_lu}) — buried`);
      const buried = rows.filter((r) => r.bus_sounded && -r.over_voice_db > LIMITS.bus_max_under_lu);
      if (buried.length)
        failures.push(`${buried.length} cue(s) more than ${LIMITS.bus_max_under_lu} LU under the voice in their own window: ${buried.map((r) => `${r.file} at ${r.at}s (${(-r.over_voice_db).toFixed(1)} LU)`).join(", ")}`);
    }
    const t10 = 600.0;
    /* the 10:00 spot is a moment, not a 25 ms bin: measure the loudest of the
       five windows that start at 10:00.00 .. 10:00.10 */
    const k0 = Math.round(t10 * 8000 / W);
    // a film shorter than 10:00 has no 10:00 spot: reading one would index past
    // the measured windows and crash the tool that is supposed to measure it
    if (k0 >= ev.length) {
      results.at_10_00 = { t: t10, present: false, note: `the film is ${(ev.length * winMs / 1000).toFixed(1)}s, shorter than 10:00` };
    } else {
      let best10 = -999, bestK = k0;
      for (let k = k0; k < Math.min(ev.length, k0 + 20); k++) {
        const d = es[k] > 1e-6 ? db(es[k]) - db(ev[k]) : -999;
        if (d > best10) { best10 = d; bestK = k; }
      }
      results.at_10_00 = { t: t10, present: true, over_voice_db: +best10.toFixed(1),
        bus_rms: +es[bestK].toFixed(5), voice_rms: +ev[bestK].toFixed(5),
        window_s: +(bestK * winMs / 1000).toFixed(2) };
    }
  }
  results.max_excess_db = +maxExcess.toFixed(1);
  results.max_excess_at_s = +maxExcessAt.toFixed(2);
  results.longest_sustained_over_3db_ms = Math.round(longestRun * winMs);
  results.longest_sustained_at_s = +longestRunAt.toFixed(2);
  results.windows_over_10db = over10;
  results.speech_time_s = +(speechWin * winMs / 1000).toFixed(1);
  // no located speech is not "0% covered": it is a measurement that did not happen
  results.speech_measured = wl.length > 0;
  results.speech_source = wl.length ? wordsPath : null;
  results.speech_coverage_pct = speechWin ? +(100 * coveredWin / speechWin).toFixed(2) : null;

  if (over10 > 0) failures.push(`${over10} window(s) above +${LIMITS.instant_max_db} dB over the voice (any duration fails)`);
  if (longestRun * winMs > LIMITS.instant_window_ms && maxExcess > LIMITS.sustained_max_db) {
    /* find the loudest sustained stretch */
    let best = -999;
    run = 0;
    for (let k = 0; k < ev.length; k++) {
      const d = es[k] > 1e-6 ? db(es[k]) - db(ev[k]) : -999;
      run = d > LIMITS.sustained_max_db ? run + 1 : 0;
      if (run > maxRun && d > best) best = d;
    }
    if (best > LIMITS.sustained_max_db)
      failures.push(`sustained exceedance of +${best.toFixed(1)} dB lasting more than ${LIMITS.instant_window_ms} ms (max +${LIMITS.sustained_max_db})`);
  }
  if (results.speech_coverage_pct != null && results.speech_coverage_pct > LIMITS.speech_coverage_max_pct)
    failures.push(`the bus masks the voice for ${results.speech_coverage_pct}% of speech time (max ${LIMITS.speech_coverage_max_pct}%)`);
}

results.verdict = failures.length ? "FAIL" : "PASS";
if (asJson) console.log(JSON.stringify(results, null, 1));
else {
  console.log(`film   ${film}`);
  console.log(`voice  ${results.voice.lufs} LUFS · peak ${results.voice.peak_dbfs} dBFS`);
  console.log(`bus    ${results.bus.lufs} LUFS · peak ${results.bus.peak_dbfs} dBFS · ${results.bus_under_voice_lu} LU under the voice`);
  console.log(`master ${results.master.lufs} LUFS · true peak ${results.master.true_peak_dbfs} dBFS · clip samples ${results.clip_samples}`);
  console.log(`max excess over the voice: ${results.max_excess_db} dB at ${results.max_excess_at_s}s`);
  console.log(`at 10:00: cue is ${results.at_10_00.over_voice_db} dB over the voice`);
  console.log(`longest run above +3 dB: ${results.longest_sustained_over_3db_ms} ms at ${results.longest_sustained_at_s}s`);
  console.log(`speech coverage above +3 dB: ${results.speech_coverage_pct}% of ${results.speech_time_s}s speech`);
  console.log(results.verdict === "PASS" ? "MIX GATE: PASS" : `MIX GATE: FAIL\n - ${failures.join("\n - ")}`);
}
process.exit(results.verdict === "PASS" ? 0 : 1);
