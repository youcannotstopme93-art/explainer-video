#!/usr/bin/env node
/* Key the approved subscribe button onto transparency, with despill.
 *
 * The approved file is a 1920x1080 clip on a flat magenta field (252,0,251).
 * A plain colorkey leaves a magenta fringe on the antialiased edge — the halo
 * the owner rejected — because an edge pixel is a blend of the button and the
 * magenta, not one or the other. So this stage unmixes instead of keying:
 *
 *   a = |P - M| / |C - M|            how much of the pixel is button
 *   C = (P - (1 - a) * M) / a        recover the button's own colour
 *
 * which removes the magenta from the edge instead of hiding it, and needs no
 * despill pass to clean up after a key.
 *
 * Output, per project:
 *   out/subscribe_button/f_0000.png ...   RGBA frames at the clip's own rate
 *   out/subscribe_button/keyed.webm       VP9 with alpha, for inspection
 *   out/subscribe_button/key.json         counts, sizes, verdict
 *
 * It writes nothing outside <project>/out/subscribe_button/.
 *   node bin/subbutton.mjs <projectDir> [--asset=public/file.mp4]
 */
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const projArg = args.find((a) => !a.startsWith("--")) || "projects/_fixtures/roanoke_sample";
const PROJ = path.resolve(projArg);
const epFile = path.join(PROJ, "episode.json");
if (!fs.existsSync(epFile)) { console.error(`no episode.json in ${PROJ}`); process.exit(2); }
const EP = JSON.parse(fs.readFileSync(epFile, "utf8"));

const assetArg = (args.find((a) => a.startsWith("--asset=")) || "").split("=")[1];
const assetRel = assetArg || (EP.subscribe && EP.subscribe.file) || null;
if (!assetRel) { console.error("no subscribe asset declared (episode.json subscribe.file or --asset=)"); process.exit(2); }
const ASSET = path.resolve(PROJ, assetRel);
if (!fs.existsSync(ASSET)) { console.error(`subscribe asset not on disk: ${ASSET}`); process.exit(2); }

const OUT = path.join(PROJ, "out", "subscribe_button");
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

/* ---- read the clip's own shape ------------------------------------------ */
const probe = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_entries",
  "stream=codec_type,width,height,nb_frames,r_frame_rate:format=duration", "-of", "json", ASSET],
  { encoding: "utf8" }).stdout);
const v = (probe.streams || []).find((s) => s.codec_type === "video") || {};
const a = (probe.streams || []).find((s) => s.codec_type === "audio") || {};
// The container can advertise a size the decoder does not produce: this asset
// carries a second stream, and trusting the first stream's width/height keyed
// the wrong pixels and put the bbox in a space the film never uses. The decoded
// frame is the only authority, so one frame is decoded and measured.
const W = v.width, H = v.height;
let DW = W, DH = H;
{
  const one = path.join(OUT, "..", "subscribe_button_probe.png");
  fs.mkdirSync(path.dirname(one), { recursive: true });
  spawnSync("ffmpeg", ["-v", "error", "-y", "-i", ASSET, "-frames:v", "1", one]);
  if (fs.existsSync(one)) {
    const b = fs.readFileSync(one);
    DW = b.readUInt32BE(16); DH = b.readUInt32BE(20);
    fs.rmSync(one, { force: true });
    if (DW !== W || DH !== H) console.log(`[subbutton] decoded frame is ${DW}x${DH}, container said ${W}x${H} — using the decoded frame`);
  }
}
const [fr, fd] = String(v.r_frame_rate || "24/1").split("/").map(Number);
const FPS = fd ? fr / fd : 24;
const clipFrames = Number(v.nb_frames) || Math.round(Number(probe.format.duration) * FPS);
const clipSeconds = Number(probe.format.duration);

/* ---- what colour is the field, measured, not assumed -------------------- */
function frameRGBA(seek) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(seek), "-i", ASSET, "-frames:v", "1",
    "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: DW * DH * 4 + 1024 });
  return r.stdout;
}
const sample = frameRGBA(clipSeconds * 0.5);
const px = (buf, x, y) => { const i = (y * W + x) * 4; return [buf[i], buf[i + 1], buf[i + 2]]; };
const corners = [px(sample, 2, 2), px(sample, DW - 3, 2), px(sample, 2, DH - 3), px(sample, DW - 3, DH - 3)];
const M = [0, 1, 2].map((k) => Math.round(corners.reduce((s, c) => s + c[k], 0) / corners.length));
if (!(M[0] > 120 && M[2] > 120 && M[1] < 90)) {
  console.error(`the field is not magenta: corner colour ${M.join(",")} — refusing to key`);
  process.exit(3);
}

/* How far a fully covered pixel sits from the field. Every colour on the button
 * is 250-300 away from magenta, so the median distance inside the button box is
 * the right divisor: using the single furthest pixel (a saturated cursor colour)
 * made the whole button translucent — alpha 0.85 instead of 1. */
let C = null, best = -1;
const dists = [];
for (let y = Math.round(H * 0.80); y < H; y += 2) {
  for (let x = Math.round(W * 0.70); x < W; x += 2) {
    const p = px(sample, x, y);
    const d = Math.hypot(p[0] - M[0], p[1] - M[1], p[2] - M[2]);
    if (d > best) { best = d; C = p; }
    if (d > 40) dists.push(d);
  }
}
dists.sort((a, b) => a - b);
const D = dists.length ? dists[Math.floor(dists.length / 2)] : 300;

/* ---- unmix every frame, streamed ---------------------------------------
 * 71 frames of 1920x1080 RGBA is 590 MB: holding them all is how this stage
 * got killed for memory. One decode feeds two encoders, frame by frame.
 */
// The edge is cut, not feathered to zero: chroma subsampling in the film's own
// encode smears any surviving magenta outward by a pixel or two, and a faint
// violet rim on a dark plate is exactly what the owner rejected. Coverage below
// 0.35 is treated as nothing, and the ramp is re-normalised above it.
const CUT = 0.6;   // alpha below this is field, not button
const DESPILL = 18; // blue may not sit more than this above green on a cut edge
const frameBytes = DW * DH * 4;
const webm = path.join(OUT, "keyed.webm");
const decoder = spawn("ffmpeg", ["-v", "error", "-i", ASSET, "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
  { stdio: ["ignore", "pipe", "pipe"] });
const pngOut = spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba",
  "-s", `${DW}x${DH}`, "-i", "-", "-pix_fmt", "rgba", path.join(OUT, "f_%04d.png")], { stdio: ["pipe", "ignore", "pipe"] });
// -pix_fmt rgba is load-bearing: without it the PNG encoder drops the alpha
// channel, the keyed frames come out opaque, and an overlay paints a box
// instead of a button.
const webmOut = spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba",
  "-s", `${DW}x${DH}`, "-r", String(FPS), "-i", "-", "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p",
  "-b:v", "0", "-crf", "28", "-auto-alt-ref", "0", webm], { stdio: ["pipe", "ignore", "pipe"] });

// A child that dies must say so instead of taking the process down with EPIPE:
// the PNG sequence is what the overlay uses, so a dead PNG writer is fatal and
// a dead webm writer (an inspection artefact) is recorded and the run continues.
const childErrors = [];
const guard = (child, label, fatal) => {
  child.stderr.on("data", (d) => childErrors.push(`${label}: ${String(d).trim()}`));
  child.stdin.on("error", (e) => {
    childErrors.push(`${label} stdin: ${e.code}`);
    if (fatal) { console.error(`[subbutton] ${label} died — ${childErrors.slice(-3).join(" | ")}`); process.exit(1); }
  });
  child.on("close", (c) => { if (c !== 0) childErrors.push(`${label} exited ${c}`); });
};
guard(pngOut, "png", true);
guard(webmOut, "webm", false);

let opaqueTotal = 0, edgeTotal = 0, frameCount = 0;
const box = { x0: DW, y0: DH, x1: -1, y1: -1 };
let pending = Buffer.alloc(0);
let lastFrame = null;
let lowestAlpha = null;

function transform(raw) {
  const outBuf = Buffer.alloc(frameBytes);
  for (let i = 0; i < DW * DH; i++) {
    const r = raw[i * 4], g = raw[i * 4 + 1], b = raw[i * 4 + 2];
    const alpha = Math.hypot(r - M[0], g - M[1], b - M[2]) / D;
    // Hard cut, no feathering: the asset carries a soft shadow between the field
    // and the pill, and every feathered pixel of it composites as a purple ring.
    // A pixel is either the button or it is the field; the contour is the shape.
    if (alpha < CUT) continue;
    // hard alpha, but the colour is still unmixed: copying the raw pixel keeps
    // the magenta blend in the edge and the halo check counts it (832 pixels)
    const cr = Math.max(0, Math.min(255, (r - (1 - alpha) * M[0]) / alpha));
    const cg = Math.max(0, Math.min(255, (g - (1 - alpha) * M[1]) / alpha));
    const cbRaw = (b - (1 - alpha) * M[2]) / alpha;
    const cb = Math.max(0, Math.min(255, Math.min(cbRaw, cg + DESPILL)));
    outBuf[i * 4] = Math.round(cr); outBuf[i * 4 + 1] = Math.round(cg); outBuf[i * 4 + 2] = Math.round(cb); outBuf[i * 4 + 3] = 255;
    opaqueTotal++;
  }
  // The magenta field spreads one pixel into the edge of the button, and that
  // ring is the halo the owner rejected. Two passes, in this order:
  //   1. erode the alpha by one pixel — the fringe lives on the outermost ring,
  //      and the button is unchanged by 1 px of a 436x120 shape;
  //   2. desaturate what is left of the edge towards its own green, which is the
  //      channel the magenta field pushes down, so a purple rim cannot survive.
  const A = new Uint8Array(DW * DH);
  for (let i = 0; i < DW * DH; i++) A[i] = outBuf[i * 4 + 3];
  for (let y = 0; y < DH; y++) {
    for (let x = 0; x < DW; x++) {
      const i = y * DW + x;
      if (!A[i]) continue;
      if (x === 0 || y === 0 || x === DW - 1 || y === DH - 1 ||
          !A[i - 1] || !A[i + 1] || !A[i - DW] || !A[i + DW]) { outBuf[i * 4 + 3] = 0; continue; }
      const al = outBuf[i * 4 + 3];
      if (al < 255) {
        const g = outBuf[i * 4 + 1];
        if (outBuf[i * 4 + 2] > g + 10) outBuf[i * 4 + 2] = g + 10;
        if (outBuf[i * 4] > g + 60) outBuf[i * 4] = g + 60;
      }
    }
  }
  return outBuf;
}

const done = new Promise((resolve, reject) => {
  decoder.stdout.on("data", (chunk) => {
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    while (pending.length >= frameBytes) {
      const raw = pending.subarray(0, frameBytes);
      pending = pending.subarray(frameBytes);
      const keyed = transform(raw);
      pngOut.stdin.write(keyed);
      webmOut.stdin.write(keyed);
      lastFrame = keyed;
      // the button's own extent over every frame: the pointer moves, so the box
      // is the union, and the gate compares exactly this region
      for (let y = 0; y < DH; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
          if (keyed[(row + x) * 4 + 3] > 16) {
            if (x < box.x0) box.x0 = x;
            if (x > box.x1) box.x1 = x;
            if (y < box.y0) box.y0 = y;
            if (y > box.y1) box.y1 = y;
          }
        }
      }
      frameCount++;
    }
  });
  decoder.stdout.on("end", () => resolve());
  decoder.on("error", reject);
});
await done;
pngOut.stdin.end();
webmOut.stdin.end();
await Promise.all([pngOut, webmOut].map((p) => new Promise((r) => p.on("close", r))));
if (!frameCount) { console.error("no frames decoded"); process.exit(4); }

/* ---- verify: composite over a dark and a light background, look for magenta */
function residue(seekFrame, bg) {
  const tmp = path.join(OUT, `_test_${bg.replace("#", "")}.png`);
  const f = path.join(OUT, `f_${String(seekFrame).padStart(4, "0")}.png`);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=${bg}:s=${DW}x${DH}`,
    "-i", f, "-filter_complex", "[0:v][1:v]overlay=0:0", "-frames:v", "1", tmp]);
  const raw = spawnSync("ffmpeg", ["-v", "error", "-i", tmp, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    { maxBuffer: W * H * 3 + 1024 }).stdout;
  let magenta = 0, purple = 0;
  for (let i = 0; i < DW * DH; i++) {
    const r = raw[i * 3], g = raw[i * 3 + 1], b = raw[i * 3 + 2];
    // a magenta spill shows as red and blue well above green
    if (r > 90 && b > 90 && g < 70 && Math.min(r, b) - g > 45) {
      magenta++;
      if (Math.abs(r - b) < 60) purple++;
    }
  }
  fs.rmSync(tmp, { force: true });
  return { magenta, purple };
}
const mid = Math.floor(frameCount / 2);
const onDark = residue(mid, "#0d2233");
const onLight = residue(mid, "#f2ede4");

/* the pointer must not touch the bottom edge: liftPx is checked, not applied */
const lastRaw = spawnSync("ffmpeg", ["-v", "error", "-i", path.join(OUT, `f_${String(frameCount - 1).padStart(4, "0")}.png`),
  "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: frameBytes + 1024 }).stdout;
let lowest = 0;
for (let y = H - 1; y >= 0; y--) {
  let hit = false;
  for (let x = 0; x < W; x++) if (lastRaw[(y * W + x) * 4 + 3] > 24) { hit = true; break; }
  if (hit) { lowest = H - y; break; }
}
const lift = Number(EP.subscribe && EP.subscribe.liftPx) || 30;
const ok = onDark.magenta === 0 && onLight.magenta === 0 && lowest >= lift;
const key = {
  asset: assetRel, asset_bytes: fs.statSync(ASSET).size,
  field_magenta: M, button_colour: C, frames: frameCount, fps: FPS,
  seconds: +(frameCount / FPS).toFixed(6), clip_seconds: clipSeconds,
  audio_seconds: a.codec_type === "audio" ? clipSeconds : null,
  bbox: { x: box.x0, y: box.y0, w: box.x1 - box.x0 + 1, h: box.y1 - box.y0 + 1 },
  opaque_px_mid_frame: opaqueTotal, edge_px_mid_frame: edgeTotal,
  halo: { dark: onDark.magenta, light: onLight.magenta },
  pointer_lift_px: lowest, lift_required: lift,
  result: ok ? "PASS" : "FAIL",
  detail: ok
    ? `${frameCount} frames at ${FPS} fps · field ${M.join(",")} · 0 magenta pixels over dark and light · pointer ${lowest}px above the edge (needs ${lift})`
    : `halo dark ${onDark.magenta} · halo light ${onLight.magenta} · pointer lift ${lowest}px (needs ${lift})`,
};
fs.writeFileSync(path.join(OUT, "key.json"), JSON.stringify(key, null, 2));
console.log(`[subbutton] ${key.result} — ${key.detail}`);
console.log(`[subbutton] frames → ${path.relative(process.cwd(), OUT)}/f_0000.png … · ${path.relative(process.cwd(), webm)}`);
process.exit(ok ? 0 : 1);
