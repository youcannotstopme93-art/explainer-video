/* Measuring a film from its own bytes, so a second gate pass is a real measurement.
 *
 * Independent review, 2 Jan 2027: pass 2 re-read pass 1's sealed numbers, so the
 * agreement between the passes was a tautology — the same cache checked against
 * itself. Both passes now call this, and pass 2 calls it with the cache bypassed.
 */
import { spawn } from "node:child_process";

export function countFrames(film) {
  return new Promise((resolve) => {
    const p = spawn("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0",
      "-show_entries", "stream=nb_read_frames", "-of", "json", film]);
    let o = "";
    p.stdout.on("data", (d) => (o += d));
    p.on("error", () => resolve(null));
    p.on("close", (c) => {
      if (c !== 0) return resolve(null);
      try { const n = parseInt((JSON.parse(o).streams || [{}])[0].nb_read_frames, 10); resolve(Number.isFinite(n) && n > 0 ? n : null); }
      catch { resolve(null); }
    });
  });
}

/* A gap is a frame with nothing in it: the brightest pixel, with the logo masked
 * out because the logo is always there and is not content. A fade ramps down over
 * at least three frames; a cut does not. */
export async function scanBlackGaps(film, { fps = 30, ymaxFloor = 32, mask = "drawbox=x=56:y=44:w=130:h=130:color=black:t=fill" } = {}) {
  const out = await new Promise((res, rej) => {
    const p = spawn("ffmpeg", ["-v", "error", "-i", film, "-vf",
      `${mask},signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-`, "-an", "-f", "null", "-"],
      { stdio: ["ignore", "pipe", "pipe"] });
    let o = ""; p.stdout.on("data", (d) => (o += d));
    p.on("close", (c) => (c === 0 ? res(o) : rej(new Error("scan failed"))));
    p.on("error", rej);
  });
  const rows = [...out.matchAll(/pts_time:([\d.]+)[\s\S]*?YMAX=([\d.]+)/g)].map((m) => ({ t: +m[1], y: +m[2] }));
  const gaps = [];
  const rampBefore = (i) => {
    let n = 0, prev = Infinity;
    for (let k = i - 1; k >= 0 && k >= i - 6; k--) {
      if (rows[k].y < ymaxFloor) break;
      if (rows[k].y < prev) { n++; prev = rows[k].y; } else break;
    }
    return n;
  };
  let start = null, lastT = null, startIdx = null;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.y < ymaxFloor) { if (start == null) { start = r.t; startIdx = i; } lastT = r.t; }
    else if (start != null) {
      const end = +(lastT + 1 / fps).toFixed(3);
      gaps.push({ start, end, seconds: +(end - start).toFixed(3), sudden: rampBefore(startIdx) < 3 });
      start = null;
    }
  }
  if (start != null) gaps.push({ start, end: lastT, seconds: +(lastT - start).toFixed(3), sudden: rampBefore(startIdx) < 3 });
  return gaps;
}
