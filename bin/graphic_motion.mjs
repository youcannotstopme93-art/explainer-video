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
import { windowStats, STILL, MAP_TRAVEL } from "../engine/motion_rule.js";

const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const FILM = path.resolve(opt("film"));
const EPISODE = path.resolve(opt("episode"));
const LIMIT = Number(opt("limit", "0"));
const JSONOUT = args.includes("--json");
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
/* The film starts at zero. A block's audioStart is a position in the approved
 * recording (300 s on this fixture), not in the film, so seeking the film to it
 * found no frames at all: the tool then reported "0 element windows" and the rule
 * could never pass, on a film that has six animated elements. */
let filmOffset = 0;
for (const b of blocks) {
  const at = filmOffset;
  filmOffset += Number(b.seconds) || 0;
  if (!(b.elements || []).length) continue;
  const frames = framesOf(at, b.seconds);
  for (const e of b.elements) {
    const k0 = Math.max(0, Math.round(e.in * FPS) - 1);
    const k1 = Math.min(frames.length - 1, Math.round(e.out * FPS));
    if (k1 <= k0) continue;
    const st = windowStats(frames.slice(k0, k1 + 1), e.type, FPS);
    rows.push({ block: b.id, element: e.id, type: e.type, in: e.in, out: e.out, ...st });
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
  map_travel_min: rows.some((r) => r.type === "map") ? Math.min(...rows.filter((r) => r.type === "map").map((r) => r.travel)) : null,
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
