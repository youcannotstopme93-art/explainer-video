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
  };
});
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
};
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "episode.json"), JSON.stringify(ep, null, 1));
const total = blocks.reduce((a, b) => a + b.seconds, 0);
console.log(`[make_episode] ${blocks.length} blocks, ${blocks.reduce((a, b) => a + b.titles.length, 0)} titles, ${total.toFixed(3)}s`);
