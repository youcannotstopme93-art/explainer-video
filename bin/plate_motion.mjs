#!/usr/bin/env node
/* plate_motion — how much does the picture actually move, per second of screen time.
 *
 * The freeze problem is not "the plate is short", it is "the picture stops
 * moving while the block keeps running". That is a motion question, so it needs
 * a motion number, not a duration. This tool is the one number the freeze table
 * quotes, and its method is fixed here so a later run cannot quietly change it:
 *
 *   decode -> fps=2 (one sample every 0.5 s of screen time) -> tblend=difference
 *          -> signalstats -> lavfi.signalstats.YAVG
 *
 * YAVG on the difference of two frames is the mean absolute luma difference of
 * those two frames on the 0–255 scale. The reported motion is the mean of that
 * over every consecutive pair inside the clip. No scale filter: the number is
 * measured at the plate's own resolution, so it is comparable only between
 * plates, and every plate in this episode is 1920x1080.
 *
 *   node bin/plate_motion.mjs <clip.mp4> [more clips...] [--fps=2] [--json]
 *
 * Reads: clip path, pairs sampled, mean, median, max, and the share of pairs
 * under --still (default 1.0) — a pair under that is a still pair.
 * Exit 2 when a clip cannot be read, 0 otherwise. Exit 1 is reserved: this tool
 * reports a measurement, it does not pass or fail a block.
 *
 * The tool is proven by bin/plate_motion_tests.mjs before any real measurement:
 * a static clip must read ~0, a block moving at a known speed must read a
 * predictable value, and the same clip at 4x setpts must read about a quarter.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const FPS = Number(opt("fps", "2"));
const STILL = Number(opt("still", "1.0"));
const JSON_OUT = args.includes("--json");
const clips = args.filter((a) => !a.startsWith("--"));

if (!clips.length) { console.error("usage: node bin/plate_motion.mjs <clip> [...] [--fps=2] [--json]"); process.exit(2); }

function yavgPairs(clip) {
  return new Promise((res) => {
    const pr = spawn("ffmpeg", ["-v", "error", "-nostats", "-i", clip,
      "-vf", `fps=${FPS},tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-`,
      "-an", "-f", "null", "-"]);
    let o = "";
    pr.stdout.on("data", (d) => (o += d));
    pr.stderr.on("data", (d) => (o += d));
    pr.on("error", () => res(null));
    pr.on("close", () => {
      const vals = [...o.matchAll(/lavfi\.signalstats\.YAVG=([\d.]+)/g)].map((m) => parseFloat(m[1]));
      res(vals.length ? vals : null);
    });
  });
}

const stat = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; };
const rows = [];
for (const clip of clips) {
  const exists = fs.existsSync(clip);
  const vals = exists ? await yavgPairs(clip) : null;
  if (!vals) { rows.push({ clip: path.basename(clip), path: clip, error: exists ? "no pairs" : "missing" }); continue; }
  const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
  rows.push({
    clip: path.basename(clip), path: clip, fps: FPS, pairs: vals.length,
    mean: +mean.toFixed(2), median: +stat(vals).toFixed(2), max: +Math.max(...vals).toFixed(2),
    min: +Math.min(...vals).toFixed(2),
    still_share: +(100 * vals.filter((v) => v < STILL).length / vals.length).toFixed(1),
  });
}

const bad = rows.filter((r) => r.error);
if (JSON_OUT) console.log(JSON.stringify({ fps: FPS, still_threshold: STILL, clips: rows.length, errors: bad.length, rows }, null, 1));
else {
  for (const r of rows) {
    if (r.error) console.log(`ERROR ${r.clip}: ${r.error}`);
    else console.log(`${r.clip}\tpairs=${r.pairs}\tmean=${r.mean}\tmedian=${r.median}\tmax=${r.max}\tstill=${r.still_share}%`);
  }
}
process.exit(bad.length ? 2 : 0);
