#!/usr/bin/env node
/**
 * graphic_motion — the film may not stutter inside a graphic's own window.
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
 * Frames are decoded once per block at 480x270 grey and compared with the frame
 * before them; a mean absolute difference under THRESH is the same picture.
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
const THRESH = 0.05;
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

const rows = [];
const blocks = LIMIT ? EP.blocks.slice(0, LIMIT) : EP.blocks;
for (const b of blocks) {
  if (!(b.elements || []).length) continue;
  const frames = framesOf(b.audioStart, b.seconds);
  const d = [];
  for (let i = 1; i < frames.length; i++) d.push(diff(frames[i - 1], frames[i]));
  for (const e of b.elements) {
    const k0 = Math.max(0, Math.round(e.in * FPS) - 1);
    const k1 = Math.min(d.length, Math.round(e.out * FPS));
    const win = d.slice(k0, k1);
    if (!win.length) continue;
    let dup = 0, run = 0, longest = 0;
    for (const x of win) { if (x < THRESH) { dup++; run++; longest = Math.max(longest, run); } else run = 0; }
    const mean = win.reduce((a, x) => a + x, 0) / win.length;
    const sd = Math.sqrt(win.reduce((a, x) => a + (x - mean) ** 2, 0) / win.length);
    rows.push({ block: b.id, element: e.id, type: e.type, in: e.in, out: e.out,
      frames: win.length + 1, dup, longest_run: longest,
      mean: +mean.toFixed(2), sd: +sd.toFixed(2), max: +Math.max(...win).toFixed(2) });
  }
}
fs.rmSync(tmp, { recursive: true, force: true });

const fails = rows.filter((r) => r.dup > 0);
const summary = {
  rule: "GRAPHIC_MOTION_NO_STUTTER",
  film: FILM, fps: FPS, elements: rows.length,
  elements_with_duplicates: fails.length,
  frames_measured: rows.reduce((a, r) => a + r.frames, 0),
  duplicate_frames: rows.reduce((a, r) => a + r.dup, 0),
  worst: rows.slice().sort((a, c) => c.dup - a.dup).slice(0, 5),
  result: fails.length ? "FAIL" : "PASS",
};
if (JSONOUT) console.log(JSON.stringify({ summary, rows }, null, 1));
else {
  console.log(`GRAPHIC_MOTION_NO_STUTTER — ${summary.result}`);
  console.log(`film ${FILM} · ${FPS} fps · ${summary.elements} element windows · ${summary.frames_measured} frames measured · ${summary.duplicate_frames} repeated`);
  for (const r of rows.slice().sort((a, c) => c.dup - a.dup).slice(0, 12))
    console.log(`  ${r.block} ${r.element.padEnd(9)} ${r.type.padEnd(12)} ${r.in.toFixed(2)}-${r.out.toFixed(2)}  dup ${r.dup}/${r.frames}  longest run ${r.longest_run}  mean ${r.mean} sd ${r.sd} max ${r.max}`);
}
process.exit(fails.length ? 1 : 0);
