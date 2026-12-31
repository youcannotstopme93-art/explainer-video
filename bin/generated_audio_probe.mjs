// Inspect the native audio of every generated clip in the registry.
//
// Owner decision 2026-12-31: a generated clip's own sound is inspected, recorded with
// its own fingerprint (independent of the video's), evaluated, and allowed in the mix.
// Deleting it for being generated is the failure. This tool writes the measurement;
// the judgement of fit stays with the edit, and is recorded as such.
//
//   node bin/generated_audio_probe.mjs [--registry data/asset_registry.json]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadRegistry, saveRegistry, sha256File } from "../engine/asset_registry.js";
import { GEN_VID_PROFILE } from "../engine/generated_video_rule.js";

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const file = arg("registry", path.join(SYSTEM, "data", "asset_registry.json"));
const reg = loadRegistry(file);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genaudio-"));
let n = 0, withSound = 0;

for (const e of Object.values(reg.entries || {})) {
  if (e.kind !== "video" || !e.media || !e.media.h) continue;
  if (!(GEN_VID_PROFILE.heights.includes(e.media.h) && e.media.fps >= GEN_VID_PROFILE.fps[0] && e.media.fps <= GEN_VID_PROFILE.fps[1])) continue;
  const src = e.paths[0];
  if (!src || !fs.existsSync(src)) { e.audio = { present: null, reason: `the file is no longer on disk at ${src}` }; continue; }
  n++;
  const streams = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_streams", "-select_streams", "a", "-of", "json", src], { encoding: "utf8" }).stdout || "{}");
  const a = (streams.streams || [])[0];
  if (!a) { e.audio = { present: false, reason: "the generator wrote no audio stream (ffprobe: no audio stream)" }; continue; }
  const wav = path.join(tmp, `${e.sha256.slice(0, 12)}.wav`);
  const ex = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-vn", "-ac", "1", "-ar", "48000", wav], { encoding: "utf8" });
  if (ex.status !== 0) { e.audio = { present: true, codec: a.codec_name, sha256: null, reason: `the audio stream could not be extracted: ${(ex.stderr || "").slice(-120)}` }; continue; }
  const loud = spawnSync("ffmpeg", ["-v", "info", "-i", wav, "-af", "loudnorm=print_format=json", "-f", "null", "-"], { encoding: "utf8" });
  const m = /{[^{]*"input_i"[^}]*}/.exec(loud.stderr || "");
  let lj = {}; try { lj = JSON.parse(m[0]); } catch {}
  e.audio = {
    present: true,
    codec: a.codec_name,
    channels: a.channels ?? null,
    sample_rate: a.sample_rate ? Number(a.sample_rate) : null,
    duration_s: a.duration ? +Number(a.duration).toFixed(3) : null,
    sha256: sha256File(wav),
    loudness_lufs: lj.input_i != null ? Number(lj.input_i) : null,
    true_peak_dbtp: lj.input_tp != null ? Number(lj.input_tp) : null,
    content_note: "measured only: the stream was extracted and levelled; whether it fits the scene is the edit's call, recorded when the clip is bound to a shot",
    fit: "unassessed until the clip is bound to a shot"
  };
  withSound++;
}
saveRegistry(file, reg);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${n} generated clip(s) inspected · ${withSound} carry a recorded audio track · registry → ${path.relative(SYSTEM, file)}`);
