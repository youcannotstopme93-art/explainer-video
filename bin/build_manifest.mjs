#!/usr/bin/env node
/* The build manifest: what the build actually read and wrote, hashed at the time.
 *
 * The owner asked for a record written during the build, not assembled from
 * memory afterwards: every file that goes into the render and the encode is
 * recorded with its path, size and sha256 when the build touches it. After the
 * build, verify_build_manifest.mjs re-hashes each entry and reports any file
 * that changed while the build was running.
 *
 *   node bin/build_manifest.mjs --start --system DIR --episode DIR
 *   node bin/build_manifest.mjs --add PATH [PATH...]
 *   node bin/verify_build_manifest.mjs
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const sha256 = (p) => {
  const h = crypto.createHash("sha256");
  h.update(fs.readFileSync(p));
  return h.digest("hex");
};

const rel = (p, root) => {
  try { return path.relative(root, p) || path.basename(p); } catch { return p; }
};

export const INPUTS = [
  "engine/block.html",
  "gov/title_spec-f79bbef7.json",
  "bin/mix.mjs",
  "config/constitution.json",
  "config/map_zoom.json",
  "docs/DECISIONS_LOCKED.json",
  "docs/SFX_CUES_APPROVED.json",
  "engine/sfx-map.json",
  "assets/sfx/manifest.json",
  "bin/basira_v2.mjs",
  "bin/titlecheck.mjs",
  "bin/film_evidence.mjs",
  "bin/settings_v2.mjs",
  "VERSIONS.lock",
  "bin/constitution_v2.mjs",
  "bin/title_regression.mjs",
  "bin/title_sync_tests.mjs",
  "bin/sfx_level_tests.mjs",
  "bin/verify_versions.mjs",
  "bin/build_manifest.mjs",
];

const EPISODE_INPUTS = ["episode.json", "sfx-cues.json", "words_aligned_real_20261229.json", "public/music.mp3"];

export function startManifest({ systemDir, episodeDir, outDir, filmName }) {
  const file = path.join(outDir, "BUILD_MANIFEST.json");
  const doc = {
    what: "files this build read and wrote, hashed at the time the build touched them",
    started_at: new Date().toISOString(),
    system_dir: systemDir,
    episode_dir: episodeDir,
    film: filmName || null,
    inputs: {},
    episode_inputs: {},
    outputs: {},
  };
  for (const f of INPUTS) {
    const p = path.join(systemDir, f);
    doc.inputs[f] = fs.existsSync(p) ? { bytes: fs.statSync(p).size, sha256: sha256(p) } : { missing: true };
  }
  for (const f of EPISODE_INPUTS) {
    const p = path.join(episodeDir, f);
    doc.episode_inputs[f] = fs.existsSync(p) ? { bytes: fs.statSync(p).size, sha256: sha256(p) } : { missing: true };
  }
  fs.writeFileSync(file, JSON.stringify(doc, null, 1));
  return { file, doc };
}

export function addOutput(file, p) {
  let doc;
  try { doc = JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
  if (!fs.existsSync(p)) return null;
  const key = path.basename(p);
  doc.outputs[key] = { path: p, bytes: fs.statSync(p).size, sha256: sha256(p), at: new Date().toISOString() };
  fs.writeFileSync(file, JSON.stringify(doc, null, 1));
  return doc.outputs[key];
}
