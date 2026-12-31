#!/usr/bin/env node
/**
 * graphic_motion — the film may not stutter inside a graphic's own window, and a
 * map's camera may not stand still.
 *
 *   node bin/graphic_motion.mjs --film <film.mp4> --episode <episode.json> [--json] [--limit N]
 *
 * The rule: the film runs at 30 fps, and no frame may repeat inside the window
 * of a moving graphic. A repeated frame in the graphics layer reads as a stutter
 * — the one defect a viewer notices without knowing why. Footage may repeat a
 * frame (a 25 fps plate written at 30 does exactly that, and that is fine); a
 * graphic may not, because a graphic is the thing that is supposed to be moving.
 *
 * The window measured is the element's own (audioStart+in .. audioStart+out), not
 * the block's: a block can be still while no graphic is on screen, and calling
 * that a stutter would be a false alarm.
 *
 * Two measurements, because they answer two different questions:
 *
 *   identical — the frame's bytes are the frame before it. This is a repeated
 *               frame, the stutter. It must be zero.
 *   travel    — the difference between the window's first and last frame. A
 *               camera that pans or zooms slowly can move less per frame than
 *               the eye resolves at 480x270, so a per-frame threshold calls a
 *               slow pan a stutter. That was this tool's first bug: THRESH 0.05
 *               grey levels flagged 375 clean frames in one film. Travel asks
 *               the question the rule is actually about: did the camera go
 *               anywhere? A map that does not travel 2 grey levels across its
 *               own window is a still image with a caption, and that is a
 *               defect, not a stutter.
 *
 * Frames are decoded once per block at 480x270 grey.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const FILM = path.resolve(opt("film"));
const EPISODE = path.resolve(opt("episode"));
const LIMIT = Number(opt("limit", "0"));
const JSONOUT = args.includes("--json");
/* a frame counts as standing still (reported, not failed) below this */
const STILL = 0.02;
/* a map's camera has to move at least this much between the window's first and
 * last frame to read as a camera and not as a still */
const MAP_TRAVEL = 2.0;
if (!FILM || !EPISODE || !fs.existsSync(FILM) || !fs.existsSync(EPISODE)) {
  console.error("usage: graphic_motion --film <film.mp4> --episode <episode.json> [--json] [--limit N]");
  process.exit(2);
}
const EP = JSON.parse(fs.readFileSync(EPISODE, "utf8"));
const FPS = EP.fps || 30;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gmotion-"));

function framesOf(start, seconds) {
  /* raw grey frames, no image files and no header to parse: the size of one
   * frame is known (480x270), so the byte stream is split on that boundary.
   * The first version of this read PGM headers and silently mis-sliced them,
   * which turned moving frames into "duplicates" — a measurement bug that would
   * have condemned a clean film. */
  const raw = path.join(tmp, "f.raw");
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", String(start), "-t", String(seconds), "-i", FILM,
    "-vf", "scale=480:270,format=gray", "-f", "rawvideo", "-pix_fmt", "gray", raw], { encoding: "utf8" });
  if (r.status !== 0) throw new Error((r.stderr || "").slice(-200));
  const buf = fs.readFileSync(raw);
  fs.rmSync(raw, { force: true });
  const FRAME = 480 * 270;
  const n = Math.floor(buf.length / FRAME);
  const out = [];
  for (let i = 0; i < n; i++) out.push(buf.subarray(i * FRAME, (i + 1) * FRAME));
  return out;
}
const diff = (a, b) => {
  let s = 0, n = 0;
  for (let i = 0; i < a.length; i += 7) { let v = a[i] - b[i]; if (v < 0) v = -v; s += v; n++; }
  return s / n;
};
const same = (a, b) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

const rows = [];
const blocks = LIMIT ? EP.blocks.slice(0, LIMIT) : EP.blocks;
for (const b of blocks) {
  if (!(b.elements || []).length) continue;
  const frames = framesOf(b.audioStart, b.seconds);
  const d = [], ident = [];
  for (let i = 1; i < frames.length; i++) { ident.push(same(frames[i - 1], frames[i])); d.push(diff(frames[i - 1], frames[i])); }
  for (const e of b.elements) {
    const k0 = Math.max(0, Math.round(e.in * FPS) - 1);
    const k1 = Math.min(d.length, Math.round(e.out * FPS));
    if (k1 <= k0) continue;
    const win = d.slice(k0, k1), idw = ident.slice(k0, k1);
    const wf = frames.slice(k0, k1 + 1);
    let dup = 0, run = 0, longest = 0, still = 0;
    for (let i = 0; i < win.length; i++) {
      if (idw[i]) { dup++; run++; longest = Math.max(longest, run); } else run = 0;
      if (win[i] < STILL) still++;
    }
    const travel = diff(wf[0], wf[wf.length - 1]);
    /* a jump is a frame that moves much more than the frames around it: the
     * camera change could have introduced one. The entrance is excluded (the
     * graphic appearing is a change by design), and each frame is compared with
     * the median of its six neighbours, not with the window mean — a window
     * mean is dominated by the entrance, and the first version of this check
     * flagged 52 of 54 clean windows with it. */
    let jump = 0, jumpAt = -1, jumpRatio = 0;
    /* the rule is about camera motion: a counter that ticks and a row that
     * reveals are discrete by design, so only a map window is held to it */
    for (let i = (e.type === "map" ? 12 : win.length); i < win.length - 1; i++) {
      const nb = [];
      for (let k = i - 3; k <= i + 3; k++) if (k !== i && k >= 0 && k < win.length) nb.push(win[k]);
      nb.sort((a, c) => a - c);
      const med = nb[Math.floor(nb.length / 2)] || 0;
      const ratio = med > 0.001 ? win[i] / med : 0;
      if (win[i] > 8 && ratio > 6) { jump++; if (ratio > jumpRatio) { jumpRatio = ratio; jumpAt = i; } }
    }
    const mean = win.reduce((a, x) => a + x, 0) / win.length;
    const sd = Math.sqrt(win.reduce((a, x) => a + (x - mean) ** 2, 0) / win.length);
    const frozen = e.type === "map" && travel < MAP_TRAVEL;
    rows.push({ block: b.id, element: e.id, type: e.type, in: e.in, out: e.out,
      frames: wf.length, identical: dup, longest_run: longest, still,
      travel: +travel.toFixed(2), mean: +mean.toFixed(2), sd: +sd.toFixed(2), max: +Math.max(...win).toFixed(2),
      jumps: jump, jump_at: jumpAt, jump_ratio: +jumpRatio.toFixed(1),
      fail: dup > 0 || frozen || jump > 0,
      why: dup > 0 ? "repeated frame" : frozen ? "map camera does not travel" : jump > 0 ? "sudden jump" : "" });
  }
}
fs.rmSync(tmp, { recursive: true, force: true });

const fails = rows.filter((r) => r.fail);
const summary = {
  rule: "GRAPHIC_MOTION_NO_STUTTER",
  film: FILM, fps: FPS, elements: rows.length,
  frames_measured: rows.reduce((a, r) => a + r.frames, 0),
  identical_frames: rows.reduce((a, r) => a + r.identical, 0),
  still_frames_below_0_02: rows.reduce((a, r) => a + r.still, 0),
  map_travel_min: Math.min(...rows.filter((r) => r.type === "map").map((r) => r.travel)),
  failed_elements: fails.length,
  windows_with_jumps: rows.filter((r) => r.jumps > 0).length,
  worst: rows.slice().sort((a, c) => c.identical - a.identical || a.travel - c.travel).slice(0, 5),
  result: fails.length ? "FAIL" : "PASS",
};
if (JSONOUT) console.log(JSON.stringify({ summary, rows }, null, 1));
else {
  console.log(`GRAPHIC_MOTION_NO_STUTTER — ${summary.result}`);
  console.log(`film ${FILM} · ${FPS} fps · ${summary.elements} element windows · ${summary.frames_measured} frames · ${summary.identical_frames} repeated frames · ${summary.still_frames_below_0_02} frames still (<0.02 grey) · min map travel ${summary.map_travel_min}`);
  for (const r of rows.slice().sort((a, c) => (c.fail - a.fail) || c.identical - a.identical || a.travel - c.travel).slice(0, 12))
    console.log(`  ${r.fail ? "FAIL" : "ok  "} ${r.block} ${r.element.padEnd(11)} ${r.type.padEnd(10)} ${r.in.toFixed(2)}-${r.out.toFixed(2)}  identical ${r.identical}/${r.frames}  run ${r.longest_run}  travel ${r.travel}  still ${r.still}  ${r.why}`);
}
process.exit(fails.length ? 1 : 0);
