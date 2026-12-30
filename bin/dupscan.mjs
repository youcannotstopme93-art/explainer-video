/* Duplicate material, measured on the film itself.
 *
 * Two different moments of the film must not carry the same image. The screen is
 * perceptual first (a 64-bit dHash at 32x32 on every sampled frame, which is
 * cheap enough for the whole film) and then verified by PSNR on the same frames
 * at 480x270: a dHash alone fires on any two similar textures, so it only picks
 * the candidates and never decides. A pair counts as a duplicate when the
 * pictures are far apart in time (>= minSeparation), perceptually near
 * (hamming <= dhashMax) AND numerically near (psnr >= psnrMin).
 *
 * dHash alone is not a verdict: on ocean footage two unrelated frames reach
 * hamming 2, which is why the PSNR gate exists and why this checker is proved by
 * a negative test (bin/dup_selftest.mjs) before it is trusted.
 */
import { spawn } from "node:child_process";

const raw = (args) => new Promise((res, rej) => {
  const p = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
  const chunks = []; let e = "";
  p.stdout.on("data", (d) => chunks.push(d));
  p.stderr.on("data", (d) => (e += d));
  p.on("close", (c) => (c === 0 ? res(Buffer.concat(chunks)) : rej(new Error(e.slice(-300)))));
  p.on("error", rej);
});

async function frames(film, fps, w, h) {
  const buf = await raw(["-v", "error", "-i", film, "-vf", `fps=${fps},scale=${w}:${h},format=gray`, "-f", "rawvideo", "-"]);
  const px = w * h;
  const n = Math.floor(buf.length / px);
  return { buf, n, px };
}

function dhashAt(buf, i, px, w) {
  // 32x32 gray -> 9x8 by box average, then 64 bits of horizontal gradient
  const small = new Float64Array(9 * 8);
  const sx = w / 9, sy = Math.sqrt(px / w) / 8;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 9; x++) {
      let s = 0, c = 0;
      const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { s += buf[i * px + yy * w + xx]; c++; }
      small[y * 9 + x] = s / c;
    }
  }
  let bits = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    bits <<= 1n;
    if (small[y * 9 + x] > small[y * 9 + x + 1]) bits |= 1n;
  }
  return bits;
}

const popcount = (x) => { let c = 0; while (x) { x &= x - 1n; c++; } return c; };

function psnr(a, b, pa, pb, px) {
  let s = 0;
  for (let k = 0; k < px; k++) { const d = a[pa + k] - b[pb + k]; s += d * d; }
  const mse = s / px;
  return mse <= 0 ? 99 : 10 * Math.log10((255 * 255) / mse);
}

export async function duplicateMaterial(film, { fps = 0.5, dhashMax = 8, psnrMin = 35, minSeparation = 5 } = {}) {
  const small = await frames(film, fps, 32, 32);
  const big = await frames(film, fps, 480, 270);
  const n = Math.min(small.n, big.n);
  const hashes = new Array(n);
  for (let i = 0; i < n; i++) hashes[i] = dhashAt(small.buf, i, small.px, 32);
  const dup = [];
  let worst = { psnr: -1 };
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dt = (j - i) / fps;
      if (dt < minSeparation) continue;
      const h = popcount(hashes[i] ^ hashes[j]);
      if (h > dhashMax) continue;
      const p = psnr(big.buf, big.buf, i * big.px, j * big.px, big.px);
      if (p > worst.psnr) worst = { psnr: p, t1: +(i / fps).toFixed(2), t2: +(j / fps).toFixed(2), hamming: h };
      if (p >= psnrMin) dup.push({ t1: +(i / fps).toFixed(2), t2: +(j / fps).toFixed(2), psnr: +p.toFixed(1), hamming: h });
    }
  }
  dup.sort((a, b) => b.psnr - a.psnr);
  return { frames: n, sampled_fps: fps, pairs_at_or_above_psnr: dup.length, worst_psnr_pair: worst, duplicates: dup.slice(0, 50) };
}
