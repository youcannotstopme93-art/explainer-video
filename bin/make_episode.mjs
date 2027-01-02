#!/usr/bin/env node
/* Convert the project's descriptor + per-block titles into episode.json.
 *   node bin/make_episode.mjs <descriptor.json> <titles.json> <outDir> [--plates=public] [--settings=PATH]
 *
 * The episode's own numbers (id, frame size, end card, motion floor, bitrate,
 * output name) are NOT in this script: they belong to the episode and are read
 * from episode_settings.json beside the descriptor (or --settings). A project
 * without that file is refused by name — the converter never falls back to
 * another episode's values. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const [descPath, titlesPath, outDir, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const a = rest.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const settingsPath = path.resolve(opt("settings", path.join(path.dirname(path.resolve(descPath)), "episode_settings.json")));
if (!fs.existsSync(settingsPath)) {
  console.error(`[make_episode] the episode has no settings file at ${settingsPath} — an episode declares its own id, frame size, end card, motion floor, bitrate and output name (episode_settings.json beside the descriptor, or --settings=PATH). No other episode's values are used.`);
  process.exit(2);
}
const S = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
const REQUIRED = ["id", "fps", "width", "height", "endCard", "endCardSeconds", "motionPerMinute", "videoBitrateK", "fileName"];
const missing = REQUIRED.filter((k) => S[k] === undefined || S[k] === null || S[k] === "");
if (missing.length) {
  console.error(`[make_episode] ${path.basename(settingsPath)} is missing: ${missing.join(", ")} — every one of them is required, because a default here would be another episode's value`);
  process.exit(2);
}
const D = JSON.parse(fs.readFileSync(descPath, "utf8"));
const T = JSON.parse(fs.readFileSync(titlesPath, "utf8"));
const platePrefix = opt("plates", S.plates || "public");
const rel = (abs) => path.join(platePrefix, path.basename(abs));
const blocks = D.blocks.map((b) => {
  const titles = (T[b.block] || []).map((t) => {
    const inS = t.enter_local ?? t.enter_s - b.audio_start_s;
    let outS = t.exit_local ?? t.exit_s - b.audio_start_s;
    if (!(outS > inS + 0.4)) outS = Math.min(b.plate_seconds, inS + 2.2);
    return { text: t.text, gold: t.gold || "", in: +inS.toFixed(3), out: +outS.toFixed(3), source: t.source };
  }).filter((t) => t.in < b.plate_seconds - 0.2);
  return {
    id: b.block, plate: rel(b.plate), plateSha256: b.plate_sha256,
    seconds: b.plate_seconds, srcFps: D.approved_audio.fps || 25,
    audioStart: b.audio_start_s, audioEnd: b.audio_end_s,
    titles,
    ...(Array.isArray(b.shots) ? { shots: b.shots } : {}),
    ...(Array.isArray(b.elements) ? { elements: b.elements } : {}),
  };
});
/* The build refuses an episode with no words alignment: a title's position is a
 * word's position, and without the alignment nothing can be placed. The converter
 * therefore refuses too, instead of writing an episode the build must reject.
 * (Independent audit, 2 Jan 2027.) */
const wordsArg = opt("words", null);
const wordsDecl = D.words_alignment || null;
const wordsFile = wordsArg ? path.resolve(wordsArg) : wordsDecl && wordsDecl.file ? path.resolve(path.dirname(path.resolve(descPath)), wordsDecl.file) : null;
if (!wordsFile || !fs.existsSync(wordsFile)) {
  console.error(`[make_episode] no words alignment — declare it in the descriptor as words_alignment {file, sha256} or pass --words=PATH. An episode without it cannot be built: every title position is a word position.`);
  process.exit(2);
}
const wordsSha = sha256(wordsFile);
if (wordsDecl && wordsDecl.sha256 && wordsDecl.sha256 !== wordsSha) {
  console.error(`[make_episode] the alignment on disk is not the one the descriptor names (${wordsSha.slice(0, 12)} vs ${String(wordsDecl.sha256).slice(0, 12)}) — refusing rather than building on a different alignment`);
  process.exit(2);
}

/* every plate is a material, recorded with the hash the block carries, so the
 * episode can say where its pictures came from and a licence can be attached */
const materials = D.blocks.map((b) => ({
  id: `${b.block}_plate`, kind: "video", path: rel(b.plate), sha256: b.plate_sha256, role: "block plate",
  license_status: b.license_status || "UNVERIFIED",
  license: b.license || null, source_type: b.source_type || null,
  source: b.source || null, source_url: b.source_url || null,
  license_documented: Boolean(b.license && b.license_status && b.license_status !== "UNVERIFIED"),
}));

const ep = {
  id: S.id,
  fps: S.fps, width: S.width, height: S.height,
  approvedAudio: path.join(platePrefix, path.basename(D.approved_audio.path)),
  approvedAudioSha256: D.approved_audio.sha256,
  endCard: S.endCard,
  endCardSeconds: S.endCardSeconds,
  motionPerMinute: S.motionPerMinute,
  videoBitrateK: S.videoBitrateK,
  fileName: S.fileName,
  blocks,
  materials,
  wordsAlignment: { file: path.basename(wordsFile), sha256: wordsSha,
    note: wordsDecl && wordsDecl.note ? wordsDecl.note : "the alignment this episode is built on; the build refuses any other file or a changed one" },
};
/* Shots and elements are derived from the source when the descriptor does not carry
 * them: shots from the plate's own cuts, elements from the numbers the narration says.
 * A derived element is a proposal — the owner approves on-screen wording in batches. */
{
  const { deriveShotsSync, deriveElements } = await import("../engine/derive.mjs");
  let words = [];
  try { const w = JSON.parse(fs.readFileSync(wordsFile, "utf8")); const arr = Array.isArray(w) ? w : (w.words || w.tokens || []);
    words = arr.map((x) => ({ text: x.word ?? x.text ?? x.w, start: x.start ?? x.s ?? 0 })).filter((x) => x.text); } catch {}
  let derivedShots = 0, derivedElements = 0;
  for (const b of blocks) {
    const src = D.blocks.find((x) => x.block === b.id) || {};
    if (!Array.isArray(b.shots)) {
      const plateAbs = path.resolve(path.dirname(path.resolve(descPath)), src.plate || b.plate);
      try {
        const shots = deriveShotsSync(plateAbs, { seconds: b.seconds });
        /* every shot carries the material it is cut from: a shot with no material is
         * a picture nobody can account for, and coverage cannot see it */
        if (shots.length) { b.shots = shots.map((sh) => ({ ...sh, material: b.plate, materialSha256: b.plateSha256 })); derivedShots++; }
      } catch (e) { console.error(`[make_episode] ${b.id}: shots not derived — ${e.message}`); }
    }
    if (!Array.isArray(b.elements)) {
      const els = deriveElements({ block: b.id, titles: b.titles, words });
      if (els.length) { b.elements = els; derivedElements++; }
    }
  }
  console.log(`[make_episode] derived ${derivedShots} block(s) of shots, ${derivedElements} block(s) of element proposals`);
}
fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(wordsFile, path.join(outDir, path.basename(wordsFile)));
fs.writeFileSync(path.join(outDir, "episode.json"), JSON.stringify(ep, null, 1));
const total = blocks.reduce((a, b) => a + b.seconds, 0);
console.log(`[make_episode] ${blocks.length} blocks, ${blocks.reduce((a, b) => a + b.titles.length, 0)} titles, ${total.toFixed(3)}s`);
