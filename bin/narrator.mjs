// Is the narrator actually in the film?
//
// A file hash proves the recording was not modified; it says nothing about
// whether its sound reached the film. This compares the energy envelope of the
// film's own audio with the envelope of the approved recording: if the narrator
// is in the mix, the two move together, sample window by sample window. A tone,
// silence, or a different take does not correlate.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const run = (args) => new Promise((res, rej) => {
  const p = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
  let o = "", e = "";
  p.stdout.on("data", (d) => (o += d));
  p.stderr.on("data", (d) => (e += d));
  p.on("close", (c) => (c === 0 ? res(o) : rej(new Error(e.slice(-300)))));
  p.on("error", rej);
});

// momentary loudness (400 ms) every 100 ms — the same measure the mix uses
async function series(file) {
  const out = await run(["-hide_banner", "-nostats", "-i", file,
    "-af", "ebur128=metadata=1,ametadata=mode=print:file=-", "-f", "null", "-"]);
  const s = [];
  let t = null;
  for (const line of out.split("\n")) {
    const mt = line.match(/pts_time:([0-9.]+)/);
    if (mt) { t = parseFloat(mt[1]); continue; }
    const ms = line.match(/lavfi\.r128\.M=(-?[0-9.]+)/);
    if (ms && t != null) s.push({ t, v: parseFloat(ms[1]) });
  }
  return s;
}

function pearson(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 10) return null;
  let sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
  const ma = sa / n, mb = sb / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    num += x * y; da += x * x; db += y * y;
  }
  if (!da || !db) return null;
  return num / Math.sqrt(da * db);
}

/**
 * @returns {{result:"PASS"|"FAIL", detail:string, correlation:number|null}}
 */
export async function narratorInMix({ film, recording, floorLufs = -45, windowS = 1 }) {
  if (!film || !fs.existsSync(film)) return { result: "FAIL", detail: "no film to measure", correlation: null };
  if (!recording || !fs.existsSync(recording)) return { result: "FAIL", detail: "no approved recording to compare with", correlation: null };
  let a, b;
  try { a = await series(film); b = await series(recording); }
  catch (e) { return { result: "FAIL", detail: `the envelopes could not be measured: ${e.message.slice(0, 120)}`, correlation: null }; }
  if (a.length < 10 || b.length < 10)
    return { result: "FAIL", detail: `too little audio to compare (film ${a.length} windows, recording ${b.length})`, correlation: null };

  // only windows where the recording actually carries sound: silence carries no
  // information and would drag the correlation up on its own
  const n = Math.min(a.length, b.length);
  const xs = [], ys = [];
  for (let i = 0; i < n; i++) if (b[i].v > floorLufs) { xs.push(a[i].v); ys.push(b[i].v); }
  if (xs.length < Math.max(10, n * 0.15))
    return { result: "FAIL", detail: `only ${xs.length} of ${n} windows carry sound in the recording — nothing to correlate`, correlation: null };
  // one-second windows: the momentary series is 100 ms, so a window is a mean of
  // ten of them. A tone or silence cannot follow a narrator's phrasing at this
  // scale, and a real narrator follows it closely
  const bucket = (arr, win = windowS) => {
    const per = Math.max(1, Math.round(win / 0.1));
    const out = [];
    for (let i = 0; i + per <= arr.length; i += per) {
      let sum = 0;
      for (let j = 0; j < per; j++) sum += arr[i + j];
      out.push(sum / per);
    }
    return out;
  };
  const xb0 = bucket(xs), yb0 = bucket(ys);
  // A short film cannot fill ten one-second windows, and pearson needs ten values:
  // the check then returned "a flat envelope on one side", which was untrue — the
  // envelope was fine, there were simply too few windows to correlate. The window
  // now shortens until the film yields enough windows, and a film that is still
  // too short says so instead of blaming a flat envelope.
  let win = windowS, xb = xb0, yb = yb0;
  while (xb.length < 10 && win > windowS / 8) { win = win / 2; xb = bucket(xs, win); yb = bucket(ys, win); }
  if (xb.length < 10)
    return { result: "FAIL", detail: `too short to correlate: ${xb.length} windows of ${win}s from ${xs.length} sounding 100ms frames — a film needs at least 10`, correlation: null };
  const r = pearson(xb, yb);
  if (r == null) return { result: "FAIL", detail: "the correlation could not be computed (a flat envelope on one side)", correlation: null };
  const rr = +r.toFixed(3);
  return {
    result: rr >= 0.7 ? "PASS" : "FAIL",
    correlation: rr,
    detail: `film envelope vs recording over ${xb.length} windows of ${win}s (${xs.length} sounding 100ms frames) · r = ${rr}${rr >= 0.7 ? " — the narrator's sound is in the film" : " — the film does not carry this recording"}`,
  };
}
