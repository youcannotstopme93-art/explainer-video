#!/usr/bin/env node
// Measure the film once, in pieces, and keep the numbers.
//
// Counting frames on a 15-minute film outlasts a single run window, so the count
// was never available and the gate could not judge the film at all. This measures
// the film in segments, stores each segment's result the moment it lands, and
// resumes at the next segment. The total is a measurement on this film's own
// hash, never an estimate from the duration.
//
//   node bin/film_evidence.mjs --film PATH [--segments N] [--show]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const film = opt("film");
if (!film) { console.error("--film is required"); process.exit(2); }
const abs = path.resolve(film);
const sha256 = (p) => {
  const h = crypto.createHash("sha256"); const fd = fs.openSync(p, "r"); const b = Buffer.allocUnsafe(1 << 20);
  try { let n; while ((n = fs.readSync(fd, b, 0, b.length, null)) > 0) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); }
  return h.digest("hex");
};
const probe = (a) => {
  const r = spawnSync("ffprobe", a, { encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error((r.stderr || "").slice(-300));
  return r.stdout;
};
const sha = sha256(abs);
const outDir = path.join(path.dirname(abs), "film_evidence");
fs.mkdirSync(outDir, { recursive: true });
const file = path.join(outDir, `${sha.slice(0, 16)}.json`);
let rec = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { film: abs, film_sha256: sha, segments: [] };
if (args.includes("--show")) { console.log(JSON.stringify(rec, null, 1)); process.exit(0); }

if (!rec.duration || !rec.width) {
  const j = JSON.parse(probe(["-v", "error", "-show_entries", "format=duration:stream=width,height,r_frame_rate,nb_frames",
    "-select_streams", "v:0", "-of", "json", abs]));
  rec.duration = +j.format.duration;
  const st = (j.streams || [])[0] || {};
  rec.width = st.width; rec.height = st.height; rec.r_frame_rate = st.r_frame_rate; rec.header_frames = st.nb_frames || null;
  fs.writeFileSync(file, JSON.stringify(rec, null, 1));
  console.log(`probe: ${rec.duration}s · ${rec.width}x${rec.height} · ${rec.r_frame_rate}`);
}

if (args.includes("--gaps")) {
  // The black-gap scan is one pass over every frame with signalstats, and on a
  // 15-minute film that pass outlasts a run window. It is measured in segments,
  // each segment's rows stored as they land, and the gaps derived once every
  // segment is in. A gap crossing a segment edge is joined, not lost.
  const nseg = Number(opt("segments", 8));
  const seg = rec.duration / nseg;
  rec.gapSegments = rec.gapSegments || [];
  const have = new Set(rec.gapSegments.map((g) => g.index));
  for (let i = 0; i < nseg; i++) {
    if (have.has(i)) continue;
    const a = +(i * seg).toFixed(3), b = +(Math.min(rec.duration, (i + 1) * seg)).toFixed(3);
    const t0 = Date.now();
    const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(a), "-t", String(b - a), "-i", abs,
      "-vf", "drawbox=x=56:y=44:w=130:h=130:color=black:t=fill,signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-",
      "-an", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 28 });
    const rows = [...String(r.stdout).matchAll(/pts_time:([\d.]+)[\s\S]*?YMAX=([\d.]+)/g)]
      .map((m) => [+(a + Number(m[1])).toFixed(3), Number(m[2])]);
    rec.gapSegments.push({ index: i, from: a, to: b, rows: rows.length, data: rows, ms: Date.now() - t0 });
    rec.gapSegments.sort((x, y) => x.index - y.index);
    fs.writeFileSync(file, JSON.stringify(rec));
    console.log(`gap segment ${i + 1}/${nseg} ${a}-${b}s: ${rows.length} frames (${Date.now() - t0} ms)`);
  }
  if (rec.gapSegments.length === nseg) {
    const all = rec.gapSegments.flatMap((g) => g.data).sort((x, y) => x[0] - y[0]);
    const FLOOR = Number(opt("floor", 32));
    const ramp = (i) => { let n2 = 0, prev = Infinity; for (let k = i - 1; k >= 0 && k >= i - 6; k--) { if (all[k][1] < FLOOR) break; if (all[k][1] < prev) { n2++; prev = all[k][1]; } else break; } return n2; };
    const gaps = []; let start = null, lastT = null, sIdx = null;
    for (let i = 0; i < all.length; i++) {
      const t = all[i][0], y = all[i][1];
      if (y < FLOOR) { if (start == null) { start = t; sIdx = i; } lastT = t; }
      else if (start != null) { const end = +(lastT + 1 / 30).toFixed(3); gaps.push({ start, end, seconds: +(end - start).toFixed(3), sudden: ramp(sIdx) < 3 }); start = null; }
    }
    if (start != null) gaps.push({ start, end: lastT, seconds: +(lastT - start).toFixed(3), sudden: ramp(sIdx) < 3 });
    rec.blackGaps = gaps; rec.gapsFloor = FLOOR; rec.gapsMeasured = true;
    fs.writeFileSync(file, JSON.stringify(rec));
    console.log(`black gaps ${gaps.length} · ${gaps.reduce((x, g) => x + g.seconds, 0).toFixed(2)}s · sudden ${gaps.filter((g) => g.sudden).length} · frames ${all.length}`);
  } else console.log(`gap segments ${rec.gapSegments.length}/${nseg} stored — run again to continue`);
  process.exit(0);
}

const n = Number(opt("segments", 8));
const seg = rec.duration / n;
const done = new Set(rec.segments.map((s) => s.index));
for (let i = 0; i < n; i++) {
  if (done.has(i)) continue;
  const a = +(i * seg).toFixed(3), b = +(Math.min(rec.duration, (i + 1) * seg)).toFixed(3);
  const t0 = Date.now();
  // -read_intervals seeks to the keyframe before the start and counts that
  // pre-roll in the segment (it over-counted this film by 661 frames). An exact
  // seek with a duration does not: the decoder starts at the requested time.
  const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(a), "-t", String(b - a), "-i", abs,
    "-map", "0:v:0", "-an", "-sn", "-f", "null", "-progress", "pipe:1", "-"], { encoding: "utf8", maxBuffer: 1 << 26 });
  const frames = Math.max(...[...String(r.stdout).matchAll(/^frame=(\d+)$/gm)].map((m) => +m[1]));
  rec.segments.push({ index: i, from: a, to: b, frames, ms: Date.now() - t0 });
  rec.segments.sort((x, y) => x.index - y.index);
  fs.writeFileSync(file, JSON.stringify(rec, null, 1));
  console.log(`segment ${i + 1}/${n} ${a}-${b}s: ${frames} frames (${Date.now() - t0} ms)`);
}
const total = rec.segments.reduce((x, s) => x + (s.frames || 0), 0);
rec.frames = total; rec.measured = true; rec.at = new Date().toISOString();
fs.writeFileSync(file, JSON.stringify(rec, null, 1));
console.log(`frames ${total} · duration ${rec.duration}s · ${rec.width}x${rec.height} · cache ${file}`);
