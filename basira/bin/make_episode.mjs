#!/usr/bin/env node
/* Convert the project's descriptor + per-block titles into episode.json.
 *   node bin/make_episode.mjs <descriptor.json> <titles.json> <outDir> [--plates=public]
 * Paths are rewritten relative to outDir so the manifest travels with the project. */
import fs from "node:fs";
import path from "node:path";
const [descPath, titlesPath, outDir, ...rest] = process.argv.slice(2);
const platePrefix = (rest.find((a) => a.startsWith("--plates=")) || "--plates=public").split("=")[1];
const D = JSON.parse(fs.readFileSync(descPath, "utf8"));
const T = JSON.parse(fs.readFileSync(titlesPath, "utf8"));
const rel = (abs) => {
  const base = path.basename(abs);
  return path.join(platePrefix, base);
};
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
  };
});
const ep = {
  id: "roanoke_episode",
  fps: 30, width: 1920, height: 1080,
  approvedAudio: path.join(platePrefix, path.basename(D.approved_audio.path)),
  approvedAudioSha256: D.approved_audio.sha256,
  endCard: "public/basira_h_10_history_ayutthaya_wide.mp4",
  endCardSeconds: 3.008,
  motionPerMinute: 8,
  videoBitrateK: 3500,
  fileName: "episode.mp4",
  blocks,
};
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "episode.json"), JSON.stringify(ep, null, 1));
const total = blocks.reduce((a, b) => a + b.seconds, 0);
console.log(`[make_episode] ${blocks.length} blocks, ${blocks.reduce((a, b) => a + b.titles.length, 0)} titles, ${total.toFixed(3)}s`);
