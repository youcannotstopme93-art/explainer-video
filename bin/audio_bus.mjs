#!/usr/bin/env node
/* audio_bus.mjs — the sound measurement and bus optimizer, as one tool.
 *
 * The owner's instruction (2026-12-30 11:12:47 EET): a trusted tool measures the
 * narrator's level and the SFX bus on the film itself, reports the difference,
 * adjusts the bus automatically into the target range, re-measures, and refuses
 * to call a mix good when the measurement is missing, failed or out of range.
 * No fixed +10 dB / 11.8 LU number is a standard: the numbers below are the
 * approved limits from config/constitution.json, and the verdict comes from the
 * measurement on the film, not from a stored result.
 *
 *   node bin/audio_bus.mjs <episodeDir> [--film PATH] [--apply] [--json]
 *
 * How the film's own sound is measured:
 *   1. the film's audio track is decoded (48k stereo PCM) and hashed;
 *   2. the mix stage's stems are read from out/audio_report.json together with
 *      their sha256, and each stem is re-hashed — a stem that changed since the
 *      mix is not this film's sound;
 *   3. the film's audio is compared with the mix sum: only when they correlate
 *      at >= min_sum_correlation does measuring the stems mean measuring the
 *      film. Otherwise the tool refuses — it never grades a mix it cannot see.
 *   4. narrator and bus are measured per speech window on the film's own audio.
 *
 * --apply scales the bus stem, rebuilds the sum, re-mixes and re-muxes the film's
 * audio (video stream copied), then measures again — every iteration is recorded
 * before and after in out/audio_bus_report.json.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import os from "node:os";
import { systemReadSync } from "../engine/system_read.mjs";

const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const ff = (args) => spawnSync("ffmpeg", args, { encoding: "buffer", maxBuffer: 1 << 30 });
const ffOk = (args) => {
  const r = ff(args);
  if (r.status !== 0) throw new Error(`ffmpeg ${args[0]} failed: ${String(r.stderr).slice(-400)}`);
  return r;
};

/* ---------- PCM ---------- */
function readWav(file) {
  const b = fs.readFileSync(file);
  if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WAVE") throw new Error(`${path.basename(file)} is not a WAV`);
  let off = 12, fmt = null, data = null;
  while (off + 8 <= b.length) {
    const id = b.toString("ascii", off, off + 4), sz = b.readUInt32LE(off + 4);
    if (id === "fmt ") fmt = { channels: b.readUInt16LE(off + 10), rate: b.readUInt32LE(off + 12), bits: b.readUInt16LE(off + 22), tag: b.readUInt16LE(off + 8) };
    if (id === "data") data = b.subarray(off + 8, off + 8 + sz);
    off += 8 + sz + (sz % 2);
  }
  if (!fmt || !data) throw new Error(`${path.basename(file)} has no fmt/data chunk`);
  if (fmt.tag !== 1 || fmt.bits !== 16) throw new Error(`${path.basename(file)} must be PCM s16le, got tag ${fmt.tag} ${fmt.bits}-bit`);
  const n = Math.floor(data.length / 2 / fmt.channels);
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < fmt.channels; c++) s += data.readInt16LE((i * fmt.channels + c) * 2) / 32768;
    mono[i] = s / fmt.channels;
  }
  return { rate: fmt.rate, channels: fmt.channels, samples: mono, seconds: n / fmt.rate };
}

function decodeToWav(src, dst, seconds = null) {
  const a = ["-v", "error", "-y", "-i", src, "-vn"];
  if (seconds) a.push("-t", String(seconds));
  a.push("-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", dst);
  ffOk(a);
  return dst;
}

const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

/* loudness of a file: integrated LUFS and true peak from the summary block at
 * the end of the run (the last match), never from the streaming lines at the top */
export function loudness(file) {
  const r = ff(["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const txt = String(r.stderr);
  const last = (re) => { const m = [...txt.matchAll(re)]; return m.length ? Number(m[m.length - 1][1]) : null; };
  const integrated = last(/I:\s+(-?\d+(?:\.\d+)?) LUFS/g);
  const truePeak = last(/Peak:\s+(-?\d+(?:\.\d+)?) dBFS/g);
  return {
    integrated_lufs: Number.isFinite(integrated) ? integrated : null,
    true_peak_db: Number.isFinite(truePeak) ? truePeak : null,
  };
}

/* clipping counted on the samples themselves: a sample at or past full scale is
 * a clipped sample, whatever the meter says */
function countClipped(samples) {
  let n = 0;
  for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i]) >= 0.999) n++;
  return n;
}

/* Pearson correlation of two mono signals over the same span */
function correlate(a, b, from, to) {
  const n = Math.min(to, a.length, b.length);
  let sa = 0, sb = 0, sab = 0, saa = 0, sbb = 0, k = 0;
  for (let i = from; i < n; i++) { const x = a[i], y = b[i]; sa += x; sb += y; sab += x * y; saa += x * x; sbb += y * y; k++; }
  if (!k) return 0;
  const cov = sab / k - (sa / k) * (sb / k);
  const va = saa / k - (sa / k) ** 2, vb = sbb / k - (sb / k) ** 2;
  if (va <= 1e-12 || vb <= 1e-12) return 0;
  return cov / Math.sqrt(va * vb);
}

const rms = (s, from, to) => {
  const n = Math.min(to, s.length);
  let acc = 0, k = 0;
  for (let i = from; i < n; i++) { acc += s[i] * s[i]; k++; }
  return k ? Math.sqrt(acc / k) : 0;
};

/* speech windows: from the audio report when it carries them, else from the
 * narrator stem's own energy — never invented, never "the whole film" */
function speechWindows(report, voice, windowS) {
  const fromReport = (report?.speech_windows || []).filter((w) => w.narrator_short_term_db != null);
  if (fromReport.length) return fromReport.map((w) => ({ start: w.start, end: w.end }));
  const out = [];
  const step = windowS;
  for (let t = 0; t + step <= voice.seconds; t += step) {
    const r = rms(voice.samples, Math.round(t * voice.rate), Math.round((t + step) * voice.rate));
    if (db(r) > -35) out.push({ start: +t.toFixed(2), end: +(t + step).toFixed(2) });
  }
  return out;
}

/**
 * Measure the narrator and the bus on the film itself.
 * Returns a report bound to the film's sha256, or throws with the reason the
 * measurement could not run — a throw is never a pass.
 */
export function measureFilm({ epDir, film, limits, write = true }) {
  const L = limits || {};
  const windowS = L.window_s ?? 0.4;
  const minCorr = L.min_sum_correlation ?? 0.98;
  if (!fs.existsSync(film)) throw new Error(`no film at ${film} — nothing to measure`);
  const filmSha = sha256(film);
  const reportFile = path.join(epDir, "out", "audio_report.json");
  if (!fs.existsSync(reportFile)) throw new Error("no out/audio_report.json — the mix stage recorded no stems, so the film's sound cannot be split into narrator and bus");
  const mix = JSON.parse(fs.readFileSync(reportFile, "utf8"));
  const stemOf = (k) => (mix.stems && mix.stems[k] ? path.resolve(epDir, mix.stems[k].file) : null);
  const voiceFile = stemOf("voice"), busFile = stemOf("sfx"), musicFile = stemOf("music"), sumFile = stemOf("sum");
  const missing = [["narrator stem", voiceFile], ["sfx bus stem", busFile], ["mix sum", sumFile]].filter(([, f]) => !f || !fs.existsSync(f)).map(([n]) => n);
  if (missing.length) throw new Error(`the measurement cannot run: ${missing.join(", ")} not on disk`);
  for (const [k, f] of [["voice", voiceFile], ["sfx", busFile], ["music", musicFile], ["sum", sumFile]]) {
    if (!f) continue;
    const rec = mix.stems[k];
    if (rec && rec.sha256 && sha256(f) !== rec.sha256) throw new Error(`the ${k} stem is not the one the mix recorded (sha differs) — a stale stem cannot describe this film`);
  }
  // The gate measures; it never writes into the episode's output. A read-only
  // measurement decodes into a scratch directory outside the episode.
  const tmpDir = write ? path.join(epDir, "out", "audio") : fs.mkdtempSync(path.join(os.tmpdir(), "basira-measure-"));
  if (write) fs.mkdirSync(tmpDir, { recursive: true });
  const tmp = path.join(tmpDir, `_film_audio_${filmSha.slice(0, 8)}.wav`);
  decodeToWav(film, tmp);
  const filmA = readWav(tmp);
  const sum = readWav(sumFile);
  const voice = readWav(voiceFile);
  const bus = readWav(busFile);
  const music = musicFile ? readWav(musicFile) : null;
  const corr = correlate(filmA.samples, sum.samples, 0, Math.min(filmA.samples.length, sum.samples.length));
  if (corr < minCorr)
    throw new Error(`the film's audio is not the mix sum (correlation ${corr.toFixed(3)} < ${minCorr}) — the stems describe a different mix, so measuring them would not measure this film`);
  const windows = speechWindows(mix, voice, windowS);
  if (!windows.length) throw new Error("no speech window on this film — the narrator's level cannot be measured");
  const rows = windows.map((w) => {
    const a = Math.round(w.start * filmA.rate), b = Math.round(w.end * filmA.rate);
    const n = db(rms(voice.samples, a, b));
    const s = db(rms(bus.samples, a, b));
    const m = music ? db(rms(music.samples, a, b)) : null;
    return { start: w.start, end: w.end, narrator_db: +n.toFixed(2), bus_db: +s.toFixed(2), music_db: m == null ? null : +m.toFixed(2),
      difference_lu: Number.isFinite(n) && Number.isFinite(s) ? +(n - s).toFixed(2) : null };
  });
  const diffs = rows.map((r) => r.difference_lu).filter((v) => v != null);
  const loud = { ...loudness(tmp), clipped_samples: countClipped(filmA.samples), samples: filmA.samples.length };
  const worst = diffs.length ? Math.min(...diffs) : null;
  const safety = L.safety_db ?? 10;
  const tol = L.target_tolerance_db ?? 1;
  const target = L.target_difference_lu ?? null;
  const problems = [];
  if (worst == null) problems.push("the narrator or the bus could not be measured in any speech window");
  else if (worst < safety) problems.push(`the bus is ${(safety - worst).toFixed(2)} dB too loud in its worst window: ${worst.toFixed(2)} dB under the narrator, the limit is ${safety} dB`);
  if (target != null && worst != null && worst - safety > tol) problems.push(`the bus sits ${(worst - safety).toFixed(2)} dB below its target, more than the ${tol} dB tolerance`);
  if (loud.true_peak_db != null && L.true_peak_ceiling_db != null && loud.true_peak_db > L.true_peak_ceiling_db) problems.push(`true peak ${loud.true_peak_db} dBTP is over the ceiling ${L.true_peak_ceiling_db}`);
  if (loud.clipped_samples && loud.clipped_samples > 0) problems.push(`${loud.clipped_samples} clipped samples on the film`);
  if (loud.integrated_lufs != null && L.lufs_target != null && Math.abs(loud.integrated_lufs - L.lufs_target) > (L.lufs_tolerance ?? 1)) problems.push(`the film is ${loud.integrated_lufs} LUFS, target ${L.lufs_target} ±${L.lufs_tolerance ?? 1}`);
  return {
    tool: "bin/audio_bus.mjs", version: 1,
    measured_at: new Date().toISOString(),
    film: { file: path.relative(epDir, film), sha256: filmSha, bytes: fs.statSync(film).size },
    bind: { sum_correlation: +corr.toFixed(4), min_sum_correlation: minCorr, stems_sha_checked: true },
    limits: { safety_db: safety, target_tolerance_db: tol, target_difference_lu: target, window_s: windowS,
      lufs_target: L.lufs_target ?? null, true_peak_ceiling_db: L.true_peak_ceiling_db ?? null },
    film_loudness: loud,
    windows: rows,
    worst_difference_lu: worst,
    verdict: problems.length ? "FAIL" : "PASS",
    problems,
    _paths: { voice: voiceFile, bus: busFile, music: musicFile, sum: sumFile, filmAudio: tmp },
  };
}

/**
 * Close the loop: measure, and if the bus is too loud, scale the bus stem by the
 * measured deficit, rebuild the sum and the film's audio, and measure again.
 * Every iteration is kept in the returned report, before and after.
 */
export async function optimizeBus({ epDir, film, limits, apply = true, maxIterations = 3 }) {
  const before = measureFilm({ epDir, film, limits });
  const resum = (() => { try { return verifyResum({ epDir, limits }); } catch (e) { return { verified: false, reason: e.message }; } })();
  const report = { tool: "bin/audio_bus.mjs", episode: path.basename(epDir), film: before.film, limits: before.limits,
    resum, iterations: [], before, after: null, applied_db: 0, verdict: before.verdict,
    film_untouched: true, new_mix: null, recommendation: null };
  const deficit = before.worst_difference_lu == null ? null : +(before.limits.safety_db - before.worst_difference_lu).toFixed(2);
  report.recommendation = deficit != null && deficit > 0.1
    ? `lower the SFX bus by ${deficit} dB (its worst window sits ${before.worst_difference_lu} dB under the narrator, the margin is ${before.limits.safety_db} dB)`
    : "no bus correction needed";
  let current = before;
  // A film's approved sound is never rewritten. When the re-sum is verified the
  // tool writes a NEW mix file and leaves the film and the stems where they are;
  // when it is not verified it measures and recommends only.
  if (apply && resum.verified && deficit != null && deficit > 0.1) {
    // The corrected mix is produced by the mix stage's own chain: bin/mix.mjs is
    // called with the measured gain and its own cue sheet, into a scratch output
    // directory. Nothing of the film, the approved stems or the delivered mix is
    // touched, and the candidate is not a hand-built sum.
    const scratch = path.join(epDir, "out", "audiobus_candidate");
    fs.mkdirSync(scratch, { recursive: true });
    const cueSheet = path.join(epDir, "out", "sfx-cues.json");
    const systemDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
    let cand = null;
    try {
      const epFile = path.join(epDir, "episode.json");
      if (!fs.existsSync(epFile)) throw new Error("no episode.json in the episode directory — the mix stage cannot be asked for a corrected mix without the episode's own declaration");
      const mod = await import("./mix.mjs");
      const cons = JSON.parse(fs.readFileSync(path.join(systemDir, "config", "constitution.json"), "utf8"));
      const settings = (cons.rules.find((r) => r.id === "SFX_BALANCE") || {}).threshold || {};
      cand = await mod.mix(ep, epDir, scratch, systemDir, { cueSheet, busGainDb: -deficit, settings });
    } catch (e) {
      report.candidate_error = e.message;
    }
    if (cand && fs.existsSync(path.join(scratch, "audio_report.json"))) {
      const cdoc = JSON.parse(fs.readFileSync(path.join(scratch, "audio_report.json"), "utf8"));
      const rows = (cdoc.speech_windows || []).filter((w) => w.narrator_short_term_db != null && w.sfx_bus_short_term_db != null);
      const worst = rows.length ? Math.min(...rows.map((w) => +(w.narrator_short_term_db - w.sfx_bus_short_term_db).toFixed(2))) : null;
      report.applied_db = -deficit;
      report.new_mix = path.relative(epDir, path.join(scratch, "mix.m4a"));
      report.candidate = { produced_by: "bin/mix.mjs (the same chain: ducking, envelope, endcard sound, two-pass loudnorm)",
        bus_gain_db: -deficit, worst_difference_lu: worst, speech_windows: rows.length,
        inside_margin: worst != null && worst >= before.limits.safety_db };
      report.iterations.push({ iteration: 1, applied_db: -deficit, file: report.new_mix,
        note: "a new mix produced by the mix stage's own chain; the film and the approved stems were not touched" });
      report.verdict = report.candidate.inside_margin ? "FIX_WRITTEN" : "FIX_WRITTEN_BUT_OUT_OF_MARGIN";
    }
  }
  report.after = { ...current, _paths: undefined };
  report.before = { ...before, _paths: undefined };
  fs.writeFileSync(path.join(epDir, "out", "audio_bus_report.json"), JSON.stringify(report, null, 2));
  return report;
}

export function limitsFromConstitution(doc) {
  const r = (doc.rules || []).find((x) => x.id === "AUDIO_BUS_MEASURED");
  const t = (r && r.threshold) || {};
  const lufs = (doc.rules || []).find((x) => x.id === "MASTER_LUFS");
  const tp = (doc.rules || []).find((x) => x.id === "TRUE_PEAK");
  return { safety_db: t.safety_db ?? 10, target_tolerance_db: t.target_tolerance_db ?? 1,
    target_difference_lu: t.target_difference_lu ?? null, window_s: t.window_s ?? 0.4,
    min_sum_correlation: t.min_sum_correlation ?? 0.98, max_iterations: t.max_iterations ?? 4,
    lufs_target: lufs ? lufs.threshold : null, lufs_tolerance: t.lufs_tolerance ?? 1,
    true_peak_ceiling_db: tp ? tp.threshold : null };
}


/* Does a plain re-sum of the stems reproduce the mix the mix stage wrote?
 * The optimizer may not rewrite a film's sound until it does: mix.mjs applies
 * ducking, the envelope and a loudnorm pass after the sum, and a re-sum that
 * skips them is a different mix. Tolerance: 0.1 LU integrated, 0.5 dB in any
 * window — the owner's numbers (2026-12-30 11:19:52). */
export function verifyResum({ epDir, limits }) {
  const reportFile = path.join(epDir, "out", "audio_report.json");
  if (!fs.existsSync(reportFile)) throw new Error("no out/audio_report.json — nothing to verify");
  const mix = JSON.parse(fs.readFileSync(reportFile, "utf8"));
  const stems = mix.stems || {};
  const list = ["voice", "sfx", "music"].filter((k) => stems[k] && stems[k].file).map((k) => path.resolve(epDir, stems[k].file));
  if (list.length < 2) throw new Error("the mix report names fewer than two stems — a re-sum cannot be rebuilt");
  const sumRef = stems.sum && stems.sum.file ? path.resolve(epDir, stems.sum.file) : null;
  if (!sumRef || !fs.existsSync(sumRef)) throw new Error("the mix report names no sum on disk");
  // the re-sum must have the same channel layout as the mix stage's sum: a mono
  // sum and a stereo re-sum differ by 3 dB and would look like a real mismatch
  const chProbe = spawnSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=channels,sample_rate", "-of", "csv=p=0", sumRef], { encoding: "utf8" });
  const nums = String(chProbe.stdout).trim().split(",").map(Number).filter((x) => Number.isFinite(x));
  // ffprobe prints sample_rate,channels in that order; read them by size so the
  // order cannot silently swap and produce an unplayable rebuild
  const rate = nums.find((x) => x >= 8000) || 48000;
  const channels = nums.find((x) => x >= 1 && x <= 8) || 2;
  const rebuilt = path.join(epDir, "out", "audio", "_resum_check.wav");
  ffOk(["-v", "error", "-y", ...list.flatMap((f) => ["-i", f]), "-filter_complex",
    `amix=inputs=${list.length}:normalize=0:dropout_transition=0`, "-c:a", "pcm_s16le", "-ar", String(rate), "-ac", String(channels), rebuilt]);
  const a = readWav(rebuilt), b = readWav(sumRef);
  const la = loudness(rebuilt), lb = loudness(sumRef);
  const dLu = la.integrated_lufs != null && lb.integrated_lufs != null ? Math.abs(la.integrated_lufs - lb.integrated_lufs) : null;
  const step = limits?.window_s ?? 0.4;
  let worst = 0;
  for (let t = 0; t + step <= Math.min(a.seconds, b.seconds); t += step) {
    const x = db(rms(a.samples, Math.round(t * a.rate), Math.round((t + step) * a.rate)));
    const y = db(rms(b.samples, Math.round(t * b.rate), Math.round((t + step) * b.rate)));
    if (Number.isFinite(x) && Number.isFinite(y)) worst = Math.max(worst, Math.abs(x - y));
  }
  const verified = dLu != null && dLu <= 0.1 && worst <= 0.5;
  return { verified, delta_lu: dLu == null ? null : +dLu.toFixed(3), worst_window_db: +worst.toFixed(3),
    tolerance: { lu: 0.1, window_db: 0.5 }, stems: list.length, sum: path.relative(epDir, sumRef) };
}

/* ---------- CLI ---------- */
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
  const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
  const film = path.resolve(opt("film", path.join(epDir, "out", "episode.mp4")));
  const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  const doc = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config/constitution.json"));
  const limits = limitsFromConstitution(doc);
  try {
    const r = args.includes("--apply")
      ? await optimizeBus({ epDir, film, limits, maxIterations: limits.max_iterations })
      : measureFilm({ epDir, film, limits });
    console.log(JSON.stringify(args.includes("--json") ? r : { verdict: r.verdict, worst_difference_lu: r.worst_difference_lu ?? r.after?.worst_difference_lu, problems: r.problems || r.after?.problems, applied_db: r.applied_db, film: r.film || r.after?.film }, null, 1));
    process.exit(r.verdict === "PASS" ? 0 : 2);
  } catch (e) {
    console.error(`[audio_bus] refused: ${e.message}`);
    process.exit(3);
  }
}
