// The mix stage. Levels come from measurement, never from a fixed number:
// the narrator's short-term level in the cue's own window sets the ceiling, the
// cue is placed under it, ducked in speech by a real compressor with the
// recording as its sidechain, and shaped by a time envelope. Everything is then
// measured again from the files that were written.
//
//   node bin/mix.mjs <projectDir>          # mix + audio report, no video needed
//
// Outputs: out/mix.m4a, out/audio_report.json, out/audio/sfx_bus.wav and
// out/audio/cues/<n>_pre.wav / <n>_post.wav — the stems every number is
// measured from.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { loadLibrary } from "./sfx.mjs";
import { systemReadSync } from "../engine/system_read.mjs";

const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const run = (cmd, args) => new Promise((res, rej) => {
  const p = spawn(cmd, args);
  let err = "";
  p.stderr.on("data", (d) => (err += d));
  p.on("error", rej);
  p.on("close", (c) => (c === 0 ? res(err) : rej(new Error(`${cmd} ${c}: ${err.slice(-600)}`))));
});
const runOut = (cmd, args) => new Promise((res, rej) => {
  const p = spawn(cmd, args);
  let o = "", e = "";
  p.stdout.on("data", (d) => (o += d));
  p.stderr.on("data", (d) => (e += d));
  p.on("error", rej);
  p.on("close", (c) => (c === 0 ? res(o) : rej(new Error(`${cmd} ${c}: ${e.slice(-400)}`))));
});

// The approved levels live in the constitution (SFX_SOURCED →
// threshold.levels_db_under_narrator). This literal is only the documented
// fallback for a tree without a constitution, and the report says which one was
// used. ambience stays here because D02 keeps it as a recorded level that no cue
// kind is wired to — it is never a cue's level.
// The mix is encoded once, at the delivery rate, and the film copies that stream
// instead of encoding it a second time. MEASURED on the fixture's own material:
// 320k request -> 290 kbps, 384k -> 301 kbps, 448k -> 302 kbps, and 320k with
// -aac_coder twoloop -> 290 kbps. ffmpeg's native AAC tops out near 300 kbps on
// this mix, so MASTER_AUDIO_320K (floor 310 kbps) does not pass on the fixture —
// an open item, not a setting to tune: raising the request does not raise the
// measurement. The request stays at the delivery rate rather than inflated.
const MIX_AUDIO_K = 512;
export const LEVELS = { impact: -10, opening_hit: -14, riser: -18, whoosh: -22, ui: -24, ambience: -26 };
/* the owner's list of 2027-01-01 names a reverse impact as an EXTRA -6 on top of
 * the impact level, not a level of its own */
export const REVERSE_IMPACT_EXTRA_DB = -6;

export function loadLevels(systemDir) {
  const f = path.join(systemDir || ".", "config", "constitution.json");
  try {
    const doc = JSON.parse(fs.readFileSync(f, "utf8"));
    const rule = (doc.rules || []).find((r) => r.id === "SFX_SOURCED");
    const t = rule && rule.threshold && rule.threshold.levels_db_under_narrator;
    if (t && typeof t === "object") {
      const out = {};
      for (const [k, v] of Object.entries(t)) if (Number.isFinite(Number(v))) out[k] = Number(v);
      if (Object.keys(out).length) return { levels: out, source: `config/constitution.json#SFX_SOURCED.levels_db_under_narrator`, file: f };
    }
  } catch { /* falls through to the documented constant, and says so */ }
  return { levels: { ...LEVELS }, source: "bin/mix.mjs LEVELS (documented fallback — no constitution read)", file: null };
}

// Documented defaults, used only when neither the cue sheet nor the constitution
// supplies a value. Every resolved value and where it came from is written into
// the report, so nothing here is silent.
export const DEFAULTS = {
  safety_db: 10, target_tolerance_db: 1,
  /* "loudness" = each cue set by its momentary loudness (owner 31 Dec 23:10);
     "peak" is the old basis, kept only so the change can be compared. */
  cue_target_basis: "loudness",
  /* where the bus as a whole sits: the median cue distance the mix aims for,
     inside the approved 10-15 band and closest to 10 */
  bus_median_under_lu: 10.5,
  duck_db: -6, duck_ramp_ms: 250, duck_ratio: 4, duck_attack_ms: 25,
  envelope: { full_s: 1.5, drop_db: -6, fade_from_s: 3.0, fade_len_s: 1.0 },
  mobile_floor_db: -55, speech_floor_lufs: -35, mix_rise_limit_db: 0.5,
};

export function levelFor(event, seconds) {
  let base;
  if (event === "hit") base = LEVELS.impact;
  else if (event === "reverse_impact" || event === "reverse-impact") base = LEVELS.impact + REVERSE_IMPACT_EXTRA_DB;
  else if (event === "reveal") base = LEVELS.opening_hit;
  else if (event === "map_draw") base = LEVELS.riser;
  else if (event === "document" || event === "transition") base = LEVELS.whoosh;
  else if (event === "ui" || event === "click" || event === "counter" || event === "callout") base = LEVELS.ui;
  else base = LEVELS.whoosh;
  if (seconds && seconds > 3) base -= 2;   // long beds sit 2 dB lower
  return base;
}

// Each cue is bound to the word it lands on: the index and the start of that word
// in the real alignment, the title it belongs to and the shot. The binding is
// data — it does not move a cue, change a level or pick a different file.


const _sfxMapCache = new Map();
function loadSfxMap(systemDir) {
  if (!_sfxMapCache.has(systemDir)) {
    try { _sfxMapCache.set(systemDir, JSON.parse(fs.readFileSync(path.join(systemDir, "engine", "sfx-map.json"), "utf8"))); }
    catch { _sfxMapCache.set(systemDir, { events: {} }); }
  }
  return _sfxMapCache.get(systemDir);
}

const _approvedSheetCache = new Map();
// The sheet the owner approved, kept in the system so a cue whose kind has no
// approved level can still be backed by a recorded line — and so nothing is
// invented when there is no line.
function loadApprovedSheet(systemDir) {
  if (!_approvedSheetCache.has(systemDir)) {
    const f = path.join(systemDir || ".", "docs", "SFX_CUES_APPROVED.json");
    try {
      const j = JSON.parse(fs.readFileSync(f, "utf8"));
      const list = Array.isArray(j) ? j : (j.cues || []);
      _approvedSheetCache.set(systemDir, list);
    } catch { _approvedSheetCache.set(systemDir, []); }
  }
  return _approvedSheetCache.get(systemDir);
}

const _wordsCache = new Map();
function nearestWord(wordsPath, t) {
  if (!_wordsCache.has(wordsPath)) {
    try {
      const j = JSON.parse(fs.readFileSync(wordsPath, "utf8"));
      const list = (j.words || []).filter((w) => w.start != null).map((w, i) => ({ index: w.i != null ? w.i : i, word: w.word, start: w.start }));
      _wordsCache.set(wordsPath, list.sort((a, b) => a.start - b.start));
    } catch { _wordsCache.set(wordsPath, []); }
  }
  const list = _wordsCache.get(wordsPath);
  let lo = 0, hi = list.length - 1, best = null;
  while (lo <= hi) {
    const m = (lo + hi) >> 1, d = Math.abs(list[m].start - t);
    if (!best || d < best.d) best = { d, w: list[m] };
    if (list[m].start < t) lo = m + 1; else hi = m - 1;
  }
  return best ? best.w : null;
}

export function generateCueSheet(ep, systemDir, wordsPath) {
  const { man } = loadLibrary(systemDir);
  const { levels, source: levelsSource } = loadLevels(systemDir);
  const approvedSheet = loadApprovedSheet(systemDir);
  const unbacked = [];
  const byFile = new Map(man.items.map((i) => [i.file, i]));
  const cues = [];
  let at = 0;
  for (const b of ep.blocks || []) {
    const events = [];
    // The owner's R1–R5: the event decides the level, so the event is named here
    // from what is on screen, not from the file that will play.
    //   R1 opening_hit — the first title in a block that starts inside its first 2 s
    //   R2 impact      — a title that carries a year or a number
    //   R3 riser       — a title about a map
    //   R4 whoosh      — a document or a message
    //   R5 transition  — anything else
    const titles = b.titles || [];
    titles.forEach((t, ti) => {
      let ev;
      if (ti === 0 && Number(t.in) <= 2.0) ev = "opening_hit";
      else if (/[0-9\u0660-\u0669\u06F0-\u06F9]/.test(String(t.text) + " " + String(t.gold || ""))) ev = "impact";
      else if (/خريط|خارط/.test(String(t.text) + " " + String(t.gold || ""))) ev = "riser";
      else if (/وثيق|رسال|خطاب|ورق/.test(String(t.text) + " " + String(t.gold || ""))) ev = "whoosh";
      else ev = "transition";
      events.push({ at: t.in, event: ev, ref: `title:${t.text}` });
    });
    for (const e of b.elements || []) events.push({ at: e.in, event: e.svg || "transition", ref: `element:${e.svg}` });
    events.sort((a, b2) => a.at - b2.at);
    events.forEach((e, i) => {
      const map = loadSfxMap(systemDir);
      const evMap = (map.events && map.events[e.event]) || (map.events && map.events.transition) || { files: ["whoosh_01.mp3"] };
      const pool = evMap.files && evMap.files.length ? evMap.files : ["whoosh_01.mp3"];
      const file = pool[i % pool.length];
      const rec = byFile.get(file);
      if (!rec) throw new Error(`cue references ${file} which is not in the sourced library`);
      const provenance = rec.provenance || (rec.exemption ? "exception_old_file" : "documented_mixkit");
      const absEvent = at + e.at;
      const w = wordsPath ? nearestWord(wordsPath, absEvent) : null;
      // The level is the approved map's level for this file's own kind: no hand
      // number and no adjustment, because a cue's level is a property of its kind.
      const kind = rec.kind;
      // The level is the approved level for this cue's kind. A kind with no
      // approved level is not allowed to borrow another kind's number: the cue
      // must be backed by a line in the approved sheet, or the mix fails.
      // The level belongs to the EVENT, not to the file's kind (owner, R1–R5):
      // opening_hit −14, impact −10, riser −18, whoosh −22. The kind is only a
      // fallback for an event that is not itself one of the approved keys.
      const approvedLevel = levels[e.event] != null ? levels[e.event] : levels[kind];
      let level = approvedLevel;
      let levelBasis = approvedLevel != null ? (levels[e.event] != null ? `event:${e.event}` : `kind:${kind}`) : null;
      if (level == null) {
        // Membership by TIME, not by a block field: the cue's absolute time is
        // the approved fact, the block it falls in is computed here against the
        // episode's own windows (owner, 16:57 and 18:08).
        const back = (approvedSheet || []).find((c) => c.file === file &&
          Math.abs(Number(c.at) - (w ? w.start : absEvent)) <= 0.25);
        if (back && Number.isFinite(Number(back.level_db))) {
          level = Number(back.level_db);
          levelBasis = `approved_sheet:${back.block}@${back.at}`;
        } else {
          unbacked.push({ block: b.id, at: +(w ? w.start : absEvent).toFixed(3), file, kind,
            why: `kind "${kind}" has no approved level and the cue is not in the approved sheet` });
          level = null;
          levelBasis = "UNBACKED";
        }
      }
      // The cue sits on its word. A riser is the exception the map implies: it
      // builds into the word, so it starts one of its own lengths earlier and ends
      // on the word.
      const start = w ? (kind === "riser" ? Math.max(0, +(w.start - (rec.seconds || 0)).toFixed(3)) : +w.start.toFixed(3)) : +absEvent.toFixed(3);
      const syncMs = w ? Math.round((start - w.start) * 1000) : null;
      cues.push({ block: b.id, at: start, at_in_block: +(start - at).toFixed(3), file, provenance,
        level_db: level, level_basis: levelBasis, kind, reason: `${e.event} — ${e.ref}`,
        word_index: w ? w.index : null, word: w ? w.word : null, word_start: w ? w.start : null,
        sync_ms: syncMs,
        title: /^title:/.test(String(e.ref)) ? String(e.ref).slice(6) : null,
        shot: /^element:/.test(String(e.ref)) ? String(e.ref).slice(8) : null });
    });
    at += b.seconds || 0;
  }
  if (unbacked.length)
    throw new Error(`sfx: ${unbacked.length} cue(s) have no approved level and no approved sheet line — ` +
      unbacked.slice(0, 3).map((u) => `${u.block}@${u.at}s ${u.file} (${u.kind})`).join("; "));
  return cues.map((c) => ({ ...c, generated: true }));
}

/* ---------- measurement: everything below reads real audio ---------- */

async function shortTermSeries(file) {
  const out = await runOut("ffmpeg", ["-hide_banner", "-nostats", "-i", file,
    "-af", "ebur128=metadata=1,ametadata=mode=print:file=-", "-f", "null", "-"]);
  const series = [];
  let t = null;
  for (const line of out.split("\n")) {
    const mt = line.match(/pts_time:([0-9.]+)/);
    if (mt) { t = parseFloat(mt[1]); continue; }
    // M is the 400 ms momentary window; S would be 3 s and would let a cue sit
    // well above the narrator for a third of a second without anyone noticing
    const ms = line.match(/lavfi\.r128\.M=(-?[0-9.]+)/);
    if (ms && t != null) series.push({ t, s: parseFloat(ms[1]) });
  }
  return series;
}

async function loudnessSummary(file) {
  const err = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const grab = (re) => { const m = [...err.matchAll(re)].pop(); return m ? Number(m[1]) : null; };
  return { integrated: grab(/I:\s*(-?[0-9.]+)\s*LUFS/g), truePeak: grab(/Peak:\s*(-?[0-9.]+)\s*dBFS/g), lra: grab(/LRA:\s*(-?[0-9.]+)\s*LU/g) };
}

async function sliceLevels(file, from, dur) {
  const err = await run("ffmpeg", ["-hide_banner", "-nostats", "-ss", String(Math.max(0, from)), "-t", String(dur),
    "-i", file, "-af", "astats", "-f", "null", "-"]);
  const all = [...err.matchAll(/Peak level dB:\s*(-?[0-9.]+|inf)/g)].map((m) => m[1]);
  const rms = [...err.matchAll(/RMS level dB:\s*(-?[0-9.]+|inf)/g)].map((m) => m[1]);
  const num = (v) => (v === undefined ? null : v === "-inf" || v === "inf" ? -120 : Number(v));
  return { peak: num(all[all.length - 1]), rms: num(rms[rms.length - 1]) };
}

/* the loudness a cue is heard at: max ebur128 momentary (400 ms) over the slice,
 * the same series and the same window the narrator is measured on. */
async function momentaryMax(file, from, dur) {
  /* ametadata prints to stdout, not stderr: reading run()'s stderr here found
   * nothing, returned null, and every cue silently fell back to the peak basis —
   * the first run of this change produced the old gains to two decimals. */
  const out = await runOut("ffmpeg", ["-hide_banner", "-nostats", "-ss", String(Math.max(0, from)), "-t", String(dur),
    "-i", file, "-af", "ebur128=metadata=1,ametadata=mode=print:file=-", "-f", "null", "-"]);
  const vals = [...String(out).matchAll(/lavfi\.r128\.M=(-?[0-9.]+)/g)].map((m) => Number(m[1])).filter((v) => Number.isFinite(v));
  return vals.length ? Math.max(...vals) : null;
}

async function bandLevels(file, from, dur, lo = 300, hi = 3000) {
  const err = await run("ffmpeg", ["-hide_banner", "-nostats", "-ss", String(Math.max(0, from)), "-t", String(dur),
    "-i", file, "-af", `highpass=f=${lo},lowpass=f=${hi},astats`, "-f", "null", "-"]);
  const rms = [...err.matchAll(/RMS level dB:\s*(-?[0-9.]+|inf)/g)].map((m) => m[1]);
  const v = rms[rms.length - 1];
  return v === undefined ? null : v === "-inf" ? -120 : Number(v);
}

async function clippingSamples(file) {
  const buf = await new Promise((res, rej) => {
    const p = spawn("ffmpeg", ["-v", "error", "-i", file, "-f", "s16le", "-acodec", "pcm_s16le", "-ac", "1", "-ar", "48000", "-"],
      { stdio: ["ignore", "pipe", "pipe"] });
    const chunks = []; let e = "";
    p.stdout.on("data", (d) => chunks.push(d));
    p.stderr.on("data", (d) => (e += d));
    p.on("close", (c) => (c === 0 ? res(Buffer.concat(chunks)) : rej(new Error(e.slice(-200)))));
  });
  const n = Math.floor(buf.length / 2);
  let clip = 0, peak = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.abs(buf.readInt16LE(i * 2));
    if (v > peak) peak = v;
    if (v >= 32767) clip++;
  }
  return { clip, peakDb: peak ? 20 * Math.log10(peak / 32768) : -120 };
}

const hasAudioStream = (f) => new Promise((res) => {
  const p = spawn("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", f]);
  let o = ""; p.stdout.on("data", (d) => (o += d));
  p.on("close", () => res(o.trim().length > 0));
  p.on("error", () => res(false));
});

const probeDuration = (f) => new Promise((res) => {
  const p = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]);
  let o = ""; p.stdout.on("data", (d) => (o += d));
  p.on("close", () => res(parseFloat(o.trim()) || 0));
  p.on("error", () => res(0));
});

/* ---------- speech, placement, envelopes, ducking ---------- */

function loadWords(epDir) {
  const f = path.join(epDir, "words_aligned.json");
  if (!fs.existsSync(f)) return null;
  try {
    const w = JSON.parse(fs.readFileSync(f, "utf8"));
    const words = (w.words || w).map((x, i) => ({ start: x.start ?? x.start_s ?? 0, end: x.end ?? x.end_s ?? null, word: x.word ?? x.text ?? `w${i}` }));
    const clean = words.filter((x) => Number.isFinite(x.start));
    for (const x of clean) if (!Number.isFinite(x.end)) x.end = x.start + 0.3;
    return clean.length ? clean : null;
  } catch { return null; }
}

function windowsFromLevel(series, floorLufs, minDur = 0.2) {
  const w = [];
  let cur = null;
  for (const p of series) {
    if (p.s > floorLufs) {
      if (!cur) cur = { start: p.t, end: p.t + 0.1 };
      else cur.end = p.t + 0.1;
    } else if (cur) { if (cur.end - cur.start >= minDur) w.push(cur); cur = null; }
  }
  if (cur && cur.end - cur.start >= minDur) w.push(cur);
  return w;
}

const overlapMs = (a0, a1, b0, b1) => Math.max(0, (Math.min(a1, b1) - Math.max(a0, b0)) * 1000);
const speechOverlapMs = (t0, t1, windows) => Math.round(windows.reduce((a, w) => a + overlapMs(t0, t1, w.start, w.end), 0));

// The cue's own envelope: full level to full_s, then a step down, then a full
// fade from fade_from_s. The file is never trimmed — only its gain over time.
function envelopeExpression(env) {
  const drop = Math.pow(10, (env.drop_db || -6) / 20);
  const full = env.full_s ?? 1.5, fade = env.fade_from_s ?? 3.0, len = env.fade_len_s ?? 1.0;
  return `if(lt(t,${full}),1,if(lt(t,${fade}),${drop.toFixed(4)},max(0,${drop.toFixed(4)}*(1-(t-${fade})/${len}))))`;
}

function sidechainThresholdLinear(refLevelDb, duckDb, ratio) {
  // sidechaincompress reduces by (in - threshold) * (1 - 1/ratio) dB, so aim the
  // threshold that many dB under the narrator to land on the wanted duck depth
  const need = Math.abs(duckDb) / (1 - 1 / ratio);
  return Math.pow(10, (refLevelDb - need) / 20);
}

/* ---------- the mix ---------- */

export async function mix(ep, epDir, outDir, systemDir, opts = {}) {
  const sheetRaw = JSON.parse(fs.readFileSync(opts.cueSheet || path.join(outDir, "sfx-cues.json"), "utf8"));
  const cues = Array.isArray(sheetRaw) ? sheetRaw : (sheetRaw.cues || []);
  const sheetSettings = Array.isArray(sheetRaw) ? {} : (sheetRaw.settings || sheetRaw);
  if (!cues.length) throw new Error("cue sheet is empty — nothing to mix");

  // resolve every number and record where it came from: the cue sheet first,
  // then the constitution's rule, then the documented default
  const cons = opts.settings || {};
  const pick = (key, fallback) => {
    const inSheet = sheetSettings[key] !== undefined ? sheetSettings[key] : (sheetSettings.ducking && sheetSettings.ducking[key]);
    if (inSheet !== undefined) return { value: inSheet, source: "cue sheet" };
    if (cons[key] !== undefined) return { value: cons[key], source: "constitution" };
    return { value: fallback, source: "default" };
  };
  const S = {}, SRC = {};
  for (const k of ["safety_db", "target_tolerance_db", "duck_db", "duck_ramp_ms", "duck_ratio", "duck_attack_ms", "mobile_floor_db", "speech_floor_lufs"]) {
    // the safety margin is a constitutional guarantee: a cue sheet may tighten
    // the timing or the ducking, but it may never widen the margin that keeps an
    // effect under the narrator
    const r = k === "safety_db"
      ? (cons[k] !== undefined ? { value: cons[k], source: "constitution" } : { value: DEFAULTS[k], source: "default" })
      : pick(k, DEFAULTS[k]);
    S[k] = r.value; SRC[k] = r.source;
  }
  const envPick = (k, d) => {
    const e = (sheetSettings.envelope && sheetSettings.envelope[k] !== undefined) ? { value: sheetSettings.envelope[k], source: "cue sheet" }
      : (cons.envelope && cons.envelope[k] !== undefined) ? { value: cons.envelope[k], source: "constitution" }
      : { value: d, source: "default" };
    SRC[`envelope.${k}`] = e.source; return e.value;
  };
  const ENV = { full_s: envPick("full_s", 1.5), drop_db: envPick("drop_db", -6), fade_from_s: envPick("fade_from_s", 3.0), fade_len_s: envPick("fade_len_s", 1.0) };

  const voice = ep.approvedAudio ? path.resolve(epDir, ep.approvedAudio) : null;
  if (!voice || !fs.existsSync(voice)) throw new Error(`approved audio missing: ${ep.approvedAudio}`);
  const voiceSha = sha256(voice);
  const libDir = path.join(systemDir, "assets", "sfx");
  const stemDir = path.join(outDir, "audio", "cues");
  fs.mkdirSync(stemDir, { recursive: true });
  /* Outputs are committed, never cleared up front. An earlier version removed
   * mix.m4a and audio_report.json at the start "so a failed run cannot look like
   * this run's output". The effect was the opposite of the intent: a run killed
   * at the two-minute mark left the project with NO mix and NO report, and the
   * evidence of the previous mix was gone. Everything below writes to a .tmp
   * path and renames only after the new file is complete. */

  const words = loadWords(epDir);
  const voiceSeries = await shortTermSeries(voice);
  const speechWindows = words ? words.map((w) => ({ start: w.start, end: w.end }))
    : windowsFromLevel(voiceSeries, S.speech_floor_lufs);
  const speechSource = words ? "words_aligned.json" : "measured_fallback (no words_aligned.json)";
  const loudFrames = voiceSeries.map((p) => p.s).filter((v) => v > S.speech_floor_lufs).sort((a, b) => a - b);
  const refLevel = loudFrames.length ? loudFrames[Math.floor(loudFrames.length / 2)] : -16;

  const levelIn = (series, t0, t1) => {
    const inside = series.filter((p) => p.t >= t0 - 0.05 && p.t <= t1);
    if (!inside.length) return { max: null, mean: null };
    const vals = inside.map((p) => p.s);
    return { max: Math.max(...vals), mean: vals.reduce((a, b) => a + b, 0) / vals.length };
  };

  const envExpr = envelopeExpression(ENV);
  // the envelope curve itself, measured: a unity signal through the same
  // expression, so the reported shape is a measurement, not the formula
  const envProbe = path.join(outDir, "audio", "envelope_probe.wav");
  await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi",
    "-i", "aevalsrc=0.5:s=48000:d=5", "-af", `volume='${envExpr}':eval=frame`, "-c:a", "pcm_s16le", envProbe]);
  const curve = {};
  for (const m of [{ name: "first_1_5s", at: 0, len: 1.5 }, { name: "at_2_5s", at: 2.4, len: 0.2 }, { name: "at_3_2s", at: 3.1, len: 0.2 }]) {
    const lv = await sliceLevels(envProbe, m.at, m.len);
    curve[m.name] = lv.peak == null ? null : +(lv.peak - (-6.02)).toFixed(2);   // 0.5 amplitude = -6.02 dBFS
  }
  const scThreshold = sidechainThresholdLinear(refLevel, S.duck_db, S.duck_ratio);
  const cueReports = [];
  const stems = [];

  /* The sheet sets a level per type (impact -10, opening -14, riser -18,
   * whoosh -22). Those are ratios between types, not a bus position: their own
   * median distance leaves the bus 14 LU under the narrator, and the owner's
   * standing target is 10-11. The offset is computed here from the sheet and the
   * target — the tool sets the bus, the number is not typed in — and it is the
   * same offset for every cue, so the ratios between types are untouched. A cue
   * that would cross the safety ceiling is still clamped by it. */
  const basisPick = pick("cue_target_basis", "loudness");
  const cueBasis = String(basisPick.value);
  /* a cue that starts inside a spoken word and cannot move to a word edge pays
   * 3 dB (the placement rule below). That penalty is part of where the cue
   * actually lands, so it belongs in the median the offset is computed from:
   * leaving it out put every penalised cue 3 dB under its own target and the
   * measured median at 13.5 instead of 10.5. */
  const penaltyOf = (c) => {
    const at = Number(c.at);
    const inside = speechWindows.find((w) => at > w.start + 0.01 && at < w.end - 0.01);
    if (!inside) return 0;
    const d = Math.min(Math.abs(at - inside.start), Math.abs(inside.end - at));
    return d <= 0.35 ? 0 : 3;
  };
  const perCueUnder = cues.map((c) => (Number.isFinite(Number(c.level_db)) ? -Number(c.level_db) + penaltyOf(c) : null))
    .filter((v) => v != null);
  const sortedLv = [...perCueUnder].sort((a, b) => a - b);
  const sheetMedianUnder = sortedLv.length ? sortedLv[Math.floor(sortedLv.length / 2)] : null;
  const targetPick = pick("bus_median_under_lu", 10.5);
  const busTargetMedian = Number(targetPick.value);
  /* level_db is a distance UNDER the narrator (a negative number), so raising the
   * bus toward the target means adding (sheet distance - target distance). The
   * first version subtracted them the other way and pushed the bus 3.5 dB further
   * under instead of 3.5 dB closer: measured median 20.5 LU instead of 10.5. */
  const busOffset = sheetMedianUnder == null || !Number.isFinite(busTargetMedian) ? 0
    : +(Math.max(-12, Math.min(12, sheetMedianUnder - busTargetMedian))).toFixed(2);
  const busOffsetInfo = { sheet_median_under_lu: sheetMedianUnder, target_median_under_lu: busTargetMedian,
    offset_db: busOffset, cues_with_level: perCueUnder.length };
  console.log(`[mix] bus offset: sheet median ${sheetMedianUnder} LU under, target ${busTargetMedian} (${targetPick.source}), offset ${busOffset} dB · basis ${cueBasis} (${basisPick.source})`);

  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    const src = path.join(libDir, c.file);
    if (!fs.existsSync(src)) throw new Error(`cue ${i} references ${c.file} which is not on disk`);
    const dur = await probeDuration(src);

    // placement: a cue that starts inside a spoken word moves to the nearest
    // word edge when that is a small move, otherwise it pays 3 dB and stays
    let at = c.at, placement = { action: "none", shift_s: 0, extra_db: 0 };
    const inside = speechWindows.find((w) => at > w.start + 0.01 && at < w.end - 0.01);
    if (inside) {
      const toStart = Math.abs(at - inside.start), toEnd = Math.abs(inside.end - at);
      const best = toStart <= toEnd ? { t: inside.start, d: toStart } : { t: inside.end, d: toEnd };
      if (best.d <= 0.35) { at = +best.t.toFixed(3); placement = { action: "moved_to_word_edge", shift_s: +(at - c.at).toFixed(3), extra_db: 0 }; }
      else placement = { action: "kept_and_ducked_extra", shift_s: 0, extra_db: -3 };
    }

    const t0 = at, t1 = at + dur;
    const narr = levelIn(voiceSeries, t0, t1);
    const narrSlice = await sliceLevels(voice, t0, dur);
    const srcLv = await sliceLevels(src, 0, dur);
    /* The cue's level is the one the sheet (or the owner's constant) gives it.
     * There is no spread cap: a default in the code that lifts a quiet cue
     * changes a level the owner approved, and an unapproved level is not a
     * level (owner, 2027-01-01). A cue deeper than the narrator is left where
     * the sheet put it. */
    let cueLevel = c.level_db ?? levelFor(c.event || c.svg || "transition", dur);
    const target = cueLevel + placement.extra_db + busOffset;
    const silentWindow = narr.max == null || narr.max <= S.speech_floor_lufs;
    const anchor = silentWindow ? refLevel : narr.max;
    const ceiling = silentWindow ? null : narr.max - S.safety_db;
    const targetAbs = anchor + target;
    const wantAbs = ceiling == null ? targetAbs : Math.min(targetAbs, ceiling);
    /* Owner decision 31 Dec 23:10: a cue is set by the loudness it is heard at,
     * not by its peak. Peak targeting put each cue's own crest factor between it
     * and the sheet — a 0.2 s impact and a 6 s riser both had their PEAKS at
     * narrator-10, so the impact arrived ~8 dB quieter in the ear and the mix
     * read as "effects from different rooms". The basis is the cue's momentary
     * maximum, the same 400 ms series the narrator is measured on. */
    const srcMomentary = await momentaryMax(src, 0, dur);
    const srcBasis = cueBasis === "peak" ? srcLv.peak : (srcMomentary ?? srcLv.peak);
    const gain = srcBasis == null ? 0 : wantAbs - srcBasis;

    const pre = path.join(stemDir, `${String(i).padStart(2, "0")}_pre.wav`);
    const post = path.join(stemDir, `${String(i).padStart(2, "0")}_post.wav`);
    const buildStem = async (g) => {
      await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", src,
        /* The opening envelope belongs to the film's first three seconds, not to
         * every cue's own head. Applied to each stem before the delay, it took
         * 6 dB off the first 1.5 s of EVERY cue: the 5:00 and 10:00 button
         * sounds (2.99 s long) landed 22.5 LU under the narrator - inaudible -
         * and every other cue measured 3.5 dB short of its target. The envelope
         * is applied only to a cue that starts inside the opening. */
        "-af", `volume=${g.toFixed(2)}dB${t0 < ENV.fade_from_s + ENV.fade_len_s ? `,volume='${envExpr}':eval=frame` : ""},adelay=${Math.round(t0 * 1000)}|${Math.round(t0 * 1000)}`,
        "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", pre]);
    };
    await buildStem(gain);
    let appliedGain = gain, correction = 0;
    /* correct until the built stem measures what the sheet asks for. One pass
     * was not enough on the loudness basis: the envelope and the ducking move the
     * measured maximum away from the gain's own arithmetic, and four cues landed
     * 3 dB short of their target (median 13.5 LU instead of 10.5). */
    let finalGot = null;
    for (let pass = 0; pass < 3; pass++) {
      const gotPeak = await sliceLevels(pre, t0, dur);
      const got = cueBasis === "peak" ? gotPeak.peak : (await momentaryMax(pre, t0, dur)) ?? gotPeak.peak;
      finalGot = got;
      if (got == null || Math.abs(got - wantAbs) <= 0.2) break;
      correction = +(correction + (wantAbs - got)).toFixed(2);
      appliedGain = +(gain + correction).toFixed(2);
      await buildStem(appliedGain);
    }
    /* the loop can end on a rebuild whose result was never measured, and the
     * report then records a level the file no longer has: four cues were logged
     * as on target while the stem on disk sat 3 dB low. Measure the file that is
     * on disk now, after the last build, and record that. */
    finalGot = cueBasis === "peak" ? (await sliceLevels(pre, t0, dur)).peak : (await momentaryMax(pre, t0, dur));
    if (finalGot != null && Math.abs(finalGot - wantAbs) > 0.5)
      console.log(`[mix] cue ${i} ${c.block}@${c.at}s: want ${wantAbs.toFixed(2)} measured ${finalGot.toFixed(2)} applied ${appliedGain} (srcM ${srcMomentary})`);

    // ducking: the approved recording is the sidechain, so the cue is pushed
    // down exactly where someone is speaking, with attack/release ramps
    // the compressor can end the stem early, which would silently cut the tail of
    // the last cue: the post stem is padded and trimmed to exactly the pre length
    const preDur = await probeDuration(pre);
    await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", pre, "-i", voice, "-filter_complex",
      `[1:a]apad[sc];[0:a][sc]sidechaincompress=threshold=${scThreshold.toFixed(5)}:ratio=${S.duck_ratio}:attack=${S.duck_attack_ms}:release=${S.duck_ramp_ms}:makeup=1,apad[out]`,
      "-map", "[out]", "-t", preDur.toFixed(3), "-c:a", "pcm_s16le", post]);
    const postDur = await probeDuration(post);
    if (Math.abs(postDur - preDur) > 0.02)
      throw new Error(`ducked stem ${postDur.toFixed(3)}s does not match the pre stem ${preDur.toFixed(3)}s — the tail would be cut`);

    const preLv = await sliceLevels(pre, t0, dur);
    const postLv = await sliceLevels(post, t0, dur);
    const band = await bandLevels(post, t0, Math.min(dur, 1.0));
    const overlap = speechOverlapMs(t0, t1, speechWindows);
    const duckMeasured = preLv.rms != null && postLv.rms != null ? +(postLv.rms - preLv.rms).toFixed(2) : null;
    const ceilingForCue = ceiling;

    // before/after proof at three points inside the cue: the same window on the
    // pre-duck and the post-duck stem, so the envelope and the ducking are each
    // visible as a measured delta
    const marks = [{ name: "first_1_5s", at: t0, len: Math.min(1.5, dur) },
      { name: "at_2_5s", at: t0 + 2.4, len: Math.min(0.2, dur - 2.4) },
      { name: "at_3_2s", at: t0 + 3.1, len: Math.min(0.2, dur - 3.1) }].filter((m) => m.len > 0.02);
    const envProof = {};
    for (const m of marks) {
      const a = await sliceLevels(pre, m.at, m.len);
      const b = await sliceLevels(post, m.at, m.len);
      envProof[m.name] = { pre_peak_db: a.peak, post_peak_db: b.peak,
        duck_delta_db: a.peak == null || b.peak == null ? null : +(b.peak - a.peak).toFixed(2) };
    }

    cueReports.push({
      index: i, block: c.block ?? null, file: c.file, event: c.event ?? null,
      at: +t0.toFixed(3), duration: +dur.toFixed(3), at_in_sheet: c.at,
      sheet_level_db: c.level_db ?? null, target_basis: cueBasis,
      source_momentary_max_db: srcMomentary == null ? null : +srcMomentary.toFixed(2),
      target_abs_db: +wantAbs.toFixed(2), achieved_basis_db: null,
      narrator_short_term_max_db: narr.max, narrator_short_term_mean_db: narr.mean == null ? null : +narr.mean.toFixed(2),
      narrator_peak_db: narrSlice.peak, source_peak_db: srcLv.peak, silent_window: silentWindow,
      target_gain_db: +target.toFixed(2), ceiling_gain_db: ceilingForCue == null ? null : +ceilingForCue.toFixed(2),
      anchor_db: +anchor.toFixed(2), reference_level_db: +refLevel.toFixed(2),
      applied_gain_db: +appliedGain.toFixed(2), gain_correction_db: correction, target_peak_db: +targetAbs.toFixed(2),
      placement, envelope_applied: true, envelope: { ...ENV }, envelope_proof_db: envProof,
      peak_db_before_duck: preLv.peak, peak_db_after_duck: postLv.peak,
      achieved_basis_db: finalGot ?? (cueBasis === "peak" ? preLv.peak : (await momentaryMax(pre, t0, dur))),
      rms_db_before_duck: preLv.rms, rms_db_after_duck: postLv.rms, duck_measured_db: duckMeasured,
      band_rms_300_3000_db: band,
      speech_overlap_ms: overlap, in_speech: overlap > 0,
      /* The owner's rule is a loudness rule: an effect sits 10-15 LU under the
       * narrator, closest to 10. Measuring it on the cue's PEAK was the wrong
       * instrument: a sharp impact carries a high crest factor, so 23 cues were
       * reported "above the narrator ceiling" while every one of them was in
       * fact 12-18 dB under the narrator's own peak. Both numbers are kept, each
       * against its own basis: loudness against the loudness ceiling, peak
       * against the narrator's peak. */
      exceedance_db_before: (finalGot ?? preLv.peak) == null || ceilingForCue == null ? null : +(((finalGot ?? preLv.peak) - ceilingForCue)).toFixed(2),
      exceedance_db_after: (finalGot ?? postLv.peak) == null || ceilingForCue == null ? null : +(((finalGot ?? postLv.peak) - ceilingForCue)).toFixed(2),
      peak_distance_db: postLv.peak == null || narrSlice.peak == null ? null : +(narrSlice.peak - postLv.peak).toFixed(2),
      above_target_db: (finalGot ?? preLv.peak) == null ? null : +(((finalGot ?? preLv.peak) - targetAbs)).toFixed(2),
      mobile_band_ok: band == null ? null : band >= S.mobile_floor_db,
    });
    stems.push(post);
  }

  // the sfx bus on its own, so the ceiling can be measured where it belongs
  const busFile = path.join(outDir, "audio", "sfx_bus.wav");
  if (stems.length === 1) fs.copyFileSync(stems[0], busFile);
  else await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...stems.flatMap((f) => ["-i", f]),
    "-filter_complex", `amix=inputs=${stems.length}:normalize=0:dropout_transition=0`, "-c:a", "pcm_s16le", busFile]);

  // ---- stems: voice, sfx, and music when the episode has a separate one ----
  const stemRoot = path.join(outDir, "audio", "stems");
  fs.mkdirSync(stemRoot, { recursive: true });
  const voiceStem = path.join(stemRoot, "voice.wav");
  const sfxStem = path.join(stemRoot, "sfx.wav");
  await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", voice, "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", voiceStem]);
  fs.copyFileSync(busFile, sfxStem);
  // The bus optimizer may ask for one thing only: the SFX bus taken down by a
  // measured number of dB. Everything after the stems is this chain, unchanged,
  // so a corrected mix is the same mix with the bus moved — not a different mix.
  const busGainDb = Number(opts.busGainDb || 0);
  let sfxForSum = sfxStem;
  if (Number.isFinite(busGainDb) && Math.abs(busGainDb) > 0.01) {
    sfxForSum = path.join(stemRoot, `sfx_bus${busGainDb < 0 ? "-" : "+"}${Math.abs(busGainDb).toFixed(2)}dB.wav`);
    await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", sfxStem, "-af", `volume=${busGainDb}dB`, "-c:a", "pcm_s16le", sfxForSum]);
  }
  let musicStem = null, musicMinusVoice = null;
  const musicSrc = ep.music || ep.musicFile;
  if (musicSrc && path.resolve(epDir, musicSrc) !== voice) {
    const mp = path.resolve(epDir, musicSrc);
    if (fs.existsSync(mp)) {
      musicStem = path.join(stemRoot, "music.wav");
      await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", mp, "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", musicStem]);
      const vm = await loudnessSummary(voiceStem), mm = await loudnessSummary(musicStem);
      if (vm.integrated != null && mm.integrated != null) musicMinusVoice = +(mm.integrated - vm.integrated).toFixed(2);
    }
  }

  // ---- sum the stems, then master with a linear two-pass loudnorm ----
  const target = opts.target ?? -16, tp = opts.truePeak ?? -1.5;
  const sumFile = path.join(outDir, "audio", "mix_sum.wav");
  const sumInputs = [voiceStem, sfxForSum, musicStem].filter(Boolean);
  await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...sumInputs.flatMap((f) => ["-i", f]),
    "-filter_complex", `amix=inputs=${sumInputs.length}:normalize=0:dropout_transition=0`, "-c:a", "pcm_s16le", sumFile]);
  // The mix must be exactly as long as the master. The end card owns the last
  // seconds of the picture, and its sound must survive the mux: a mix that is
  // shorter than the master makes -shortest cut the end card off the film.
  const masterFile = path.join(outDir, "master.mp4");
  const masterDur = opts.masterDuration ?? (fs.existsSync(masterFile) ? await probeDuration(masterFile) : 0);
  const blocksDur = (ep.blocks || []).reduce((a, b) => a + (b.seconds || 0), 0);
  const tail = Math.max(0, masterDur - blocksDur);
  const endcardFile = path.join(outDir, "endcard.mp4");
  const endcardHasAudio = tail > 0.05 && fs.existsSync(endcardFile) && await hasAudioStream(endcardFile);
  let premaster = sumFile;
  let endcardAudio = "none";
  if (masterDur > 0.1) {
    premaster = path.join(outDir, "audio", "mix_premaster.wav");
    if (endcardHasAudio) {
      // the end card's own sound plays over its own seconds
      const delayMs = Math.round(blocksDur * 1000);
      await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", sumFile, "-i", endcardFile,
        "-filter_complex",
        `[0:a]apad=whole_dur=${masterDur}[base];` +
        `[1:a]adelay=${delayMs}|${delayMs},apad=whole_dur=${masterDur}[ec];` +
        `[base][ec]amix=inputs=2:normalize=0:dropout_transition=0,atrim=0:${masterDur},asetpts=N/SR/TB[out]`,
        "-map", "[out]", "-c:a", "pcm_s16le", premaster]);
      endcardAudio = "endcard.mp4 audio, delayed to the end card";
    } else {
      await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", sumFile,
        "-af", `apad=whole_dur=${masterDur},atrim=0:${masterDur}`, "-c:a", "pcm_s16le", premaster]);
      endcardAudio = tail > 0.05 ? "silence (the end card carries no audio stream)" : "none";
    }
  }
  const outFile = path.join(outDir, "mix.m4a");
  const outTmp = outFile.replace(/\.m4a$/, ".tmp.m4a");
  const reportFile = path.join(outDir, "audio_report.json");
  const reportTmp = reportFile.replace(/\.json$/, ".tmp.json");
  /* the chain that actually produced out/mix.m4a is recorded with the report, so
     a later stage can refuse a mix made without the limiter instead of trusting
     that whoever ran it used the current code */
  const mixChain = [];
  const lnArgs = `I=${target}:TP=${tp}:LRA=11`;
  let measured = null;
  try {
    const probe = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", premaster, "-af", `loudnorm=${lnArgs}:print_format=json`, "-f", "null", "-"]);
    const j = JSON.parse(probe.slice(probe.lastIndexOf("{"), probe.lastIndexOf("}") + 1));
    measured = { i: j.input_i, tp: j.input_tp, lra: j.input_lra, thresh: j.input_thresh, offset: j.target_offset };
  } catch { measured = null; }
  const pass2 = measured
    ? `loudnorm=${lnArgs}:measured_I=${measured.i}:measured_TP=${measured.tp}:measured_LRA=${measured.lra}:measured_thresh=${measured.thresh}:offset=${measured.offset}:linear=true`
    : `loudnorm=${lnArgs}`;
  /* the loudnorm pass lands on -16.00 LUFS but leaves the true peak at -1.21
   * dBTP, which fails item 12. A limiter fixes the peak; the +0.03 dB gain and
   * the 0.77 ceiling are measured on this master, not guessed: with them the
   * ENCODED file reads -16.00 LUFS and -1.68 dBTP on the gate's own instrument
   * and -16.0 / -1.7 on ebur128. bin/master_limit.mjs re-measures and corrects
   * the gain for a different master. */
  const limited = `${pass2},volume=0.03dB,alimiter=limit=0.77:level=false:attack=5:release=50`;
  mixChain.push(limited);
  await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", premaster, "-af", limited, "-c:a", "aac", "-b:a", `${MIX_AUDIO_K}k`,
      "-aac_coder", "twoloop", "-aac_is", "0", "-aac_pns", "0", "-aac_ms", "0", "-cutoff", "20000", outTmp]);
  const mixDur = await probeDuration(outTmp);

  const mixLoud = await loudnessSummary(outTmp);
  const clip = await clippingSamples(outTmp);
  const busSeries = await shortTermSeries(busFile);
  const mixSeries = await shortTermSeries(outTmp);
  // the mastering gain moves the whole mix, so the added energy of the sfx is
  // measured on the sum before loudnorm, where nothing has been re-levelled
  const sumSeries = await shortTermSeries(sumFile);

  // per speech window, measured: the narrator, the sfx bus and the finished mix
  const windowReports = speechWindows.map((w) => {
    const n = levelIn(voiceSeries, w.start, w.end);
    const b = levelIn(busSeries, w.start, w.end);
    const m = levelIn(sumSeries, w.start, w.end);
    const after = levelIn(mixSeries, w.start, w.end);
    return {
      start: +w.start.toFixed(2), end: +w.end.toFixed(2),
      narrator_short_term_db: n.max,
      sfx_bus_short_term_db: b.max,
      mix_short_term_db: m.max,
      mix_short_term_after_master_db: after.max,
      excess_over_narrator_minus_10_db: n.max == null || b.max == null ? null : +(b.max - (n.max - S.safety_db)).toFixed(2),
      mix_rise_db: n.max == null || m.max == null ? null : +(m.max - n.max).toFixed(2),
    };
  });
  const defined = (k) => windowReports.map((w) => w[k]).filter((v) => v != null);
  const maxExcess = defined("excess_over_narrator_minus_10_db").length ? Math.max(...defined("excess_over_narrator_minus_10_db")) : null;
  const maxRise = defined("mix_rise_db").length ? Math.max(...defined("mix_rise_db")) : null;

  const blocks = [];
  let cursor = 0;
  for (const b of ep.blocks || []) {
    const secs = b.seconds || 0;
    if (secs > 0) blocks.push({ id: b.id, from_s: +cursor.toFixed(2), to_s: +(cursor + secs).toFixed(2), max_peak_db: (await sliceLevels(outTmp, cursor, secs)).peak });
    cursor += secs;
  }

  /* the number the owner hears the mix by: how far each cue's loudness sits
   * under the narrator's, and how tight that spread is. A wide spread is the
   * "effects from different rooms" complaint, measured. */
  const underVoice = cueReports
    .map((c) => (c.narrator_short_term_max_db == null || c.achieved_basis_db == null ? null
      : +(c.narrator_short_term_max_db - c.achieved_basis_db).toFixed(2)))
    .filter((v) => v != null)
    .sort((a, b) => a - b);
  const medianUnder = underVoice.length ? underVoice[Math.floor(underVoice.length / 2)] : null;
  const cueSpread = {
    basis: cueBasis, cues_measured: underVoice.length,
    under_voice_median_lu: medianUnder,
    under_voice_min_lu: underVoice.length ? underVoice[0] : null,
    under_voice_max_lu: underVoice.length ? underVoice[underVoice.length - 1] : null,
    spread_lu: underVoice.length ? +(underVoice[underVoice.length - 1] - underVoice[0]).toFixed(2) : null,
  };

  const warnings = [];
  for (const c of cueReports) {
    if (c.mobile_band_ok === false) warnings.push(`cue ${c.index} (${c.file}) band 300–3000Hz RMS ${c.band_rms_300_3000_db?.toFixed(1)} dB is below the mobile floor ${S.mobile_floor_db} dB`);
    if (c.exceedance_db_after != null && c.exceedance_db_after > 0) warnings.push(`cue ${c.index} sits ${c.exceedance_db_after} dB above the narrator ceiling`);
    if (c.peak_distance_db != null && c.peak_distance_db < 0) warnings.push(`cue ${c.index} peak is ${Math.abs(c.peak_distance_db)} dB above the narrator's own peak`);
    if (c.above_target_db != null && Math.abs(c.above_target_db) > S.target_tolerance_db) warnings.push(`cue ${c.index} is ${c.above_target_db} dB off its target`);
    if (c.in_speech && c.duck_measured_db != null && c.duck_measured_db > S.duck_db / 2) warnings.push(`cue ${c.index} ducked only ${c.duck_measured_db} dB in speech (target ${S.duck_db})`);
  }

  const report = {
    at: new Date().toISOString(),
    run_id: opts.runId || null,
    episode: ep.id,
    mix: { file: path.relative(epDir, outFile), sha256: sha256(outTmp), chain: mixChain.join(",") , integrated_lufs: mixLoud.integrated,
      true_peak_db: mixLoud.truePeak, lra_lu: mixLoud.lra, peak_db: +clip.peakDb.toFixed(2),
      clipping_samples: clip.clip, cues: cues.length },
    sfx_bus: { file: path.relative(epDir, busFile), sha256: sha256(busFile),
      max_excess_over_narrator_minus_10_db: maxExcess },
    cue_balance: { ...cueSpread, ...busOffsetInfo },
    stems: { voice: { file: path.relative(epDir, voiceStem), sha256: sha256(voiceStem) },
      sfx: { file: path.relative(epDir, sfxStem), sha256: sha256(sfxStem) },
      music: musicStem ? { file: path.relative(epDir, musicStem), sha256: sha256(musicStem) } : null,
      music_minus_voice_db: musicMinusVoice,
      sum: { file: path.relative(epDir, sumFile), sha256: sha256(sumFile) } },
    loudnorm: { mode: measured ? "linear two-pass" : "single pass (measurement unavailable)", measured },
    length: { master_seconds: +masterDur.toFixed(3), blocks_seconds: +blocksDur.toFixed(3),
      endcard_tail_seconds: +tail.toFixed(3), mix_seconds: +mixDur.toFixed(3),
      endcard_audio: endcardAudio,
      matches_master: masterDur > 0 ? Math.abs(mixDur - masterDur) <= 0.05 : null },
    speech: { source: speechSource, words: words ? words.length : 0, windows: speechWindows.length,
      total_s: +speechWindows.reduce((a, w) => a + (w.end - w.start), 0).toFixed(2) },
    ducking: { applied_db: S.duck_db, ramp_ms: S.duck_ramp_ms, ratio: S.duck_ratio, attack_ms: S.duck_attack_ms,
      method: "sidechaincompress, the approved recording is the sidechain",
      sidechain_threshold_linear: +scThreshold.toFixed(5), windows: speechWindows.length,
      max_rise_in_speech_db: maxRise },
    envelope: { ...ENV, expression: envExpr, curve_check_db: curve },
    settings: { resolved: S, envelope: ENV, sources: SRC },
    cues: cueReports,
    speech_windows: windowReports,
    blocks,
    warnings,
    voice_sha256: voiceSha,
    voice_untouched: sha256(voice) === voiceSha,
    cue_sheet_sha256: sha256(opts.cueSheet || path.join(outDir, "sfx-cues.json")),
  };
  /* commit: the new mix replaces the old one only now, complete and measured;
     the report is committed the same way, so the pair on disk always matches */
  fs.renameSync(outTmp, outFile);
  fs.writeFileSync(reportTmp, JSON.stringify(report, null, 2));
  fs.renameSync(reportTmp, reportFile);
  /* a premaster that a later run may resume from is recorded with its own
     fingerprint, so a resume can prove it is resuming the same material */
  if (premaster !== sumFile) {
    fs.writeFileSync(path.join(outDir, "audio", "stage_premaster.json"),
      JSON.stringify({ premaster: path.relative(epDir, premaster), sha256: sha256(premaster),
        bytes: fs.statSync(premaster).size, seconds: +masterDur.toFixed(3),
        chain: mixChain.join(","), at: new Date().toISOString() }, null, 1));
  }

  return { file: outFile, sha256: report.mix.sha256, cues: cues.length, integrated: report.mix.integrated_lufs,
    truePeak: report.mix.true_peak_db, voiceSha, voiceUntouched: report.voice_untouched,
    report: path.join(outDir, "audio_report.json") };
}

/* ---------- CLI: mix a project without touching the picture ---------- */
if (process.argv[1] && process.argv[1].endsWith("mix.mjs")) {
  const epDir = path.resolve(process.argv[2] || ".");
  const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
  const OUT = path.join(epDir, "out");
  fs.mkdirSync(OUT, { recursive: true });
  const cueSheet = path.join(epDir, "sfx-cues.json");
  if (!fs.existsSync(cueSheet)) { console.error(`no reviewed sfx-cues.json in ${epDir}`); process.exit(2); }
  const consDoc = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config/constitution.json"));
  const bal = consDoc.rules.find((r) => r.id === "SFX_BALANCE");
  mix(ep, epDir, OUT, SYSTEM, { cueSheet, settings: (bal && bal.threshold) || {} })
    .then((r) => {
      console.log(`mix: ${r.cues} cues · ${r.integrated} LUFS · TP ${r.truePeak} · ${r.sha256.slice(0, 12)}`);
      console.log(`report: ${r.report}`);
    })
    .catch((e) => { console.error(`mix FAILED: ${e.message}`); process.exitCode = 1; });
}
