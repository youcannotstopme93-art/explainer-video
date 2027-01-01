#!/usr/bin/env node
/* plate_motion_tests — prove the motion instrument before trusting a number from it.
 *
 * A measurement tool that has never been shown a known answer is a guess with a
 * decimal point. These tests build three clips whose motion is known by
 * construction and check the tool reads them:
 *
 *   1. a static black clip            -> mean difference must be ~0
 *   2. a 300x300 white block crossing a 1280x720 frame at 150 px/s
 *                                     -> every 0.5 s pair moves the block 75 px, so the
 *                                        changed area is 2*75*300 px and the luma span is
 *                                        219 (16..235 in limited range), not 255
 *   3. the same clip at setpts=PTS*4  -> must read about a quarter of (2), because
 *                                        the picture moves a quarter as far per
 *                                        second of screen time
 *
 * Test 3 is the one the freeze decision rests on: "apparent motion after
 * slowdown" is only meaningful if the instrument is linear in speed.
 * Exit 0 when all pass, 1 when any fails.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "plate-motion-"));
const run = (a) => { const r = spawnSync("ffmpeg", ["-v", "error", "-nostats", ...a], { encoding: "utf8" }); return r.status === 0; };
/* a white box laid over black with overlay: overlay re-evaluates x every frame,
   drawbox on this build does not animate `t`, so it cannot build this clip */
const buildMoving = (out) => run([
  "-f", "lavfi", "-i", "color=c=black:s=1280x720:r=25:d=5",
  "-f", "lavfi", "-i", "color=c=white:s=300x300:r=25:d=5",
  "-filter_complex", "[0][1]overlay=x='150*t':y=210",
  "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "0", out]);
const ff = (out, filter) => run(["-f", "lavfi", "-i", "color=c=black:s=1280x720:r=25:d=5",
  "-vf", filter, "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "0", out]);

const still = path.join(dir, "still.mp4");
const moving = path.join(dir, "moving.mp4");
const slowed = path.join(dir, "slowed.mp4");
const okBuild = ff(still, "null") && buildMoving(moving);
const okSlow = okBuild && run(["-i", moving, "-vf", "setpts=PTS*4", "-an", "-c:v", "libx264", "-crf", "0", slowed]);

const read = (clip) => {
  const r = spawnSync("node", ["bin/plate_motion.mjs", clip, "--json"], { encoding: "utf8" });
  try { return { status: r.status, row: JSON.parse(r.stdout).rows[0] }; } catch { return { status: r.status, row: null }; }
};

const expected = 2 * 75 * 300 / (1280 * 720) * 219; // 10.70
const results = [];
const push = (name, pass, detail) => results.push({ name, pass, detail });

if (!okSlow) { console.log("FAIL build: could not build the test clips"); process.exit(1); }

const s = read(still), m = read(moving), w = read(slowed);
push("static reads zero", s.row && s.row.mean < 0.2, `mean=${s.row && s.row.mean} (want <0.2)`);
push("known speed reads analytic value", m.row && Math.abs(m.row.mean - expected) / expected < 0.2,
  `mean=${m.row && m.row.mean} analytic=${expected.toFixed(2)} (want within 20%)`);
const ratio = m.row && w.row ? w.row.mean / m.row.mean : null;
push("4x slowdown reads about a quarter", ratio !== null && ratio > 0.20 && ratio < 0.30,
  `ratio=${ratio && ratio.toFixed(3)} (want 0.20-0.30)`);
const miss = read(path.join(dir, "does-not-exist.mp4"));
push("missing clip is an error, not a zero", miss.status === 2, `exit=${miss.status} (want 2)`);

for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name} — ${r.detail}`);
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} passed`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(results.every((r) => r.pass) ? 0 : 1);
