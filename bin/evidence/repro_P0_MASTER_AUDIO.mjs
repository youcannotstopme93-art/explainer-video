#!/usr/bin/env node
/* Reproduction of P0_MASTER_AUDIO_FROM_STREAM on the parent commit's own gate.
 *
 *   node bin/evidence/repro_P0_MASTER_AUDIO.mjs --tree=<dir> [--project=<dir>]
 *
 * Builds a project whose film really carries 117 kbps AAC while
 * out/build_settings.json claims 448k — the pair the review found passing — and
 * runs that tree's gate. It exits 1 when the rule PASSES such a file (the defect
 * is present in that tree) and 0 when the rule refuses it.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const arg = (k) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : null; };
const tree = path.resolve(arg("tree") || ROOT);
const project = path.resolve(arg("project") || path.join(os.tmpdir(), "p0_master_proj"));

if (!fs.existsSync(path.join(project, "episode.json"))) {
  fs.cpSync(path.join(tree, "projects", "_cleanroom"), project, { recursive: true });
  const film = path.join(project, "out", fs.existsSync(path.join(project, "out", "cleanroom.mp4")) ? "cleanroom.mp4" : "episode.mp4");
  const out = path.join(os.tmpdir(), "p0_128.mp4");
  const enc = spawnSync("ffmpeg", ["-v", "error", "-i", film, "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-y", out], { encoding: "utf8" });
  if (enc.status !== 0) { console.error(`the 128k film could not be built: ${enc.stderr.slice(-160)}`); process.exit(2); }
  fs.copyFileSync(out, film);
  fs.writeFileSync(path.join(project, "out", "build_settings.json"), JSON.stringify({ audio: { bitrate_k: 448, codec: "aac" } }));
}

const r = spawnSync("node", [path.join(tree, "bin", "basira.mjs"), project, "--only=gate"], { cwd: tree, encoding: "utf8", maxBuffer: 1 << 28 });
let item = null;
try { item = JSON.parse(fs.readFileSync(path.join(project, "out", "gate_items.json"), "utf8")).items.find((x) => x.id === "MASTER_AUDIO_320K"); } catch {}
console.log(`tree ${tree}`);
console.log(`gate exit ${r.status}`);
console.log(`MASTER_AUDIO_320K: ${item ? item.result : "not in the report"} — ${item ? item.detail : ""}`);
const defect = !!item && item.result === "PASS";
console.log(defect ? "DEFECT: a 117 kbps file claiming 448k PASSES in this tree" : "the rule refuses the inflated claim in this tree");
process.exit(defect ? 1 : 0);
