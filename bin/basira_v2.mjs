#!/usr/bin/env node
/* Basira v2 — one command builds a whole episode from one manifest.
 *
 *   node bin/basira.mjs <episodeDir> [--only=frames|render|mix|encode|assemble|gate] [--blocks=b01,b02]
 *   Each stage fits in a short session and leaves a checkpoint on disk:
 *     --only=mix     blocks + master + audio mix  -> out/master.mp4, out/mix.m4a
 *     --only=encode  x264 pass 1 (skipped if its log is newer than the master)
 *                    then pass 2 -> out/<film>
 *   node bin/basira.mjs <episodeDir> --gate-only    # gate an already rendered out/episode.mp4, no re-render
 *
 * <episodeDir>/episode.json is the only contract:
 *   { id, fps, width, height, approvedAudio, endCard, subscribe:{file,at:[s],width},
 *     assets:{logo}, blocks:[ { id, plate, seconds, srcFps, audioStart,
 *                               titles:[{text,gold,in,out}], elements:[{svg,in,out,x,y,s}] } ] }
 *
 * Plates stay MP4 on disk. The system decodes each plate to a frame cache once
 * (out/frames/<block>/), then renders against it; nothing asks the project to
 * ship image sequences.
 */
import fs from "node:fs";
import { persistEpisode } from "../engine/episode_persist.mjs";
import { bindReport, reportUsable as renderReportUsable } from "../engine/render_report_binding.mjs";
import { countFrames as remeasureFrames, scanBlackGaps as remeasureGaps } from "../engine/film_remeasure.mjs";
import { spawnSync } from "node:child_process";
import { buildGateAuditEntry, appendGateAuditEntry } from "../engine/gate_audit.mjs";
import { resolveEndCardStrict, readRegistry, assertAuthoritativeSet, endcardCacheState } from "../engine/endcard.mjs";
import { filmAudioBitrateK, filmAudioArgs, prepareFilmAudio } from "../engine/encode_audio.mjs";
import { carriedBlocksFrom } from "../engine/build_report.mjs";
import { normaliseMaterials } from "../engine/materials.mjs";
import { assertCovered } from "./material_coverage.mjs";
import { journalName, codeDigest, inputsDigest, measurementDigest } from "../engine/gate_journal.mjs";
import { seal, sealed, verifySeal, appendSealed } from "../engine/evidence_seal.mjs";
import { downgradeFast } from "../engine/gate_mode.mjs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startServer } from "../engine/server.mjs";
import { launch } from "../engine/browser.mjs";
import { loadConstitution, runGate, summarize } from "./constitution_v2.mjs";
import { startManifest, addOutput } from "./build_manifest.mjs";
import { verifyReport } from "./report.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM = path.resolve(HERE, "..");

/* The owner's rule (2027-01-01): the build does not start until every
 * authoritative closer exists and matches its registered sha256. A registry
 * that cannot be read is a refusal, not an empty list. */
// an episode may declare its own registry (fixtures do); the system registry is
// the default, and it is never skipped — a missing declaration is not "no registry"
/* the project's own registry first: a project that carries asset_registry.json is
 * answering for its own assets, and reading the machine's registry instead was how a
 * cleanroom film got judged against Roanoke's library (independent review, 2 Jan 2027) */
const registryPath = () => {
  if (EP && EP.registry) return path.resolve(epDir, EP.registry);
  const own = path.join(epDir, "asset_registry.json");
  if (fs.existsSync(own)) return own;
  return path.join(SYSTEM, "registry", "ASSET_REGISTRY_v2.8.json");
};
const CLOSER_SEARCH_DIRS = () => [path.join(SYSTEM, "assets", "fixed", "cards"), path.join(SYSTEM, "assets", "fixed"), path.join(epDir, "public"), epDir];
function requireAuthoritativeSet() {
  try {
    const reg = readRegistry(registryPath(), fs);
    return assertAuthoritativeSet(reg, { fsImpl: fs, pathImpl: path, searchDirs: CLOSER_SEARCH_DIRS() });
  } catch (e) {
    console.error(`FAIL ${e.code || "ENDCARD_REGISTRY_UNREADABLE"}: ${e.message}`);
    process.exit(1);
  }
}
const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const EP = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
/* Preflight, before anything renders: a time that cannot draw, or an anchor
 * written in absolute seconds where the block expects its own, is a data error
 * that must stop the build. Two titles were declared in 30.18 / out 30 that way
 * and neither ever appeared on the film; the only trace was a gate item weeks
 * later. Every title and element is checked here, and a bad one throws. */
{
  const problems = [];
  let t0 = 0;
  for (const b of EP.blocks || []) {
    const dur = Number(b.seconds) || 30;
    for (const el of b.elements || []) {
      if (typeof el.in === "number" && typeof el.out === "number" && !(el.out > el.in))
        problems.push(`${b.id}: element ${el.id || el.type} out ${el.out} is not after in ${el.in}`);
    }
    for (const t of b.titles || []) {
      if (!(Number(t.out) > Number(t.in)))
        problems.push(`${b.id}: title «${t.text}» out ${t.out} is not after in ${t.in}`);
      const a = t.anchor || {};
      if (a.at != null && (a.at < 0 || a.at > dur + 0.001))
        problems.push(`${b.id}: title «${t.text}» anchor.at ${a.at} is outside the block (0..${dur}) — absolute and relative seconds are mixed`);
    }
    t0 += dur;
  }
  if (problems.length) throw new Error(`episode.json preflight failed:\n  ` + problems.slice(0, 8).join("\n  "));
}
/* The owner's law (1 Jan 2027): the build runs on one pinned words alignment, and
 * that alignment has to be complete and measured on the voice. No pin, no file, a
 * changed file, an untimed word or an estimated time all stop the build here —
 * before a frame, a title or an element is placed. */
{
  const pin = EP.wordsAlignment;
  if (!pin || !pin.file) throw new Error("WORDS_ALIGNMENT_COMPLETE: episode.json declares no wordsAlignment {file, sha256} — the build will not run on an unpinned alignment");
  const f = path.join(epDir, pin.file);
  if (!fs.existsSync(f)) throw new Error(`WORDS_ALIGNMENT_COMPLETE: the pinned alignment ${pin.file} is not there — the build stops before anything is placed`);
  const sha = crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
  if (pin.sha256 && sha !== pin.sha256) throw new Error(`WORDS_ALIGNMENT_COMPLETE: ${pin.file} is not the file this episode was pinned to (pinned ${String(pin.sha256).slice(0,12)}, on disk ${sha.slice(0,12)}) — a different alignment means different times`);
  const doc = JSON.parse(fs.readFileSync(f, "utf8"));
  const toks = Array.isArray(doc.tokens) ? doc.tokens : [];
  if (!toks.length) throw new Error(`WORDS_ALIGNMENT_COMPLETE: ${pin.file} carries no tokens — nothing can be placed on it`);
  /* Owner's law (1 Jan 2027 23:15): the 100% rule binds CONTENT words. A function
   * word may stay unverified — FUNCTION_UNRESOLVED — provided it is named and never
   * anchors anything. This guard was counting all 24 and stopping the build on 21
   * words the law allows, which is the same disagreement the constitution had. */
  const untimedAll = toks.filter((t) => !Number.isFinite(t.start) || !Number.isFinite(t.end) || t.status === "unverified" || t.status === "FUNCTION_UNRESOLVED" || t.estimated === true);
  const untimed = untimedAll.filter((t) => t.status !== "FUNCTION_UNRESOLVED" && t.kind !== "function");
  const fnWords = untimedAll.filter((t) => t.status === "FUNCTION_UNRESOLVED" || t.kind === "function");
  /* the allowance is the rule's number: 0 unless the constitution says otherwise */
  /* read the rule here rather than after this point in the file: CONS_DOC is defined
   * below, and reaching for it here stopped every build (caught by running the gate,
   * 2 Jan 2027) */
  const wacDoc = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config/constitution.json") || "{}");
  const wacThreshold = ((wacDoc.rules || []).find((r) => r.id === "WORDS_ALIGNMENT_COMPLETE") || {}).threshold || {};
  const maxUntimed = Number(wacThreshold.max_untimed_content_words ?? 0);
  if (untimed.length > maxUntimed) {
    const words = untimed.slice(0, 5).map((t) => t.text || t.w || "?").join("، ");
    throw new Error(`words alignment incomplete: ${untimed.length} of ${toks.length} words have no measured time in ${pin.file} (${words}…) — WORDS_ALIGNMENT_COMPLETE: no title or element may be placed on this file`);
  }
  if (fnWords.length) console.log(`alignment: ${fnWords.length} function word(s) unverified and barred from anchoring (${fnWords.slice(0, 5).map((t) => t.text).join("، ")}…)`);
}
// The materials list may be declared explicitly, or live in the default file
// beside the episode. A declared `materialsSource` is the project saying where
// its list is: reading the default file instead would grade a different list
// than the one the episode points at.
{
  const declared = EP.materialsSource || null;
  const candidates = declared ? [declared] : (EP.materials ? [] : ["materials_manifest.json"]);
  for (const rel of candidates) {
    const mf = path.resolve(epDir, rel);
    if (!fs.existsSync(mf)) {
      // a declared list that is not there is a defect the gate must see, not a
      // reason to fall back to a file the episode never named
      EP.materialsSourceError = `materialsSource "${rel}" is declared but not on disk`;
      console.error(EP.materialsSourceError);
      continue;
    }
    try {
      const raw = JSON.parse(fs.readFileSync(mf, "utf8"));
      EP.materials = normaliseMaterials(Array.isArray(raw) ? raw : raw.materials || []);
      EP.materialsSource = rel;
    } catch (e) {
      EP.materialsSourceError = `materialsSource "${rel}" is unreadable: ${e.message}`;
      console.error(EP.materialsSourceError);
    }
  }
}
const CFG = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config.json"));
// the mix takes its numbers from the same rule file the gate reads
const CONS_DOC = loadConstitution(path.join(SYSTEM, "config", "constitution.json"));
const SFX_RULE = CONS_DOC.rules.find((r) => r.id === "SFX_BALANCE");
const SFX_SETTINGS = (SFX_RULE && SFX_RULE.threshold) || {};
const OUT = path.join(epDir, "out");

// The build manifest opens before anything is rendered: every input is hashed
// at the moment the build starts to use it, not remembered afterwards.
const MANIFEST = path.join(OUT, "BUILD_MANIFEST.json");
if (!fs.existsSync(MANIFEST) && fs.existsSync(OUT)) {
  const m = startManifest({ systemDir: SYSTEM, episodeDir: epDir, outDir: OUT, filmName: "episode.mp4" });
  console.error(`[basira] build manifest opened: ${path.basename(m.file)} — ${Object.keys(m.doc.inputs).length} system inputs, ${Object.keys(m.doc.episode_inputs).length} episode inputs`);
}

const FRAMES = path.join(OUT, "frames");
const CHUNKS = path.join(OUT, "chunks");
for (const d of [OUT, FRAMES, CHUNKS]) fs.mkdirSync(d, { recursive: true });
const FPS = EP.fps || 30, W = EP.width || 1920, H = EP.height || 1080;
const sha256 = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

const log = (...a) => console.log("[basira]", ...a);
const run = (cmd, a) => new Promise((res, rej) => {
  const p = spawn(cmd, a, { stdio: ["ignore", "ignore", "pipe"] });
  let e = ""; p.stderr.on("data", (d) => (e += d));
  p.on("close", (c) => (c === 0 ? res(e) : rej(new Error(`${cmd} exited ${c}: ${e.slice(-500)}`))));
});
const runOut = (cmd, a) => new Promise((res, rej) => {
  const p = spawn(cmd, a, { stdio: ["ignore", "pipe", "pipe"] });
  let o = "", e = "";
  p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (e += d));
  p.on("close", (c) => (c === 0 ? res(o) : rej(new Error(`${cmd} exited ${c}: ${e.slice(-500)}`))));
});

/* ---- 1. frame cache: plate MP4 -> frames, once per block ------------------ */
async function frames(block) {
  const dir = path.join(FRAMES, block.id);
  fs.mkdirSync(dir, { recursive: true });
  const have = fs.readdirSync(dir).filter((f) => f.startsWith("f_")).length;
  const need = Math.ceil(block.seconds * (block.srcFps || 25));
  /* the plate is a stock clip of seven to ten seconds and a block is thirty:
   * decoding the plate once gave ten seconds of picture and twenty of nothing,
   * and the film was black behind every element and every title past ten
   * seconds. The plate now loops to fill the block, and the count that goes to
   * the page is the number of frames on disk, never the number we asked for —
   * a page told 900 frames against 250 on disk asks for a file that is not
   * there and draws nothing at all. */
  if (have >= need) return have;
  // decoding is the longest silent step in a run: it says how much is left, so a
  // working render cannot be mistaken for a stalled one
  log(`${block.id}: decoding ${need} frames from ${block.plate}${have ? ` (${have} already there)` : ""}`);
  const plate = path.resolve(epDir, block.plate);
  if (!fs.existsSync(plate)) throw new Error(`plate missing: ${block.plate}`);
  await run("ffmpeg", ["-v", "error", "-y", "-stream_loop", "-1", "-i", plate,
    "-frames:v", String(need),
    "-vf", `fps=${block.srcFps || 25},scale=${W}:${H}:flags=lanczos`,
    "-q:v", "3", path.join(dir, "f_%04d.jpg")]);
  block.frameCount = fs.readdirSync(dir).filter((f) => f.startsWith("f_")).length;
  log(`${block.id}: ${block.frameCount} frames decoded`);
  /* a plate that stops short of the block is a black tail, and a black tail is
   * not something the render may discover for itself: it fails here, before a
   * frame is spent, with the two numbers that disagree. */
  if (block.frameCount < need)
    throw new Error(`${block.id}: ${block.frameCount} frames decoded for a ${block.seconds}s block at ${block.srcFps || 25} fps, ${need} needed — the plate does not cover the block`);
  return block.frameCount;
}

/* ---- 2. no auto-filled graphics: every element is declared in the brief ----
 * This used to top a block up from a POOL of placeholder shapes when it had
 * fewer titles than the motion floor. A pool counter carried a printed year
 * that nobody declared, so a quiet block could put an invented number on
 * screen. A graphic now comes from the brief or it does not exist: the floor is
 * a gate question (GAP), answered by measuring the film, never by inventing an
 * element. */
function schedule(block) {
  return block.elements || [];
}

/* ---- 3. render one block (chunked, resumable, never crashes the run) ------ */

// One encoder, with every failure mode wired: spawn error, stdin EPIPE, and a
// non-zero exit all turn into a thrown block error instead of an unhandled
// process kill. Writes respect backpressure so the pipe is never flooded.
function startEncoder(out, logFile) {
  const ff = spawn("ffmpeg", ["-y", "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-threads", "1", out],
    { stdio: ["pipe", "ignore", "pipe"] });
  const logStream = fs.createWriteStream(logFile, { flags: "a" });
  logStream.write(`\n=== ${new Date().toISOString()} encoder start -> ${path.basename(out)}\n`);
  const st = { failed: null, exited: null, err: "" };
  ff.stderr.on("data", (d) => { st.err += d; logStream.write(d); });
  ff.stdin.on("error", (e) => { st.failed = st.failed || new Error(`ffmpeg stdin: ${e.message}`); });
  ff.on("error", (e) => { st.failed = st.failed || new Error(`ffmpeg spawn: ${e.message}`); });
  ff.on("exit", (code, signal) => {
    st.exited = { code, signal };
    logStream.write(`=== encoder exit code=${code} signal=${signal}\n`);
    if (code !== 0 && !st.failed)
      st.failed = new Error(`ffmpeg exited ${code}${signal ? ` signal ${signal}` : ""}: ${st.err.slice(-400)}`);
  });
  st.write = async (buf) => {
    if (st.failed) throw st.failed;
    const ok = ff.stdin.write(buf);
    if (ok) return;
    await new Promise((res, rej) => {
      const cleanup = () => {
        ff.stdin.off("drain", onDrain); ff.off("exit", onExit); ff.stdin.off("error", onExit);
      };
      const onDrain = () => { cleanup(); res(); };
      const onExit = () => { cleanup(); rej(st.failed || new Error("ffmpeg died while writing a frame")); };
      ff.stdin.once("drain", onDrain); ff.once("exit", onExit); ff.stdin.once("error", onExit);
    });
    if (st.failed) throw st.failed;
  };
  st.end = () => new Promise((res, rej) => {
    const finish = () => (st.exited && st.exited.code !== 0 ? rej(st.failed || new Error("ffmpeg failed")) : res());
    ff.stdin.end();
    if (st.exited) return finish();
    ff.once("exit", finish);
    ff.once("error", (e) => rej(st.failed || e));
  });
  st.closeLog = () => { try { logStream.end(); } catch {} };
  return st;
}

// Renders one chunk. Throws a plain Error on any encoder or page failure.
async function renderChunk(page, t0, t1, out0, logFile) {
  const out = out0.replace(/\.mp4$/, ".part.mp4");
  if (fs.existsSync(out)) fs.rmSync(out, { force: true });
  const enc = startEncoder(out, logFile);
  try {
    for (let f = Math.round(t0 * FPS); f < Math.round(t1 * FPS); f++) {
      const t = f / FPS;
      await page.evaluate((s) => window.prepare(s), t);
      await page.evaluate((s) => window.seekTo(s), t);
      let buf = null;
      for (let attempt = 0; attempt < 3 && !buf; attempt++) {
        try { buf = await page.screenshot({ type: "jpeg", quality: 92 }); }
        catch (e) { if (attempt === 2) throw e; await new Promise((r) => setTimeout(r, 120)); }
      }
      await enc.write(buf);
    }
    await enc.end();
    // A chunk that encoded is not a chunk with a picture in it. One chunk of
    // b12 encoded ten seconds of black at 61 kb/s while every other chunk in
    // the build sat between 4,300 and 7,800 kb/s, the length check passed it,
    // and the film went out with ten seconds of nothing. So the chunk is read
    // back: if it carries no picture where its own plate does, it is not a
    // chunk, it is a failed capture, and the retry path takes it.
    await assertChunkHasPicture(out, t0, t1, blockPlateOf(out0, EP.blocks, epDir));
    fs.renameSync(out, out0);
  } finally { enc.closeLog(); }
}

// A block retries from its last good chunk, a bounded number of times. Every
// attempt is recorded so build_log says exactly why a block failed.
async function renderBlock(page, block, chunkSeconds, attempts = 3) {
  const todo = [];
  const chunkDur = async (f) => new Promise((res) => {
    const pr = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]);
    let o = ""; pr.stdout.on("data", (d) => (o += d));
    pr.on("close", () => res(parseFloat(o.trim()) || 0));
    pr.on("error", () => res(0));
  });
  for (let t = 0; t < block.seconds; t += chunkSeconds) {
    const t1 = Math.min(block.seconds, t + chunkSeconds);
    const f = path.join(CHUNKS, `${block.id}_${String(Math.round(t * 1000)).padStart(6, "0")}.mp4`);
    // a chunk counts as done only when it is there AND its length is the length
    // it should have: a killed run leaves nothing half-written under the final
    // name, but a truncated file must not pass as a checkpoint either
    if (!fs.existsSync(f)) { todo.push([t, t1, f]); continue; }
    const want = t1 - t;
    const got = await chunkDur(f);
    if (Math.abs(got - want) > 0.2) {
      log(`${block.id}: chunk ${path.basename(f)} is ${got.toFixed(2)}s, expected ${want.toFixed(2)}s — re-rendering it`);
      fs.rmSync(f, { force: true });
      todo.push([t, t1, f]);
    }
  }
  /* the chunk key: what this block's picture is made of. A change to its titles, its
   * elements, its plate, the settings or the code rebuilds it; a change elsewhere does
   * not (engine/chunk_key.mjs). */
  {
    const kf = keyFile(CHUNKS, block.id);
    const plateSha = (() => { try { const p = blockPlateOf(block); if (!p) return null;
      const m = (EP.materials || []).find((x) => x.path === p || (x.path || "").endsWith(String(p).split("/").pop()));
      return (m && m.sha256) || (fs.existsSync(path.resolve(epDir, p)) ? sha256(path.resolve(epDir, p)) : null); } catch { return null; } })();
    const currentKey = blockInputKey({ block, chunkSeconds, settingsFingerprint: (() => { try { const b = JSON.parse(fs.readFileSync(path.join(OUT, "build_settings.json"), "utf8")); return (b.video && b.video.fingerprint) || "none"; } catch { return "none"; } })(), codeDigest: codeDigest(SYSTEM), plateSha });
    const storedKey = readKey(kf, fs);
    const existing = fs.existsSync(CHUNKS) ? fs.readdirSync(CHUNKS).filter((f) => f.startsWith(block.id + "_") && f.endsWith(".mp4")).length : 0;
    const plan = chunkPlan({ currentKey, storedKey, chunkCount: existing });
    if (plan.rebuild) {
      log(`${block.id}: ${plan.why} — rebuilding its chunks`);
      if (storedKey) { const keep = path.join(CHUNKS, "history", `${block.id}_${storedKey.slice(0, 12)}`);
        try { fs.mkdirSync(keep, { recursive: true }); for (const f of fs.readdirSync(CHUNKS).filter((x) => x.startsWith(block.id + "_") && x.endsWith(".mp4"))) fs.renameSync(path.join(CHUNKS, f), path.join(keep, f)); } catch {} }
      else { for (const f of fs.readdirSync(CHUNKS).filter((x) => x.startsWith(block.id + "_") && x.endsWith(".mp4"))) { try { fs.rmSync(path.join(CHUNKS, f)); } catch {} } }
      try { fs.mkdirSync(CHUNKS, { recursive: true }); fs.writeFileSync(kf, currentKey + "\n"); } catch {}
      todo.length = 0;
      for (let t = 0; t < block.seconds; t += chunkSeconds) {
        const t1 = Math.min(block.seconds, t + chunkSeconds);
        todo.push([t, t1, path.join(CHUNKS, `${block.id}_${String(Math.round(t * 1000)).padStart(6, "0")}.mp4`)]);
      }
    }
  }
  const result = { id: block.id, status: "ok", chunks: todo.length, attempts: [], log: null };
  if (!todo.length) return result;
  const logDir = path.join(OUT, "logs");
  fs.mkdirSync(logDir, { recursive: true });
  result.log = path.relative(epDir, path.join(logDir, `${block.id}.ffmpeg.log`));
  await page.goto(`${page.__base}/engine/block.html?block=${block.id}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
  let i = 0;
  let tries = 0;
  while (i < todo.length) {
    const [t0, t1, out0] = todo[i];
    try {
      await renderChunk(page, t0, t1, out0, path.join(OUT, "logs", `${block.id}.ffmpeg.log`));
      tries = 0; i++;
    } catch (e) {
      tries++;
      result.attempts.push({ chunk: path.basename(out0), try: tries, at: new Date().toISOString(), reason: e.message.slice(0, 300) });
      log(`${block.id}: chunk ${path.basename(out0)} failed (try ${tries}): ${e.message.slice(0, 160)}`);
      if (tries >= attempts) {
        result.status = "failed";
        result.reason = e.message.slice(0, 300);
        return result;
      }
      await new Promise((r) => setTimeout(r, 500 * tries));
      try {
        await page.goto(`${page.__base}/engine/block.html?block=${block.id}`, { waitUntil: "networkidle" });
        await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
      } catch { /* the next attempt will fail loudly if the page is gone */ }
    }
  }
  log(`${block.id}: ${todo.length} chunk(s)`);
  return result;
}

import { cleanStage } from "./stage_clean.mjs";
import { assertChunkHasPicture, blockPlateOf } from "./chunk_guard.mjs";
import { blockInputKey, keyFile, readKey, chunkPlan } from "../engine/chunk_key.mjs";
import { systemReadSync } from "../engine/system_read.mjs";

/* ---- 3b. blocks only: concat each block's chunks, no audio, no master ----- */
async function assembleBlocks(timing = {}, blocks = EP.blocks) {
  const made = [];
  for (const b of blocks) {
    const files = fs.readdirSync(CHUNKS).filter((f) => f.startsWith(b.id + "_") && f.endsWith(".mp4") && !f.includes(".part.")).sort();
    if (!files.length) throw new Error(`no chunks for ${b.id}`);
    timing[b.id] = { chunks: files.length, chunk_seconds: EP.chunkSeconds || 10,
      rendered_seconds: +(files.length * (EP.chunkSeconds || 10)).toFixed(3) };
    const bl = path.join(OUT, `${b.id}.mp4`);
    /* a block file older than its newest chunk is stale and must be rebuilt: the
     * old check only asked whether the file existed, so a 10 s block file from an
     * earlier render outlived a 40 s re-render and the master was cut from it */
    const newestChunk = Math.max(...files.map((f) => fs.statSync(path.join(CHUNKS, f)).mtimeMs));
    const stale = fs.existsSync(bl) && fs.statSync(bl).mtimeMs < newestChunk;
    if (!fs.existsSync(bl) || stale) {
      if (stale) log(`${b.id}: block file older than its newest chunk — rebuilt`);
      const list = path.join(OUT, `${b.id}.txt`);
      fs.writeFileSync(list, files.map((f) => `file '${path.join(CHUNKS, f)}'`).join("\n") + "\n");
      await run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-an", bl]);
    }
    const prog = path.join(OUT, "blocks_done.json");
    let done = {};
    try { done = JSON.parse(fs.readFileSync(prog, "utf8")); } catch { done = {}; }
    done[b.id] = { at: new Date().toISOString(), chunks: files.length, bytes: fs.statSync(bl).size, sha256: sha256(bl) };
    addOutput(MANIFEST, bl);
    fs.writeFileSync(prog, JSON.stringify(done, null, 1));
    log(`${b.id}: block file ${path.basename(bl)} — ${files.length} chunk(s), video only`);
    made.push(bl);
  }
  return made;
}

/* ---- 4. assemble: blocks + end card + audio ------------------------------ */
async function assembleMix(timing = {}) {
  // A failed mix must not leave a previous mix in place for the gate to grade:
  // the stale mix artefacts are removed before anything is built. The film is
  // left alone here — the encode stage owns it.
  // a mix's own outputs are always rebuilt by this run, so they are never
  // checkpoints: no sourceTime here, they go whether they are fresh or not
  // assembly consumes the end card, so the approved set is a precondition here
  // and nowhere earlier: a block render is not a delivery (owner, 2027-01-01)
  requireAuthoritativeSet();
  const cleaned = cleanStage({ outDir: OUT, stage: "mix", filmName: EP.fileName || "episode.mp4", forceClean: args.includes("--force-clean") });
  for (const f of cleaned.removed) log(`stale artefact removed: ${path.join(path.basename(OUT), f)}`);
  for (const f of cleaned.forced) log(`--force-clean removed: ${path.join(path.basename(OUT), f)}`);
  if (cleaned.kept.length) log(`left alone (not this stage's output): ${cleaned.kept.join(", ")}`);
  const parts = [];
  for (const b of EP.blocks) {
    const files = fs.readdirSync(CHUNKS).filter((f) => f.startsWith(b.id + "_") && f.endsWith(".mp4") && !f.includes(".part.")).sort();
    if (!files.length) throw new Error(`no chunks for ${b.id}`);
    timing[b.id] = { chunks: files.length, chunk_seconds: EP.chunkSeconds || 10,
      rendered_seconds: +(files.length * (EP.chunkSeconds || 10)).toFixed(3) };
    const bl = path.join(OUT, `${b.id}.mp4`);
    const newest = Math.max(...files.map((f) => fs.statSync(path.join(CHUNKS, f)).mtimeMs));
    if (!fs.existsSync(bl) || fs.statSync(bl).mtimeMs < newest) {
      const list = path.join(OUT, `${b.id}.txt`);
      fs.writeFileSync(list, files.map((f) => `file '${path.join(CHUNKS, f)}'`).join("\n") + "\n");
      await run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-an", bl]);
    }
    parts.push(bl);
  }
  const card = (() => {
    try {
      const reg = readRegistry(registryPath(), fs);
      assertAuthoritativeSet(reg, { fsImpl: fs, pathImpl: path, searchDirs: CLOSER_SEARCH_DIRS() });
      return resolveEndCardStrict(EP, { fsImpl: fs, pathImpl: path, epDir, registry: reg });
    } catch (e) {
      console.error(`FAIL ${e.code || "ENDCARD_REGISTRY_UNREADABLE"}: ${e.message}`);
      process.exit(1);
    }
  })();
  const ec = card.absPath;
  const norm = path.join(OUT, "endcard.mp4");
  // the normalised card is a cache of one source file: if its stamp is absent or
  // names a different source sha, the cached file is not evidence and is rebuilt
  const stampPath = path.join(OUT, "endcard.src.json");
  const cache = endcardCacheState({ fsImpl: fs, normPath: norm, stampPath, srcSha256: card.sha256 });
  if (cache.state !== "fresh") {
    log(`endcard: rebuilding the normalised card — ${cache.why}`);
    // the end card's own sound is kept: the mix plays it over the end card's
    // seconds, and dropping it here would silence the end of the film
    await run("ffmpeg", ["-v", "error", "-y", "-i", ec,
      "-vf", `scale=${W}:${H},fps=${FPS}`, "-c:v", "libx264", "-preset", "medium", "-crf", "17",
      "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", norm]);
    fs.writeFileSync(stampPath, JSON.stringify({ src_sha256: card.sha256, id: card.id, normalised_at: new Date().toISOString() }, null, 2) + "\n");
  }
  parts.push(norm);
  const list = path.join(OUT, "episode.txt");
  fs.writeFileSync(list, parts.map((p) => `file '${p}'`).join("\n") + "\n");
  const master = path.join(OUT, "master.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-an", master]);
  // ---- mix stage: cues -> stems -> sum -> master. The approved recording is
  // only ever an input; it is never rewritten.
  const approved = path.resolve(epDir, EP.approvedAudio);
  const approvedSha = sha256(approved);
  // The cue sheet is a reviewed artefact that lives with the project. The build
  // never invents cues and never overwrites it. --auto-cues is for experiments
  // only and is documented as non-compliant: the gate rejects generated sheets.
  /* Item 5 (owner, 18:08): docs/SFX_CUES_APPROVED.json is the ONE sheet. The
   * build reads it directly and the mix derives each cue's block from its own
   * absolute time against the episode's block windows at run time — no derived
   * sheet, no second file. The project copy stays only as a fallback for an
   * older project that has no docs sheet. */
  /* The episode's own sheet wins. The system sheet was approved for one episode's
   * script — its cues sit at that script's times — so handing it to another project
   * is episode material leaking into the system (owner rule, 2 Jan 2027). A project
   * without its own sheet must say sfxCues: "system" in episode.json to borrow it,
   * and the log says so. */
  const docsCue = path.join(SYSTEM, "docs", "SFX_CUES_APPROVED.json");
  const ownCue = path.join(epDir, "sfx-cues.json");
  const borrowSystem = EP && EP.sfxCues === "system";
  const approvedCue = fs.existsSync(ownCue) ? ownCue : borrowSystem && fs.existsSync(docsCue) ? docsCue : null;
  if (!approvedCue) {
    throw new Error(`no sfx cue sheet: ${path.relative(process.cwd(), ownCue)} is not there and episode.json does not say sfxCues: "system". A cue sheet belongs to the episode it was approved for; borrowing the system one silently would put another script's cues on this film.`);
  }
  const cueSheet = path.join(OUT, "sfx-cues.json");
  const generatedCue = path.join(OUT, "sfx-cues.generated.json");
  const { generateCueSheet, mix } = await import("./mix.mjs");
  const autoCues = args.includes("--auto-cues");
  if (fs.existsSync(approvedCue)) {
    fs.copyFileSync(approvedCue, cueSheet);
    log(`sfx: ${approvedCue === ownCue ? "the episode's own cue sheet" : "the system cue sheet, borrowed by declaration"} used — ${JSON.parse(fs.readFileSync(cueSheet, "utf8")).length} cue(s)`);
  } else if (autoCues) {
    const wordsForCues = [path.join(epDir, "words_aligned_real_20261229.json"), path.join(epDir, "words_aligned.json")].find((q) => fs.existsSync(q)) || null;
    const gen = generateCueSheet({ ...EP, blocks: EP.blocks.map((b) => ({ ...b, elements: scheduledElements.get(b.id) || b.elements || [] })) }, SYSTEM, wordsForCues);
    fs.writeFileSync(generatedCue, JSON.stringify(gen, null, 1));
    log(`sfx: --auto-cues wrote ${gen.length} generated cue(s) to ${path.basename(generatedCue)} — NON-COMPLIANT, the gate will reject it`);
  } else {
    log("sfx: no approved sfx-cues.json in the project — the mix will carry the recording only, and SFX_SOURCED will FAIL");
  }
  let mixInfo = null;
  const sheetForMix = fs.existsSync(cueSheet) ? cueSheet : (fs.existsSync(generatedCue) ? generatedCue : null);
  try {
    if (!sheetForMix) throw new Error("no cue sheet (approved or generated)");
    mixInfo = await mix(EP, epDir, OUT, SYSTEM, { cueSheet: sheetForMix, settings: SFX_SETTINGS, runId: RUN_ID });
    log(`mix: ${mixInfo.cues} cues · ${mixInfo.integrated} LUFS · TP ${mixInfo.truePeak} dBFS · ${mixInfo.sha256.slice(0, 12)}`);
  } catch (e) {
    log(`mix FAILED: ${e.message}`);
    mixInfo = { error: e.message };
  }
  if (sha256(approved) !== approvedSha) throw new Error("approved audio changed during the run — refusing to continue");
  {
    const { collectAudio } = await import("./settings_v2.mjs");
    const snapFile = path.join(OUT, "build_settings.json");
    let snap = {};
    if (fs.existsSync(snapFile)) { try { snap = JSON.parse(fs.readFileSync(snapFile, "utf8")); } catch {} }
    snap.audio_gate = collectAudio(SYSTEM, epDir, OUT);
    snap.carried_video_build = {
      at: snap.at || null,
      video_fingerprint: snap.video ? snap.video.fingerprint : null,
      note: "البلوكات اتبنت ببصمة قسم الفيديو دي؛ البوابة بتتحقق منها بالبصمة ومش بتفترضها",
    };
    fs.writeFileSync(snapFile, JSON.stringify(snap, null, 2));
    log(`audio settings fingerprint: ${snap.audio_gate.fingerprint.slice(0, 16)}`);
  }
  const audio = mixInfo && !mixInfo.error ? mixInfo.file : approved;
  log(`mix stage done: ${path.relative(epDir, audio)} — encode is a separate stage`);
  return { master, audio };
}

/* ---- 4b. encode: x264 over the assembled master -------------------------- */
// Two passes of x264 do not fit in one short session on a small machine, so
// each pass is a checkpoint on disk. Nothing about the encode changes: same
// preset, same bitrate, same filter chain — only when the work is allowed to
// stop and resume.
async function assembleEncode() {
  const filmName = EP.fileName || "episode.mp4";
  const film = path.join(OUT, filmName);
  // the master a run encodes is named by MASTER when the build must not touch
  // an older master that is already on disk under the default name
  const master = process.env.MASTER ? path.resolve(process.env.MASTER) : path.join(OUT, "master.mp4");
  if (!fs.existsSync(master)) throw new Error(`encode: no ${path.basename(master)} — run --only=mix first`);
  const mixed = path.join(OUT, "mix.m4a");
  const audio = fs.existsSync(mixed) ? mixed : path.resolve(epDir, EP.approvedAudio || "");
  if (!audio || !fs.existsSync(audio)) throw new Error("encode: no mix and no approved audio to mux");
  /* A mix on disk is only the mix the report describes. If out/mix.m4a is older
   * than the report that measured it — or was produced before the limiter was in
   * the chain — the film would be muxed with audio no gate ever measured. The
   * encode refuses a stale mix instead of shipping it. */
  if (audio === mixed) {
    const repPath = path.join(OUT, "audio_report.json");
    if (!fs.existsSync(repPath)) throw new Error("encode: out/mix.m4a has no audio_report.json — re-run --only=mix");
    const rep = JSON.parse(fs.readFileSync(repPath, "utf8"));
    const now = sha256(mixed);
    const recorded = (rep.mix || {}).sha256;
    if (!recorded || recorded !== now) throw new Error(`encode: out/mix.m4a is not the mix in audio_report.json (file ${now.slice(0,12)} vs report ${String(recorded).slice(0,12)}) — re-run --only=mix`);
    const chain = String((rep.mix || {}).chain || (rep.loudnorm || {}).chain || "");
    if (!chain) throw new Error("encode: the mix on disk carries no recorded chain — the limiter cannot be proven, re-run --only=mix");
    if (!/alimiter/.test(chain)) throw new Error("encode: the measured mix was made without the limiter — re-run --only=mix");
  }
  // the master's own length, so the mix can be padded to it and the gate can
  // compare the film to it afterwards
  const masterSeconds = await new Promise((res) => {
    const p = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", master]);
    let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => res(parseFloat(o.trim()) || 0)); p.on("error", () => res(0));
  });
  const k = EP.videoBitrateK || 3500, plog = path.join(OUT, "x264pass");
  const p1 = plog + "-0.log";
  const p2done = path.join(OUT, "x264pass-2.done");
  const mtime = (f) => (fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0);
  const srcTime = Math.max(mtime(master), mtime(audio));

  // the finished film is the last checkpoint: if it is newer than everything
  // that feeds it, the encode is already done and must not be repeated
  if (fs.existsSync(film) && mtime(film) >= srcTime && mtime(p2done) >= srcTime) {
    log(`encode: ${filmName} is already newer than master+mix — pass 1 and pass 2 skipped`);
  } else {
    // only what the master and the mix have outrun may go: a fresh pass-1 log
    // is a checkpoint, and deleting it would redo the analysis every session
    const ec = cleanStage({ outDir: OUT, stage: "encode", filmName, forceClean: args.includes("--force-clean"), sourceTime: srcTime });
    for (const f of ec.removed) log(`stale artefact removed: ${path.join(path.basename(OUT), f)}`);
    if (ec.kept_fresh.length) log(`kept (newer than the master and the mix): ${ec.kept_fresh.join(", ")}`);
    // pass 1 is a checkpoint only when it finished: a killed run leaves a
    // newer but incomplete stats file, and pass 2 then dies inside libx264.
    // The marker is written after ffmpeg exits clean, and it names the master
    // it was built from, so a different master invalidates it.
    const p1done = path.join(OUT, "x264pass-1.done");
    let p1ok = false;
    if (fs.existsSync(p1done)) {
      try {
        const m = JSON.parse(fs.readFileSync(p1done, "utf8"));
        p1ok = m.master_sha256 === sha256(master) && fs.existsSync(p1);
      } catch { p1ok = false; }
    }
    if (p1ok) {
      log(`encode: pass 1 skipped — ${path.basename(p1done)} records a finished pass on this master`);
    } else {
      log("encode: pass 1 (analysis) starting");
      fs.rmSync(p1done, { force: true });
      const t0 = Date.now();
      await run("ffmpeg", ["-v", "error", "-y", "-i", master, "-c:v", "libx264", "-preset", "medium",
        "-b:v", `${k}k`, "-pass", "1", "-passlogfile", plog, "-an", "-f", "null", "-",
        // this machine has 1 GB of RAM: x264's default thread count is chosen
        // from the CPU count and is killed by the OOM reaper at 1080p. The
        // thread count is a resource setting, not a quality one — the bitrate,
        // preset and filter chain are unchanged.
        "-threads", "2", "-x264-params", "threads=2:lookahead-threads=1"]);
      fs.writeFileSync(p1done, JSON.stringify({ at: new Date().toISOString(), master_sha256: sha256(master) }, null, 1));
      log(`encode: pass 1 done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    }
    /* the film's audio is limited and MEASURED before the picture encode: the
     * encoder moves the true peak, so a fixed limiter cannot hold the ceiling */
    let audioForFilm = audio;
    try {
      const prepared = path.join(OUT, "film_audio_limited.wav");
      const res = prepareFilmAudio({
        run: (cmd, args) => spawnSync(cmd, args, { encoding: "utf8" }),
        input: audio, out: prepared,
        ceilingDb: (() => {
          try {
            const doc = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config/constitution.json"));
            const r = (doc.rules || []).find((x) => x.id === "TRUE_PEAK");
            const v = r && (typeof r.threshold === "number" ? r.threshold : r.threshold && r.threshold.db);
            return Number.isFinite(Number(v)) ? Number(v) : -1.5;
          } catch { return -1.5; }
        })(),
        log,
      });
      audioForFilm = prepared;
      log(`encode: film audio prepared — TP ${res.true_peak_db} dBTP at limit ${res.limit_db} (attempt ${res.attempts})`);
    } catch (e) {
      log(`encode: the film's audio could not be prepared: ${e.message}`);
      throw e;
    }
    log("encode: pass 2 (the film) starting");
    const t1 = Date.now();
    // what the mix actually is decides whether the film copies or re-encodes it
    let aCodec = "";
    try {
      const pr = spawnSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_name", "-of", "json", audio], { encoding: "utf8" });
      aCodec = ((JSON.parse(pr.stdout || "{}").streams || [])[0] || {}).codec_name || "";
    } catch { aCodec = ""; }

    await run("ffmpeg", ["-v", "error", "-y", "-i", master, "-i", audioForFilm, "-map", "0:v", "-map", "1:a",
      "-c:v", "libx264", "-preset", "medium", "-b:v", `${k}k`, "-pass", "2", "-passlogfile", plog,
      "-pix_fmt", "yuv420p", ...filmAudioArgs({ codec: aCodec, bitrateK: filmAudioBitrateK(EP),
        truePeakCeilingDb: (() => {
          /* the ceiling is the constitution's number, not one typed in the encoder */
          try {
            const doc = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config/constitution.json"));
            const r = (doc.rules || []).find((x) => x.id === "TRUE_PEAK");
            const v = r && (typeof r.threshold === "number" ? r.threshold : r.threshold && r.threshold.db);
            return Number.isFinite(Number(v)) ? Number(v) : -1.5;
          } catch { return -1.5; }
        })() }), "-movflags", "+faststart", film,
      "-threads", "2", "-x264-params", "threads=2:lookahead-threads=1"]);
    fs.writeFileSync(p2done, JSON.stringify({ at: new Date().toISOString(), master_sha256: sha256(master), audio_sha256: sha256(audio) }, null, 1));
    log(`encode: pass 2 done in ${((Date.now() - t1) / 1000).toFixed(1)}s`);
    const filmSeconds = await new Promise((res) => {
      const p = fs.existsSync(film) ? spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", film]) : null;
      if (!p) return res(0);
      let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => res(parseFloat(o.trim()) || 0)); p.on("error", () => res(0));
    });
    log(`encode: film ${filmSeconds.toFixed(3)}s vs master ${masterSeconds.toFixed(3)}s — ${Math.abs(filmSeconds - masterSeconds) <= 0.05 ? "equal" : "DIFFERS"}`);
  }
  {
    // the film is bound to this build: its own hash and the hash of everything
    // that produced it are written next to the settings, and the gate refuses
    // any film whose hash is not the one recorded here
    const { collectFilm, collectFilmInputs, collectGateCode } = await import("./settings_v2.mjs");
    const snapFile = path.join(OUT, "build_settings.json");
    let snap = {};
    if (fs.existsSync(snapFile)) { try { snap = JSON.parse(fs.readFileSync(snapFile, "utf8")); } catch {} }
    snap.film_inputs = collectFilmInputs(SYSTEM, epDir);
    snap.gate_code = collectGateCode(SYSTEM);
    snap.film = collectFilm(film);
    snap.run_id = RUN_ID;
    /* what the encoder was asked for, so the master's audio can be judged against the
     * approved setting rather than against a rate the signal decides */
    snap.audio = { ...(snap.audio || {}), bitrate_k: filmAudioBitrateK(EP), codec: "aac", sample_rate: 48000 };
    fs.writeFileSync(snapFile, JSON.stringify(snap, null, 2));
    log(`film bound: ${snap.film.sha256.slice(0, 12)} · inputs ${snap.film_inputs.fingerprint.slice(0, 12)}`);
  }
  return film;
}

// the whole assembly in one call, kept for --only=all and --only=assemble
async function assemble(timing = {}) {
  await assembleMix(timing);
  return assembleEncode();
}

/* ---- 5. gate on the produced file ---------------------------------------- */
// The gate has no rule list of its own: every check comes from
// config/constitution.json through bin/constitution.mjs.
async function gate(film) {
  const consFile = path.join(SYSTEM, "config", "constitution.json");
  const doc = loadConstitution(consFile);

  const probe = JSON.parse(await runOut("ffprobe", ["-v", "error", "-show_entries",
    "format=duration,size:stream=width,height,nb_frames", "-of", "json", film]));
  // how long the approved recording is, so the film can be compared to it
  let approvedAudioDuration = null;
  if (EP.approvedAudio) {
    const ap = path.resolve(epDir, EP.approvedAudio);
    if (fs.existsSync(ap)) {
      try {
        const pj = JSON.parse(await runOut("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "json", ap]));
        approvedAudioDuration = parseFloat(pj.format.duration) || null;
      } catch { approvedAudioDuration = null; }
    }
  }
  const video = (probe.streams || []).find((s) => s.width) || {};
  const dur = +probe.format.duration;
  // Count the frames that are actually in the file. nb_frames in the header is
  // often absent, and duration x fps rounds a real film into a false failure: a
  // 923.818s film at 30 fps gives 27715 while the file holds 27714. The length
  // rule gets this number or nothing — it never estimates from the duration.
  const filmSha = sha256(film);
  const ctxCacheFile = path.join(OUT, `gate_ctx_${filmSha.slice(0, 12)}.json`);
  let ctxCache = {};
  if (fs.existsSync(ctxCacheFile)) { try { ctxCache = JSON.parse(fs.readFileSync(ctxCacheFile, "utf8")); } catch { ctxCache = {}; } }
  /* A cached measurement is only read when its seal proves the tool produced it
   * on this film with this code. An entry edited by hand — blackGaps: [] on a
   * black film — fails the seal and is thrown away: the gate measures again. */
  if (Object.keys(ctxCache).length && !verifySeal(ctxCache, filmSha, SYSTEM)) {
    log("evidence cache: seal missing or not this film's — discarded, measuring again");
    ctxCache = {};
  }
  const saveCtxCache = () => { try { fs.writeFileSync(ctxCacheFile, JSON.stringify(sealed(ctxCache, filmSha, SYSTEM))); } catch {} };
  log(`film sha256 ${filmSha.slice(0, 16)} · evidence cache ${fs.existsSync(ctxCacheFile) ? "present" : "new"}`);
  // the measured evidence step (bin/film_evidence.mjs) writes the film's own
  // numbers keyed by its hash; a gate run reads them instead of re-counting
  if (ctxCache.filmFrames == null) {
    const ev = path.join(OUT, "film_evidence", `${filmSha.slice(0, 16)}.json`);
    try { if (fs.existsSync(ev)) { const e = JSON.parse(fs.readFileSync(ev, "utf8")); if (e.measured && e.film_sha256 === filmSha && verifySeal(e, filmSha, SYSTEM)) { ctxCache.filmFrames = e.frames; saveCtxCache(); } } } catch {}
  }
  let filmFrames = ctxCache.filmFrames ?? null;
  if (filmFrames != null) log(`frames counted on film: ${filmFrames} (cached)`);
  if (filmFrames == null) try {
    const cj = JSON.parse(await runOut("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0",
      "-show_entries", "stream=nb_read_frames", "-of", "json", film]));
    const n = parseInt(((cj.streams || [])[0] || {}).nb_read_frames, 10);
    filmFrames = Number.isFinite(n) && n > 0 ? n : null;
    ctxCache.filmFrames = filmFrames; saveCtxCache();
  } catch { filmFrames = null; }
  log(`frames counted on film: ${filmFrames == null ? "measurement failed" : filmFrames}`);


  // Black-gap scan: a gap is a frame with nothing in it, not a frame whose
  // average is low. Dark scenes carry a candle, a ship on a dusk horizon, a
  // title — the ratio of black pixels calls all of those black. This asks the
  // brightest pixel in the frame instead, with the logo masked out because the
  // logo is always there and is not content.
  if (ctxCache.blackGaps == null) {
    const ev = path.join(OUT, "film_evidence", `${filmSha.slice(0, 16)}.json`);
    try { if (fs.existsSync(ev)) { const e = JSON.parse(fs.readFileSync(ev, "utf8")); if (e.gapsMeasured && e.film_sha256 === filmSha && verifySeal(e, filmSha, SYSTEM)) { ctxCache.blackGaps = e.blackGaps; saveCtxCache(); } } } catch {}
  }
  let blackGaps = ctxCache.blackGaps ?? null;
  /* the cache was only kept if its seal verified above; a fresh scan vouches for
   * itself. An empty list with no vouching is what a forged cache looks like. */
  let blackGapsVouched = blackGaps != null;
  if (blackGaps != null) log(`black gaps: ${blackGaps.length} (cached for this film, seal verified)`);
  if (blackGaps == null) try {
    const out = await new Promise((res, rej) => {
      const p = spawn("ffmpeg", ["-v", "error", "-i", film, "-vf",
        "drawbox=x=56:y=44:w=130:h=130:color=black:t=fill,signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-",
        "-an", "-f", "null", "-"], { stdio: ["ignore", "pipe", "pipe"] });
      let o = ""; p.stdout.on("data", (d) => (o += d));
      p.on("close", (c) => (c === 0 ? res(o) : rej(new Error("scan failed"))));
      p.on("error", rej);
    });
    // the floor and the allowed gap live in the rule, not in the episode: an
    // episode that could set its own black-frame threshold could pass itself
    const BLACK_RULE = CONS_DOC.rules.find((r) => r.id === "NO_BLACK_FRAMES") || {};
    const YMAX_FLOOR = Number((BLACK_RULE.threshold && BLACK_RULE.threshold.ymax_floor) ?? 32);
    const rows = [...out.matchAll(/pts_time:([\d.]+)[\s\S]*?YMAX=([\d.]+)/g)].map((m) => ({ t: +m[1], y: +m[2] }));
    blackGaps = [];
    // A gap the owner allowed is a deliberate fade: the picture ramps down. A
    // sudden cut to black is not a fade however short it is, and forty of them
    // in a row are forty defects, not forty allowed fades. Count the frames that
    // ramp down before the gap crosses the floor.
    const rampBefore = (i) => {
      let n = 0, prev = Infinity;
      for (let k = i - 1; k >= 0 && k >= i - 6; k--) {
        if (rows[k].y < YMAX_FLOOR) break;
        if (rows[k].y < prev) { n++; prev = rows[k].y; } else break;
      }
      return n;
    };
    let start = null, lastT = null, startIdx = null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.y < YMAX_FLOOR) { if (start == null) { start = r.t; startIdx = i; } lastT = r.t; }
      else if (start != null) {
        const end = +(lastT + 1 / (EP.fps || 30)).toFixed(3);
        blackGaps.push({ start, end, seconds: +(end - start).toFixed(3), sudden: rampBefore(startIdx) < 3 });
        start = null;
      }
    }
    if (start != null) blackGaps.push({ start, end: lastT, seconds: +(lastT - start).toFixed(3), sudden: rampBefore(startIdx) < 3 });
    log(`black gaps: ${blackGaps.length} (${blackGaps.reduce((x, g) => x + g.seconds, 0).toFixed(2)}s total, ${blackGaps.filter((g) => g.sudden).length} sudden, YMAX floor ${YMAX_FLOOR}, logo masked)`);
    ctxCache.blackGaps = blackGaps; saveCtxCache();
    blackGapsVouched = true;
  } catch { blackGaps = null; blackGapsVouched = false; }

  // A title's `in` is a time inside its block; spoken words are timed in the
  // film. The block's absolute start has to travel with the title, or the gate
  // compares two different clocks.
  const titles = [];
  let blockOffset = 0;
  for (const b of EP.blocks) {
    const start = Number.isFinite(Number(b.audioStart)) ? Number(b.audioStart) : blockOffset;
    for (const t of (b.titles || []))
      titles.push({ text: t.text, in: t.in, out: t.out, blockSeconds: b.seconds, block: b.id, blockStart: start });
    blockOffset = start + Number(b.seconds || 0);
  }

  let words = null;
  // The real alignment is the acoustic source: the cue sheet and the alignment
  // review both read it. The gate read the older words_aligned.json, so it
  // timed titles against a different set of word times than the sheet did.
  /* The alignment on disk may be the forced one (words_aligned_forced_*.json).
   * A hard-coded pair missed it, so the gate ran with no words at all and
   * TITLE_SYNC, BLOCK_BOUNDARIES and the dwell sentence check all reported
   * "no alignment" while the file sat in the project. The newest match wins. */
  const wCandidates = fs.readdirSync(epDir).filter((f) => /^words_aligned.*\.json$/i.test(f))
    .map((f) => ({ f: path.join(epDir, f), m: fs.statSync(path.join(epDir, f)).mtimeMs }))
    .sort((a, b) => b.m - a.m);
  const wFile = wCandidates.length ? wCandidates[0].f : path.join(epDir, "words_aligned.json");
  if (fs.existsSync(wFile)) {
    try {
      const w = JSON.parse(fs.readFileSync(wFile, "utf8"));
      // the real alignment file writes w / s / e, not word / start: reading only
      // the long names left every word undefined, and TITLE_SYNC could never run
      /* the forced alignment writes {tokens:[{text,start,end,status}]}; an older
       * sheet writes a bare array. Reading only .words crashed and left the gate
       * with no words at all. */
      const arrW = Array.isArray(w) ? w : (w.words || w.tokens || []);
      words = arrW.map((x) => ({ start: x.start ?? x.start_s ?? x.s, end: x.end ?? x.e,
        text: x.word ?? x.text ?? x.w, status: x.status })).filter((x) => x.text);
    } catch { words = null; }
  }

  // direction declaration comes from the renderer, not from the gate
  let rtlDeclared = null;
  const blockHtml = path.join(SYSTEM, "engine", "block.html");
  if (fs.existsSync(blockHtml)) {
    const h = fs.readFileSync(blockHtml, "utf8");
    const m = h.match(/<html[^>]*dir="([a-z]+)"/i);
    rtlDeclared = m ? m[1] : null;
  }

  // sentences derived from the word alignment: a sentence ends on . ! ? ؟ …
  let sentences = null;
  if (words) {
    sentences = [];
    let start = words[0].start;
    for (let i = 0; i < words.length; i++) {
      const end = i + 1 < words.length ? words[i + 1].start : words[i].start + 0.4;
      if (/[.!?؟…]$/.test((words[i].text || "").trim())) { sentences.push({ start, end }); start = end; }
    }
    if (start < (words[words.length - 1].start + 0.4)) sentences.push({ start, end: words[words.length - 1].start + 0.4 });
  }

  // glyph report: measured here, in the same fonts the film renders with
  let renderReport = ctxCache.renderReport ?? null;
  /* bound to the code that measured it and the film it measured (engine/render_report_binding.mjs) */
  { const u = renderReportUsable(renderReport, { code: measurementDigest(SYSTEM), film: sha256(film) });
    if (!u.ok && renderReport) { log(`render report discarded: ${u.why}`); renderReport = null; } }
  /* the measurement lives in the project as render_report.json; the gate reads it
   * from there, so a number a person can read is the number the gate uses
   * (independent review, 2 Jan 2027: it was written and never read) */
  if (!renderReport) {
    const rf = path.join(epDir, "render_report.json");
    if (fs.existsSync(rf)) {
      try {
        const fromDisk = JSON.parse(fs.readFileSync(rf, "utf8"));
        const u = renderReportUsable(fromDisk, { code: measurementDigest(SYSTEM), film: sha256(film) });
        if (u.ok) { renderReport = fromDisk; log("render report read from the project: bound to this code and this film"); }
        else log(`render report in the project is not usable: ${u.why}`);
      } catch (e) { log(`render report in the project is unreadable: ${e.message}`); }
    } else log("no render_report.json in the project — the glyph measurement has nothing to read");
  }
  if (renderReport) log(`title layer: cached for this film (${renderReport.in_film ? renderReport.in_film.result : "no in_film"})`);
  if (!renderReport && titles.length) {
    let srv = null, br = null;
    try {
      srv = await startServer({ systemRoot: SYSTEM, projectDir: epDir, port: 0 });
      const port = srv.port;
      /* A machine without a browser still gets a verdict on the film: the expected
       * layer needs playwright, the film's own ink does not (independent review,
       * 2 Jan 2027 — the gate died with "Cannot find module 'playwright-core'"). */
      try {
        br = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
      } catch (e) {
        br = null;
        console.error(`[gate] no browser (${String(e.message).split("\n")[0]}) — the titles are measured on the film alone`);
      }
      if (br) {
        const page = await br.newPage({ viewport: { width: 1920, height: 400 } });
        await page.goto(`http://127.0.0.1:${port}/engine/glyphcheck.html`, { waitUntil: "load" });
        await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });
        const list = titles.map((t) => ({ text: t.text, numeric: /^[0-9][0-9,.:%\s]*$/.test(String(t.text).trim()) }));
        renderReport = { titles: await page.evaluate((l) => window.checkTitles(l), list) };
      } else {
        renderReport = { titles: null, note: "no browser: the title list was not rendered, the film was measured alone" };
      }
      // titles, measured on the film itself: the expected layer is drawn by the
      // same page and compared with the film's own pixels at three moments
      try {
        const { titlesInFilm } = await import("./titlecheck.mjs");
        const tmpDir = path.join(OUT, "titlecheck");
        fs.mkdirSync(tmpDir, { recursive: true });
        const tRule = doc.rules.find((r) => r.id === "TITLE_IN_FILM");
        const onlyBlocks = FAST ? (EP.blocks || []).filter((_, i) => i % 2 === 0).map((b) => b.id) : null;
        renderReport.in_film = await titlesInFilm({ film, epDir, systemDir: SYSTEM, ep: EP, browser: br, port, tmpDir,
          thresholds: (tRule && tRule.threshold) || {}, onlyBlocks });
        log(`titles on film: ${renderReport.in_film.result} — ${renderReport.in_film.detail.slice(0, 90)}`);
      } catch (e) {
        renderReport.in_film = { result: "FAIL", detail: `title check failed to run: ${e.message}` };
      }
    } catch (e) {
      renderReport = { error: e.message };
      console.error("[gate] glyph check failed:", e.message);
    } finally {
      try { if (br) await br.close(); } catch {}
      try { if (srv) await new Promise((r) => srv.server.close(r)); } catch {}
    }
  }

  let blocksForGate = renderBlocks;
  if (!blocksForGate.length) {
    const prevLog = path.join(OUT, "build_log.json");
    if (fs.existsSync(prevLog)) {
      try { blocksForGate = (JSON.parse(fs.readFileSync(prevLog, "utf8")).blocks || []).map((b) => ({ ...b })); } catch {}
    }
  }
  /* A batch run rewrites build_log.json with its own blocks only, so the gate
   * saw one block and called the other 30 unrendered while 93 chunks were on
   * disk. blocks_done.json is the durable record of every block that rendered;
   * the report is the union of the two. */
  try {
    const doneFile = path.join(OUT, "blocks_done.json");
    if (fs.existsSync(doneFile)) {
      const done = JSON.parse(fs.readFileSync(doneFile, "utf8"));
      const have = new Set(blocksForGate.map((b) => b.id));
      for (const [id, v] of Object.entries(done)) {
        if (have.has(id)) continue;
        const decl = (EP.blocks || []).find((x) => x.id === id) || {};
        blocksForGate.push({ id, status: "ok", chunks: v.chunks, seconds: decl.seconds,
          rendered_seconds: decl.seconds, started_at: v.at, log: `out/logs/${id}.ffmpeg.log`,
          carried_from: "blocks_done.json" });
      }
    }
  } catch {}
  blocksForGate.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  if (renderReport) renderReport.blocks = blocksForGate; else renderReport = { blocks: blocksForGate };
  // only a complete measurement is cached: caching a failed or half-run title
  // layer would make the next window skip the check and report nothing
  if (renderReport && renderReport.in_film && Array.isArray(renderReport.in_film.titles) && renderReport.in_film.titles.length)
    { const bound = bindReport(renderReport, { code: measurementDigest(SYSTEM), film: sha256(film) });
      ctxCache.renderReport = bound; saveCtxCache();
      /* the measurement lives in the project, not only in a cache: a number nobody
       * can read in the repository is not evidence (independent review, 2 Jan 2027) */
      /* the render writes the report; the gate only reads it. A gate run used to
       * write its own (with blocks: []) over a good one and then fail
       * BLOCK_TIMING_LOG against it (independent review, 2 Jan 2027). */
      if (only !== "gate") { try { fs.writeFileSync(path.join(epDir, "render_report.json"), JSON.stringify(bound, null, 1)); } catch {} } }
  // is the narrator actually in the film's sound?
  let narrator = ctxCache.narrator ?? null;
  if (narrator) log(`narrator in film: cached (${narrator.result})`);
  if (!narrator) {
    const rec = EP.approvedAudio ? path.resolve(epDir, EP.approvedAudio) : null;
    try {
      const { narratorInMix } = await import("./narrator.mjs");
      const nRule = doc.rules.find((r) => r.id === "NARRATOR_IN_MIX");
      const th = (nRule && nRule.threshold) || {};
      narrator = await narratorInMix({ film, recording: rec, floorLufs: th.floor_lufs ?? -45, windowS: th.window_s ?? 1 });
      if (narrator.correlation != null && th.min_correlation != null && narrator.result === "PASS" && narrator.correlation < th.min_correlation)
        narrator = { ...narrator, result: "FAIL" };
      log(`narrator in film: ${narrator.result} — ${narrator.detail.slice(0, 90)}`);
    } catch (e) { narrator = { result: "FAIL", detail: `narrator check failed to run: ${e.message}` }; }
    ctxCache.narrator = narrator; saveCtxCache();
  }
  // loudness of the produced film, measured on its own audio stream. The gate's
  // audio rules take this function, not a number: a measurement that was never
  // taken must read as unavailable, never as zero. (It was deleted once while the
  // black-frame scan was rewritten, and the gate died before it could judge.)
  let loud = {};
  const loudness = async () => {
    if (loud.done) return loud;
    try {
      const out = await new Promise((res, rej) => {
        const p = spawn("ffmpeg", ["-v", "info", "-i", film, "-af", "loudnorm=print_format=json", "-f", "null", "-"],
          { stdio: ["ignore", "ignore", "pipe"] });
        let e = ""; p.stderr.on("data", (d) => (e += d));
        p.on("close", (c) => (c === 0 ? res(e) : rej(new Error("loudnorm failed"))));
        p.on("error", rej);
      });
      const j = JSON.parse(out.slice(out.lastIndexOf("{"), out.lastIndexOf("}") + 1));
      loud = { done: true, integrated: parseFloat(j.input_i), truePeak: parseFloat(j.input_tp) };
    } catch { loud = { done: true, integrated: null, truePeak: null }; }
    return loud;
  };

  const ctx = { epDir, ep: EP, film, video, duration: dur, frames: filmFrames, blackGaps, blackGapsVouched, approvedAudioDuration, narrator,
    loudness, titles, words, rtlDeclared, systemDir: SYSTEM, outDir: OUT, sentences, renderReport };

  const settingsFile = path.join(OUT, "build_settings.json");
  let settingsSha = null;
  if (fs.existsSync(settingsFile)) { try { const b = JSON.parse(fs.readFileSync(settingsFile, "utf8")); settingsSha = b.film_inputs ? b.film_inputs.fingerprint : (b.video ? b.video.fingerprint : null); } catch {} }
  /* A verdict belongs to the film, the episode, the constitution, the settings,
   * AND the code and sidecars that produced it. Keyed without the code, a journal
   * replayed answers from a gate that had since changed; keyed without the mode,
   * a fast run's half-block title measurement was replayed by a delivery run. */
  const journalParts = { ep: sha256(path.join(epDir, "episode.json")), cons: sha256(consFile), settings: settingsSha,
    code: codeDigest(SYSTEM), mode: FAST ? "fast" : "full" };
  /* every journal line carries this key, and a line without it is not read */
  const journalKey = inputsDigest({ film: filmSha, ...journalParts });
  const runCtx = { ...ctx, runId: RUN_ID, settingsSha, constitutionFile: consFile, filmSha, journalKey, journalReuse: FAST,
    // an owner approval is only ever about one film, by hash
    ownerApproval: (() => { const f = path.join(OUT, "owner_approval.json"); try { return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; } catch { return null; } })() };

  /* Delivery never resumes from an earlier run: a stored answer is not evidence
   * that this code, on these inputs, produced it. The path still exists so a run
   * cut by the window can resume inside itself, and it is unique per run. */
  const journalBase = FAST ? journalName(filmSha, journalParts) : journalName(filmSha, { ...journalParts, run: String(Date.now()) });
  // every verdict is journalled as it lands, so a run cut by the window keeps
  // its evidence and the next window resumes at the last rule examined
  const report = await runGate(doc, { ...runCtx,
    // the journal belongs to one film: a checkpoint from a different film would
    // replay that film's answers, and the gate would grade a file it never read
    // the verdict depends on the episode, the constitution and the settings, not
    // only on the film: a journal named for the film alone replays answers that
    // were computed against inputs which have since changed
    gateJournal: path.join(OUT, `${journalBase}.jsonl`),
    gateState: path.join(OUT, `${journalBase}.state.json`) });
  // the report exists before the proof rule is evaluated on the second pass, and
  // it is bound to this run, this film and these settings
  /* Owner decision 2026-12-31: an auditable record of which gate let what through.
   * Written by the gate itself, one JSON line per run, bound to the film's own sha. */
  const appendGateAudit = (decision) => {
    try {
      const entry = { ...auditEntry, decision };
      /* sealed like any other measurement: a line pasted in after a real one cannot
       * verify, and the rule reads only lines that do (independent review, 2 Jan 2027) */
      appendSealed(path.join(OUT, "gate_audit.jsonl"), entry, entry.film_sha256, SYSTEM);
    } catch (e) {
      /* a gate whose audit line cannot be written has no record of its verdict, so
       * the run stops. It used to log this and carry on: the cleanroom run of
       * 2 Jan 2027 printed "seal is not defined" and still reported a verdict. */
      throw new Error(`gate: the audit line could not be written (${e.message}) — a verdict with no record is not a verdict`);
    }
  };

  const writeGateReport = (decision) => {
    // keep the last finished report: a verdict is proof only when a separate run
    // reached the same decision on the same film, and that needs both on disk
    const cur = path.join(OUT, "gate_report.json");
    if (fs.existsSync(cur)) {
      try {
        const prev = JSON.parse(fs.readFileSync(cur, "utf8"));
        if (prev.run_id && prev.run_id !== RUN_ID) fs.writeFileSync(path.join(OUT, "gate_report_prev.json"), JSON.stringify(prev, null, 2));
      } catch {}
    }
    fs.writeFileSync(cur, JSON.stringify({
    run_id: RUN_ID, at: new Date().toISOString(), film: path.basename(film), film_sha256: sha256(film),
    settings_sha256: settingsSha, constitution_sha256: sha256(consFile), decision,
      gate_mode: FAST ? "fast — not a delivery verdict" : "delivery",
    }, null, 2));
  };
  // (written once, at the end: a report written before the second pass holds a
  // provisional decision, and anything reading it reads a half-truth)

  // second identical run proves the verdict is reproducible, and feeds NO_SUCCESS_WITHOUT_PROOF
  const prevFile = path.join(OUT, "gate_previous.json");
  let previousDecision = null;
  if (fs.existsSync(prevFile)) { try { previousDecision = JSON.parse(fs.readFileSync(prevFile, "utf8")).decision; } catch {} }
  // NO_SUCCESS_WITHOUT_PROOF cannot judge its own verdict: if the decision it
  // compared carried this rule's own FAIL, the first run could never be
  // reproduced and the rule could never pass. It compares the decision of every
  // other rule, and that is what the history stores.
  const decisionWithoutProof = summarize(report.items.filter((i) => i.id !== "NO_SUCCESS_WITHOUT_PROOF")).decision;
  /* the entry this run writes, built in memory before the rule that reads it runs:
   * the rule judges this object, and the file is the human-readable record of it.
   * A line pasted into the file cannot change what this process holds. */
  /* each pass records its own measurement identity, so the report shows two
   * measurements were taken rather than one read twice */
  const passMeasurements = [
    { pass: 1, id: crypto.createHash("sha256").update(JSON.stringify({ pass: 1, film: sha256(film), frames: runCtx.frames ?? null, gaps: (runCtx.blackGaps || []).length })).digest("hex") },
  ];
  const auditEntry = buildGateAuditEntry({
    runId: RUN_ID, film, filmSha256: sha256(film), constitutionSha256: sha256(consFile),
    items: (report && report.items) || [], decision: report.decision, fast: FAST, passMeasurements,
    command: `node bin/basira_v2.mjs ${path.relative(SYSTEM, epDir)}${FAST ? " (fast)" : ""}`,
  });
  /* pass 2 measures the film again instead of reading pass 1's sealed numbers: a
   * second pass over the same cache proves the cache agrees with itself, not that
   * the verdict is reproducible (independent review, 2 Jan 2027) */
  const freshFrames = await remeasureFrames(film);
  const blackRule2 = (CONS_DOC.rules.find((r) => r.id === "NO_BLACK_FRAMES") || {});
  let freshGaps = null;
  try { freshGaps = await remeasureGaps(film, { fps: EP.fps || 30, ymaxFloor: Number((blackRule2.threshold && blackRule2.threshold.ymax_floor) ?? 32) }); } catch { freshGaps = null; }
  log(`pass 2 measures again: ${freshFrames ?? "no"} frames, ${freshGaps == null ? "scan failed" : freshGaps.length + " black gaps"}`);
  passMeasurements.push({ pass: 2, id: crypto.createHash("sha256").update(JSON.stringify({ pass: 2, film: sha256(film), frames: freshFrames ?? null, gaps: (freshGaps || []).length })).digest("hex") });
  const pass2Ctx = { ...runCtx, frames: freshFrames, blackGaps: freshGaps, blackGapsVouched: freshGaps != null, passMeasurements };
  const items2 = (await runGate(doc, { ...pass2Ctx, auditEntry, previousDecision, decision: report.decision, decisionNow: decisionWithoutProof,
    // pass 2 writes the verdict that is recorded: it must not replay answers
    // computed against inputs that have since changed either
    gateJournal: path.join(OUT, `${journalBase}_pass2.jsonl`),
    gateState: path.join(OUT, `${journalBase}_pass2.state.json`) })).items;
  report.items = items2;
  // the summary must describe the items that ship, not an earlier pass over
  // the same rules. Derive both from items2 in one place.
  const summary = summarize(items2);
  /* A fast run measures half the blocks. Its verdict is a development reading,
   * never a delivery: it is downgraded here, so no lock, no audit entry and no
   * history line can carry a fast PASS (independent audit, 2 Jan 2027). */
  report.decision = downgradeFast(summary.decision, FAST);
  if (FAST && summary.decision !== report.decision) report.decision_note = "a fast run measured half the blocks — not a delivery verdict";
  report.counts = summary.counts;
  report.self_check = verifyReport(report);
  writeGateReport(report.decision);
  appendGateAudit(report.decision);
  // every rule's verdict and reason, so the delivery carries the table itself
  fs.writeFileSync(path.join(OUT, "gate_items.json"), JSON.stringify({
    run_id: RUN_ID, at: new Date().toISOString(), film: path.basename(film),
    film_sha256: sha256(film), decision: report.decision, gate_mode: FAST ? "fast" : "delivery",
    items: items2.map((i) => ({ id: i.id, type: i.type, result: i.result, detail: i.detail })),
  }, null, 1));
  fs.writeFileSync(prevFile, JSON.stringify({ at: new Date().toISOString(), film: path.basename(film), decision: report.decision }, null, 2));
  // the verdict is recorded per film, so the next run can prove it reproduces
  {
    const hf = path.join(OUT, "gate_history.json");
    let hist = [];
    if (fs.existsSync(hf)) { try { hist = JSON.parse(fs.readFileSync(hf, "utf8")); } catch { hist = []; } }
    hist.push({ at: new Date().toISOString(), run_id: RUN_ID, film: path.basename(film), film_sha256: sha256(film),
      decision: report.decision, decision_without_proof: decisionWithoutProof,
      gate_mode: FAST ? "fast" : "delivery" });
    fs.writeFileSync(hf, JSON.stringify(hist.slice(-50), null, 1));
  }

  report.gate_mode = FAST ? "fast — not a delivery verdict" : "delivery";
  report.duration = dur; report.frames = filmFrames; report.film = film;
  report.constitution_file = consFile;
  report.constitution_sha256 = sha256(consFile);
  return report;
}

/* ---- main ---------------------------------------------------------------- */
// A killed build must not crash the encoder: a SIGTERM from a supervising
// window closes the browser first, and the frame writer then writes into a
// stream that has already ended. Exit quietly; the chunk that was in flight is
// simply not there, and the next run renders it.
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => process.exit(130));

const FAST = args.includes("--gate-fast");   // development mode: half the blocks, never a delivery verdict
const only = args.includes("--gate-only") ? "gate" : opt("only", "all");
const onlyBlocks = opt("blocks", "");
const RUN_ID = crypto.randomBytes(12).toString("hex");
const report = { episode: EP.id, run_id: RUN_ID, at: new Date().toISOString(), blocks: [], output: null, gate: null };
// a gate-only run must not erase the block report of the last real render
let carriedBlocks = [];
{
  const prevLog = path.join(OUT, "build_log.json");
  if (fs.existsSync(prevLog)) {
    try {
      const prev = JSON.parse(fs.readFileSync(prevLog, "utf8"));
      carriedBlocks = carriedBlocksFrom(prev);
      if (prev.failed) report.failed = prev.failed;
    } catch {}
  }
}
const renderBlocks = [];
const scheduledElements = new Map();
const sel = onlyBlocks ? EP.blocks.filter((b) => onlyBlocks.split(",").includes(b.id)) : EP.blocks;

if (only === "frames") {
  for (const b of EP.blocks) if (sel.includes(b)) await frames(b);
  persistEpisode(EP, { epDir, outDir: OUT, reason: "frames" });
}
/* the render itself refuses a block that its shots cannot fill: no extension,
 * no freeze, no black (owner, 1 Jan 2027) */
if (only === "all" || only === "render") {
  const cov = assertCovered(EP, epDir, sel.map((b) => b.id));
  report.coverage = { ok: cov.ok, blocks: cov.rows.map((r) => ({ block: r.block, seconds: r.seconds, covered: r.covered, missing: r.missing })) };
  if (!cov.ok) process.exit(1);
}
if (only === "all" || only === "render") {
  const { server, port } = await startServer({ systemRoot: SYSTEM, projectDir: epDir });
  const browser = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.__base = `http://127.0.0.1:${port}`;
  page.on("pageerror", (e) => console.error("PAGEERROR:", e.message));
  // one block at a time: decode its plate, render it, then drop the decoded
  // frames so peak disk stays at one block, not the whole episode.
  // the seed follows the block's own position in the episode, so a partial
  // render can reproduce one block exactly instead of re-scheduling it from 0.
  const seedBase = Number(opt("seed", "0")) || 0;
  const kept = new Map();
  for (const b of EP.blocks) {
    if (!sel.includes(b)) continue;
    await frames(b);
    kept.set(b.id, b.elements);
    // the seed is the block's own index, not a counter over the selected
    // blocks: a partial render (--blocks=b07,b09) must reproduce the same
    // element schedule those blocks get in a full run, or the elements move
    b.elements = schedule(b);
    scheduledElements.set(b.id, b.elements);
    const entry = { id: b.id, seconds: b.seconds, titles: (b.titles || []).length, elements: b.elements.length };
    report.blocks.push(entry);
    const res = await renderBlock(page, b, EP.chunkSeconds || 10);
    Object.assign(entry, { status: res.status, chunks: res.chunks, attempts: res.attempts, log: res.log,
      chunk_seconds: EP.chunkSeconds || 10, rendered_seconds: +(res.chunks * (EP.chunkSeconds || 10)).toFixed(3),
      started_at: entry.started_at || new Date().toISOString() });
    renderBlocks.push({ id: b.id, status: res.status, reason: res.reason });
    if (res.reason) entry.reason = res.reason;
    if (res.status !== "ok") { report.failed = report.failed || []; report.failed.push(b.id); log(`${b.id}: FAILED — ${res.reason}`); }
    fs.rmSync(path.join(FRAMES, b.id), { recursive: true, force: true });
    log(`${b.id}: decoded frames released`);
  }
  // the browser is housekeeping, not part of the film: a close that never
  // settles must not stop the run before concat, master and mix
  {
    const { closeQuietly } = await import("../engine/browser_close.mjs");
    report.browser_close = await closeQuietly({ browser, server,
      timeoutMs: Number(process.env.BASIRA_BROWSER_CLOSE_MS || 15000), log });
    if (report.browser_close.timed_out) log("the render continued without closing the browser");
  }
  {
    const { collectVideo } = await import("./settings_v2.mjs");
    const snapFile = path.join(OUT, "build_settings.json");
    let snap = {};
    if (fs.existsSync(snapFile)) { try { snap = JSON.parse(fs.readFileSync(snapFile, "utf8")); } catch {} }
    snap.at = new Date().toISOString();
    snap.system = SYSTEM;
    snap.video = collectVideo(SYSTEM);
    fs.writeFileSync(snapFile, JSON.stringify(snap, null, 2));
    log(`video settings fingerprint: ${snap.video.fingerprint.slice(0, 16)}`);
  }
  for (const [id, els] of kept) {
    const b = EP.blocks.find((x) => x.id === id);
    if (!b) continue;
    if (els === undefined) delete b.elements; else b.elements = els;
  }
  persistEpisode(EP, { epDir, outDir: OUT, reason: "frames" });
}
let film = path.join(OUT, EP.fileName || "episode.mp4");
if (only === "blocks") {
  const blocksTiming = {};
  await assembleBlocks(blocksTiming, sel);
}
if (["all", "assemble", "mix", "encode"].includes(only)) {
  const timing = {};
  if (only === "mix") await assembleMix(timing);
  else if (only === "encode") film = await assembleEncode();
  else film = await assemble(timing);
  // the timing log comes from the chunk files that were actually joined, so it
  // exists even when the blocks were rendered by an earlier run
  for (const b of report.blocks) if (timing[b.id]) Object.assign(b, timing[b.id]);
}
if (only === "gate" && !fs.existsSync(film)) {
  console.error(`gate-only: no rendered film at ${path.relative(epDir, film)}. Render it first (node bin/basira.mjs ${epDir}) or point the gate at the finished file.`);
  process.exit(2);
}
// The sound tool runs on every mix, before the gate decides: it measures the
// narrator and the SFX bus on the film itself and, when a plain re-sum is proven
// to reproduce the mix stage's sum, writes a corrected mix file. It never
// rewrites the film or the approved stems (owner, 2026-12-30 11:19:52).
if (fs.existsSync(film) && !args.includes("--no-audio-bus")) {
  try {
    const { optimizeBus, limitsFromConstitution } = await import("./audio_bus.mjs");
    const bus = await optimizeBus({ epDir, film, limits: limitsFromConstitution(loadConstitution(path.join(SYSTEM, "config", "constitution.json"))), apply: true });
    report.audio_bus = { verdict: bus.verdict, worst_difference_lu: bus.before.worst_difference_lu, applied_db: bus.applied_db,
      new_mix: bus.new_mix, resum_verified: bus.resum.verified, film_untouched: bus.film_untouched, report: "out/audio_bus_report.json" };
    log(`audio bus: ${bus.before.worst_difference_lu ?? "unmeasured"} dB narrator-to-bus · ${bus.verdict}${bus.new_mix ? ` · corrected mix ${bus.new_mix}` : ""}${bus.resum.verified ? "" : " · re-sum unverified, nothing written"}`);
  } catch (e) {
    report.audio_bus = { verdict: "FAIL", error: e.message };
    log(`audio bus: the measurement could not run — ${e.message}`);
  }
}
/* The coverage verdict belongs to delivery, not to the render: the renderer
 * extends the last frame so a block is never black, and this check refuses to
 * let that extension pass as coverage (owner, 1 Jan 2027). */
let coverageOk = true;
if (only === "all" || only === "gate") {
  const cov = assertCovered(EP, epDir, null);
  coverageOk = cov.ok;
  report.coverage = { ok: cov.ok, blocks: cov.rows.map((r) => ({ block: r.block, seconds: r.seconds, covered: r.covered, missing: r.missing })) };
}
if (only === "all" || only === "gate") report.gate = await gate(film);
report.output = fs.existsSync(film) ? { path: path.relative(epDir, film), sha256: sha256(film), bytes: fs.statSync(film).size } : null;
// a gate-only run must not erase a render report it did not produce: if this run
// rendered nothing, the previous blocks are written back with their origin stated
if (!report.blocks.length && carriedBlocks.length) {
  report.blocks = carriedBlocks;
  report.blocks_carried_from = "previous build_log.json (this run rendered nothing)";
}
fs.writeFileSync(path.join(OUT, "build_log.json"), JSON.stringify(report, null, 2));
log("gate:", report.gate ? report.gate.decision : "-");
log("film:", report.output ? `${report.output.path} ${report.output.sha256.slice(0, 12)} ${report.output.bytes} bytes` : "-");
// the run says which code it ran: a hash quoted in a report is not evidence
// that this process used it, so the process prints its own.
log(`code: basira ${sha256(fileURLToPath(import.meta.url)).slice(0, 16)} · constitution.mjs ${sha256(path.join(SYSTEM, "bin", "constitution.mjs")).slice(0, 16)} · gate_selftest ${sha256(path.join(SYSTEM, "bin", "gate_selftest.mjs")).slice(0, 16)} · constitution.json ${sha256(path.join(SYSTEM, "config", "constitution.json")).slice(0, 16)}`);
// a verdict that is not PASS is not a successful run: a caller reading the exit
// code alone must not mistake a FAIL for success
if (report.gate && report.gate.decision !== "PASS") {
  log(`gate verdict ${report.gate.decision} — the run exits non-zero`);
  process.exitCode = 1;
}

// a coverage verdict that only appears in the report is not a refusal: if the
// blocks cannot be filled by their shots, the run fails even when the gate
// itself said PASS (owner, 2027-01-01 — a recorded false is not a gate)
if (!coverageOk) {
  log(`coverage FAIL: ${(report.coverage.blocks || []).filter((b) => !b.covered).length} block(s) short of their length — the run exits non-zero`);
  process.exitCode = 1;
}
// a report that contradicts itself is a failed run
if (report.gate && report.gate.self_check && report.gate.self_check.result === "FAIL") {
  log(`gate report self-check FAILED: ${report.gate.self_check.detail}`);
  process.exitCode = 1;
}
// a run with a failed block is an incomplete run, and it says so in the exit code
if (report.failed && report.failed.length) {
  log(`render incomplete: ${report.failed.join(", ")} — see out/logs/*.ffmpeg.log`);
  process.exitCode = 1;
}
