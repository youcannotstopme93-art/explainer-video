#!/usr/bin/env node
/* motion_stepping — is the motion continuous, or does it step?
 *
 * A single "share of frames under a threshold" answers the wrong question: a
 * slow, smooth move changes very little between two frames, so a threshold calls
 * it a duplicate frame. What separates real motion from a held frame is how long
 * the picture stands still and how far it jumps when it moves again.
 *
 * This reports, per clip:
 *   still_runs        frames whose difference from the previous one is < --still
 *   longest_still     the longest run of those, in frames
 *   jumps             frames whose difference is > --jump
 *   max_jump          the largest single-frame difference
 *
 *   node bin/motion_stepping.mjs <clip> [...] [--still=0.5] [--jump=3] [--w=320] [--json]
 *
 * Frames are decoded to gray at --w wide (default 320) and compared sample by
 * sample; the number is a mean absolute difference on 0-255, so it is a shape
 * measure, not a codec measure. Exit 2 when a clip cannot be read.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const STILL = Number(opt("still", "0.5"));
const JUMP = Number(opt("jump", "3"));
const W = Number(opt("w", "320"));
const JSON_OUT = args.includes("--json");
const clips = args.filter((a) => !a.startsWith("--"));
if (!clips.length) { console.error("usage: node bin/motion_stepping.mjs <clip> [...]"); process.exit(2); }

function frames(clip) {
  const p = spawnSync("ffmpeg", ["-v", "error", "-i", clip, "-vf", `scale=${W}:-2,format=gray`, "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 1 << 30 });
  if (p.status !== 0 || !p.stdout || !p.stdout.length) return null;
  const probe = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", clip], { encoding: "utf8" });
  const [sw, sh] = String(probe.stdout).trim().split(",").map(Number);
  const h = Math.round(sh * W / sw / 2) * 2;
  const size = W * h;
  const n = Math.floor(p.stdout.length / size);
  return { buf: p.stdout, size, n };
}

const rows = [];
for (const clip of clips) {
  const f = frames(clip);
  if (!f) { rows.push({ clip: path.basename(clip), error: "unreadable" }); continue; }
  const diffs = [];
  for (let i = 1; i < f.n; i++) {
    const a = i * f.size, b = (i - 1) * f.size;
    let s = 0;
    for (let j = 0; j < f.size; j++) s += Math.abs(f.buf[a + j] - f.buf[b + j]);
    diffs.push(s / f.size);
  }
  let run = 0, longest = 0, still = 0, jumps = 0, maxJump = 0;
  for (const d of diffs) {
    if (d < STILL) { run++; still++; if (run > longest) longest = run; } else run = 0;
    if (d > JUMP) jumps++;
    if (d > maxJump) maxJump = d;
  }
  rows.push({ clip: path.basename(clip), frames: f.n, transitions: diffs.length,
    still_frames: still, longest_still: longest, jumps, max_jump: +maxJump.toFixed(2),
    mean_step: +(diffs.reduce((x, y) => x + y, 0) / Math.max(diffs.length, 1)).toFixed(2) });
}

if (JSON_OUT) console.log(JSON.stringify({ still_threshold: STILL, jump_threshold: JUMP, width: W, rows }, null, 1));
else for (const r of rows) {
  if (r.error) console.log(`ERROR ${r.clip}: ${r.error}`);
  else console.log(`${r.clip}\tframes=${r.frames}\tlongest_still=${r.longest_still}\tjumps=${r.jumps}\tmax_jump=${r.max_jump}\tstill_frames=${r.still_frames}`);
}
process.exit(rows.some((r) => r.error) ? 2 : 0);
