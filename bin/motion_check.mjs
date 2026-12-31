#!/usr/bin/env node
/* motion_check — a picture that does not move is not a moving picture.
 *
 * A block can pass every black check and still be a still frame: blackdetect
 * asks whether there is light, not whether anything changes. The v6 render had
 * ten seconds of plate and twenty of nothing, and a still frame with a title on
 * it would have passed blackdetect just as quietly.
 *
 * This samples one frame a second across the whole film, measures how much each
 * sample differs from the one before it (ffmpeg tblend=difference + the mean
 * luma of the difference), and calls a run of samples under the threshold a
 * still window. A still window longer than two seconds is a failure: the owner's
 * rule is that every block carries a moving picture for its whole length.
 *
 *   node bin/motion_check.mjs <film> --episode=<episode.json>
 *                                [--min-diff=1.0] [--max-still=2.0] [--json]
 *
 * One row per block: first second with motion, share of samples that moved, the
 * longest still window, and the verdict. Exit 1 when any block fails.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const film = args.find((a) => !a.startsWith("--"));
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const EP = opt("episode", null);
const MIN_DIFF = parseFloat(opt("min-diff", "1.0"));
const MAX_STILL = parseFloat(opt("max-still", "2.0"));
const JSON_OUT = args.includes("--json");

if (!film || !fs.existsSync(film)) { console.error(`no film: ${film}`); process.exit(2); }
if (!EP || !fs.existsSync(EP)) { console.error(`no episode: ${EP}`); process.exit(2); }
const ep = JSON.parse(fs.readFileSync(EP, "utf8"));

/* mean luma of the difference between consecutive one-second samples */
function diffsFor(start, dur) {
  return new Promise((res) => {
    const pr = spawn("ffmpeg", ["-v", "error", "-nostats", "-ss", String(start), "-t", String(dur), "-i", film,
      "-vf", "fps=1,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-",
      "-an", "-f", "null", "-"]);
    let o = "";
    pr.stdout.on("data", (d) => (o += d));
    pr.stderr.on("data", (d) => (o += d));
    pr.on("error", () => res(null));
    pr.on("close", () => {
      const vals = [...o.matchAll(/lavfi\.signalstats\.YAVG=([\d.]+)/g)].map((m) => parseFloat(m[1]));
      res(vals);
    });
  });
}

const rows = [];
for (const b of ep.blocks || []) {
  const start = Number(b.audioStart || 0), dur = Number(b.seconds || (b.audioEnd - b.audioStart) || 30);
  const vals = await diffsFor(start, dur);
  if (!vals || !vals.length) { rows.push({ block: b.id, error: "no samples" , pass: false }); continue; }
  const moved = vals.map((v) => v >= MIN_DIFF);
  let run = 0, longest = 0;
  for (const m of moved) { if (m) run = 0; else { run += 1; longest = Math.max(longest, run); } }
  /* the sample that opens a still window is the last one that moved, so a window
     of n still samples covers n seconds of screen time */
  const firstMotion = moved.indexOf(true);
  const pct = +(100 * moved.filter(Boolean).length / moved.length).toFixed(1);
  rows.push({
    block: b.id, samples: moved.length,
    first_motion_s: firstMotion < 0 ? null : +(start + firstMotion + 1).toFixed(0),
    moving_pct: pct, longest_still_s: +longest.toFixed(1),
    pass: longest <= MAX_STILL,
  });
}

const failed = rows.filter((r) => !r.pass);
if (JSON_OUT) {
  console.log(JSON.stringify({ film: path.basename(film), min_diff: MIN_DIFF, max_still: MAX_STILL, blocks: rows.length, failed: failed.length, rows }, null, 1));
} else {
  for (const r of rows) {
    if (r.error) console.log(`FAIL ${r.block}: ${r.error}`);
    else if (!r.pass) console.log(`FAIL ${r.block}: still for ${r.longest_still_s}s (limit ${MAX_STILL}s), moving ${r.moving_pct}%`);
  }
  const worst = rows.filter((r) => !r.error).sort((a, b) => b.longest_still_s - a.longest_still_s)[0];
  console.log(`${rows.length} block(s), ${failed.length} with a still window over ${MAX_STILL}s` +
    (worst ? ` · longest still window ${worst.longest_still_s}s in ${worst.block}` : ""));
}
process.exit(failed.length ? 1 : 0);
