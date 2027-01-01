#!/usr/bin/env node
/* motion_stepping_tests — the tool must tell a held frame from a slow move.
 * Two clips with a known construction:
 *   stepped: every source frame is held 6 times  -> longest_still must be >= 5
 *   smooth : a continuously moving block at 2 px/frame -> longest_still must be <= 1
 * Without both, the number the freeze decision rests on is unproven. */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "step-"));
const ff = (out, args) => spawnSync("ffmpeg", ["-v", "error", "-y", ...args, out], { encoding: "utf8" }).status === 0;
const smooth = path.join(dir, "smooth.mp4");
const stepped = path.join(dir, "stepped.mp4");
const ok1 = ff(smooth, ["-f", "lavfi", "-i", "color=c=black:s=640x360:r=25:d=1.5",
  "-f", "lavfi", "-i", "color=c=white@1.0:s=200x200:r=25:d=1.5",
  "-filter_complex", "[0][1]overlay=x='10*n':y=80", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "0"]);
// stepped: the smooth clip resampled to 1/6 speed without interpolation
const ok2 = ok1 && ff(stepped, ["-i", smooth, "-vf", "setpts=PTS*6,fps=25", "-an", "-c:v", "libx264", "-crf", "0"]);

const read = (clip) => {
  const r = spawnSync("node", ["bin/motion_stepping.mjs", clip, "--json"], { encoding: "utf8" });
  try { return JSON.parse(r.stdout).rows[0]; } catch { return null; }
};
const s = read(smooth), t = read(stepped);
const out = [];
out.push([ok1 && ok2, "fixtures built", `smooth=${ok1} stepped=${ok2}`]);
out.push([s && s.longest_still <= 1, "smooth motion: no held frames", `longest_still=${s && s.longest_still} (want <= 1)`]);
out.push([t && t.longest_still >= 5, "stepped motion: a real hold is reported", `longest_still=${t && t.longest_still} (want >= 5)`]);
out.push([t && s && s.mean_step / t.mean_step > 3, "stepped motion moves less per frame on average", `smooth ${s && s.mean_step} vs stepped ${t && t.mean_step} (ratio ${t && s ? (s.mean_step / t.mean_step).toFixed(1) : "?"})`]);
for (const [pass, name, d] of out) console.log(`${pass ? "PASS" : "FAIL"}  ${name} — ${d}`);
console.log(`\n${out.filter((o) => o[0]).length}/${out.length} passed`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(out.every((o) => o[0]) ? 0 : 1);
