// Two independent fingerprints, because the picture and the sound are built at
// different moments. A block render fixes the video section; the mix fixes the
// audio section. A run may legitimately carry blocks built earlier, but only
// when the video section still matches by hash — and the gate says so.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

const VIDEO_FILES = ["engine/block.html", "engine/templates.js", "engine/motion.js"];
// everything else that changes the picture: the code that renders it, the rule
// file, the fonts and the svg set. Hashed as one digest each so a swapped font
// or a new svg cannot slip through unseen.
// Picture inputs only: what changes a pixel. The gate's and the mixer's own code
// is not a picture input — fixing a check must not invalidate a good film.
const FILM_INPUT_FILES = ["engine/block.html", "engine/templates.js", "engine/motion.js",
  "engine/scene.html", "engine/glyphcheck.html", "engine/server.mjs", "engine/browser.mjs"];
// The code that decides, kept in its own section: a change here does not
// invalidate the picture, but it is recorded and reported.
// The gate code is the live gate: constitution_v2 is the only gate in the build.
// (Until 2026-12-30 this list named the first generation, so the record pointed
// at code that no longer decides anything.)
const GATE_CODE_FILES = ["bin/constitution_v2.mjs", "bin/settings_v2.mjs", "bin/report.mjs", "bin/basira_v2.mjs"];
const AUDIO_FILES = ["bin/mix.mjs", "bin/sfx.mjs", "assets/sfx/manifest.json", "config/constitution.json"];

function hashes(systemDir, list) {
  const out = {};
  for (const rel of list) {
    const p = path.join(systemDir, rel);
    out[rel] = fs.existsSync(p) ? sha256(p) : null;
  }
  return out;
}

function fingerprint(obj) {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex");
}

export function collectVideo(systemDir) {
  const css = fs.readFileSync(path.join(systemDir, "engine", "block.html"), "utf8");
  const js = fs.readFileSync(path.join(systemDir, "bin", "basira.mjs"), "utf8");
  const m = (re) => { const x = css.match(re); return x ? x[1] : null; };
  const j = (re) => { const x = js.match(re); return x ? x[1] : null; };
  const constants = {
    frame_w: j(/const W = (\d+)/), frame_h: j(/const H = (\d+)/), fps: j(/const FPS = (\d+)/),
    chunk_seconds: j(/EP\.chunkSeconds \|\| (\d+)/),
    crf: j(/"-crf",\s*"(\d+)"/), preset: j(/"-preset",\s*"([a-z]+)"/), threads: j(/"-threads",\s*"(\d+)"/),
    title_font: m(/\.tt\{[^}]*font-family:\s*([A-Za-z]+)/),
    title_weight: m(/\.tt\{[^}]*font-weight:\s*(\d+)/),
    title_px: m(/\.tt\{[^}]*font-size:\s*(\d+)px/),
    title_stroke_px: m(/\.tt\{[^}]*text-stroke:\s*([\d.]+)px/),
    title_color: m(/\.tt\{[^}]*color:\s*(#[0-9a-fA-F]{6})/),
    title_bottom: m(/#titles\{[^}]*bottom:\s*(\d+)px/),
    gold_font: m(/\.tt \.g\{[^}]*font-family:\s*([A-Za-z]+)/),
    gold_px: m(/\.tt \.g\{[^}]*font-size:\s*(\d+)px/),
    gold_color: m(/\.tt \.g\{[^}]*color:\s*(#[0-9a-fA-F]{6})/),
    num_font: m(/\.tt\.num\{[^}]*font-family:\s*([A-Za-z]+)/),
    num_weight: m(/\.tt\.num\{[^}]*font-weight:\s*(\d+)/),
    num_px: m(/\.tt\.num\{[^}]*font-size:\s*(\d+)px/),
  };
  const files = hashes(systemDir, VIDEO_FILES);
  return { files, constants, fingerprint: fingerprint({ files, constants }) };
}

function dirDigest(dir) {
  if (!fs.existsSync(dir)) return null;
  const h = crypto.createHash("sha256");
  let seen = 0;
  const walk = (d, prefix) => {
    for (const name of fs.readdirSync(d).filter((n) => !n.startsWith(".")).sort()) {
      const p = path.join(d, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) { walk(p, prefix + name + "/"); continue; }
      h.update(prefix + name);
      h.update(fs.readFileSync(p));
      seen++;
    }
  };
  walk(dir, "");
  return seen ? h.digest("hex") : null;
}

// the film's own inputs: the project files it was built from, the fonts and the
// svg set, and the plate/asset fingerprints the episode declares. Changing any
// of them after a render makes the next gate say so instead of grading text the
// film does not contain.
export function collectGateCode(systemDir) {
  const files = hashes(systemDir, GATE_CODE_FILES);
  return { files, constants: {}, fingerprint: fingerprint({ files, constants: {} }) };
}

export function collectFilmInputs(systemDir, epDir) {
  const files = hashes(systemDir, FILM_INPUT_FILES);
  const epFile = path.join(epDir, "episode.json");
  const ep = JSON.parse(fs.readFileSync(epFile, "utf8"));
  const abs = (p) => (p ? path.resolve(epDir, p) : null);
  const shaOf = (p) => (p && fs.existsSync(p) ? sha256(p) : null);
  const words = path.join(epDir, "words_aligned.json");
  const constants = {
    episode_json_sha: sha256(epFile),
    words_aligned_sha: fs.existsSync(words) ? sha256(words) : null,
    fonts_digest: dirDigest(path.join(systemDir, "assets", "fonts")),
    svg_digest: dirDigest(path.join(systemDir, "assets", "svg")),
    plates_digest: crypto.createHash("sha256").update(JSON.stringify((ep.blocks || []).map((b) => [b.id, b.plate, shaOf(abs(b.plate))]))).digest("hex"),
    logo_sha: shaOf(abs(ep.logo || (ep.assets && ep.assets.logo))),
    approved_audio_sha: shaOf(abs(ep.approvedAudio)),
    music_sha: shaOf(abs(ep.music || ep.musicFile)),
    // the gate reads the card set under `endcards`; the episode may use either
    // name, so both are hashed and both are compared
    endcard_sha: shaOf(abs(ep.endCard || ep.endcards && ep.endcards.used)),
    endcards_digest: crypto.createHash("sha256").update(JSON.stringify(
      ((ep.endcards && ep.endcards.files) || []).map((f) => [f.path, shaOf(abs(f.path))]))).digest("hex"),
    sfx_library_digest: dirDigest(path.join(systemDir, "assets", "sfx")),
    cards_digest: dirDigest(path.join(systemDir, "assets", "cards")),
    subscribe_sha: shaOf(abs(ep.subscribe && ep.subscribe.file)),
  };
  const regFile = [path.join(systemDir, "registry", "ASSET_REGISTRY.json"),
                   path.join(systemDir, "ASSET_REGISTRY.json")].find((q) => fs.existsSync(q)) || null;
  const regById = new Map(), regBySha = new Map();
  if (regFile) {
    try {
      const r = JSON.parse(fs.readFileSync(regFile, "utf8"));
      for (const a of (r.assets || [])) { if (a.id) regById.set(a.id, a); if (a.sha256) regBySha.set(a.sha256, a); }
    } catch {}
  }
  const assetRows = [];
  const addAsset = (kind, relPath, hint) => {
    if (!relPath) return;
    const ap = path.resolve(epDir, relPath);
    if (!fs.existsSync(ap)) { assetRows.push({ kind, registry_id: hint || "unregistered", sha256: null, path: relPath, note: "not on disk" }); return; }
    const sh = sha256(ap);
    const hit = (hint && regById.get(hint)) || regBySha.get(sh) || null;
    assetRows.push({ kind, registry_id: hit ? hit.id : "unregistered", sha256: sh,
      path: relPath, bytes: fs.statSync(ap).size,
      note: hit ? (hit.sha256 === sh ? "registry match" : "registry id names a different hash") : "not in the registry" });
  };
  addAsset("logo", ep.logo || (ep.assets && ep.assets.logo), "asset.logo130");
  addAsset("music", ep.music || ep.musicFile, null);
  addAsset("endcard", ep.endCard || (ep.endcards && (ep.endcards.used || ep.endcards.file)), null);
  addAsset("subscribe", ep.subscribe && ep.subscribe.file, "asset.subscribe_button_approved");
  for (const b of (ep.blocks || [])) addAsset("plate", b.plate, null);
  // The logo and the fonts are served by the engine, not listed in episode.json.
  // They still enter the film, so they are recorded here or the chain has a hole
  // exactly where the last one was.
  const addSystemAsset = (kind, abs, hint) => {
    if (!fs.existsSync(abs)) { assetRows.push({ kind, registry_id: hint || "unregistered", sha256: null, path: path.relative(systemDir, abs), note: "not on disk", served_from: "engine", base: "system" }); return; }
    const sh = sha256(abs);
    const hit = (hint && regById.get(hint)) || regBySha.get(sh) || null;
    assetRows.push({ kind, registry_id: hit ? hit.id : "unregistered", sha256: sh, path: path.relative(systemDir, abs),
      bytes: fs.statSync(abs).size, served_from: "engine", base: "system",
      note: hit ? (hit.sha256 === sh ? "registry match" : "registry id names a different hash") : "not in the registry" });
  };
  addSystemAsset("engine_logo", path.join(systemDir, "assets", "logo130.png"), "asset.logo130");
  const fontDir = path.join(systemDir, "assets", "fonts");
  if (fs.existsSync(fontDir)) for (const f of fs.readdirSync(fontDir).sort()) if (/\.(ttf|otf|woff2?)$/i.test(f)) addSystemAsset("font", path.join(fontDir, f), null);
  return { files, constants, assets: assetRows,
           registry: regFile ? { path: path.relative(systemDir, regFile), sha256: sha256(regFile) } : null,
           fingerprint: fingerprint({ files, constants }) };
}

// the delivered file itself: what the gate must find on disk
export function collectFilm(filmPath) {
  if (!fs.existsSync(filmPath)) return null;
  return { path: path.relative(process.cwd(), filmPath), sha256: sha256(filmPath), bytes: fs.statSync(filmPath).size };
}

export function collectAudio(systemDir, epDir, outDir) {
  const files = hashes(systemDir, AUDIO_FILES);
  const cue = path.join(outDir, "sfx-cues.json");
  const mixf = path.join(outDir, "mix.m4a");
  const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
  const voice = ep.approvedAudio ? path.resolve(epDir, ep.approvedAudio) : null;
  const constants = {
    target_lufs: -16, true_peak: -1.5,
    approved_audio: ep.approvedAudio || null,
    approved_audio_sha: voice && fs.existsSync(voice) ? sha256(voice) : null,
    cue_sheet_sha: fs.existsSync(cue) ? sha256(cue) : null,
    mix_sha: fs.existsSync(mixf) ? sha256(mixf) : null,
  };
  return { files, constants, fingerprint: fingerprint({ files, constants }) };
}

export function diffSection(built = {}, now = {}) {
  const out = [];
  const bf = built.files || {}, nf = now.files || {};
  for (const k of Object.keys({ ...bf, ...nf }))
    if (bf[k] !== nf[k]) out.push(`file ${k}: build ${String(bf[k]).slice(0, 12)} ≠ gate ${String(nf[k]).slice(0, 12)}`);
  const bc = built.constants || {}, nc = now.constants || {};
  for (const k of Object.keys({ ...bc, ...nc }))
    if (String(bc[k]) !== String(nc[k])) out.push(`constant ${k}: build ${bc[k]} ≠ gate ${nc[k]}`);
  return out;
}

export function collect(systemDir, epDir, outDir, filmPath) {
  const video = collectVideo(systemDir);
  const audio_gate = collectAudio(systemDir, epDir, outDir);
  const film_inputs = collectFilmInputs(systemDir, epDir);
  return { at: new Date().toISOString(), system: systemDir, video, audio_gate, film_inputs, gate_code: collectGateCode(systemDir),
    film: filmPath ? collectFilm(filmPath) : null,
    fingerprint: fingerprint({ video: video.fingerprint, audio_gate: audio_gate.fingerprint, film_inputs: film_inputs.fingerprint }) };
}
