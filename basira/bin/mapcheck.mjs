// Does the map actually draw itself? Measured on the frames, not on the source.
// Three frames (10%, 50%, 90%): the gold route must grow, the labels must appear
// after it, and the camera must move (the frames must differ outside the route).
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const W = 480, H = 270;   // analysis resolution: enough for ink, cheap to read

const raw = (args) => new Promise((res, rej) => {
  const p = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
  const c = []; let e = "";
  p.stdout.on("data", (d) => c.push(d));
  p.stderr.on("data", (d) => (e += d));
  p.on("close", (x) => (x === 0 ? res(Buffer.concat(c)) : rej(new Error(e.slice(-200)))));
  p.on("error", rej);
});

async function frameRGB(file, t) {
  return raw(["-v", "error", "-ss", String(t), "-i", file, "-frames:v", "1",
    "-vf", `scale=${W}:${H}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
}

function stats(buf, panel) {
  let gold = 0, text = 0, outside = 0;
  const n = W * H;
  // the panel is declared in frame coordinates; the analysis runs at 480x270
  const px0 = panel ? ((panel.cx - panel.w / 2) * W) / 1920 : 0;
  const px1 = panel ? ((panel.cx + panel.w / 2) * W) / 1920 : W;
  const py0 = panel ? ((panel.cy - panel.h / 2) * H) / 1080 : 0;
  const py1 = panel ? ((panel.cy + panel.h / 2) * H) / 1080 : H;
  for (let i = 0; i < n; i++) {
    const r = buf[i * 3], g = buf[i * 3 + 1], b = buf[i * 3 + 2];
    const isGold = r > 150 && g > 110 && b < 120 && r - b > 60;       // the route, the coast, the rules
    if (isGold) {
      gold++;
      const x = i % W, y = (i / W) | 0;
      if (panel && (x < px0 || x > px1 || y < py0 || y > py1)) outside++;
    }
    // names are measured inside the panel only: a bright plate outside it is
    // picture, not type, and counting it would make the rule unmeasurable
    if (r > 200 && g > 200 && b > 190) {
      const x = i % W, y = (i / W) | 0;
      if (!panel || (x >= px0 && x <= px1 && y >= py0 && y <= py1)) text++;
    }
  }
  return { gold: gold / n, text: text / n, outside };
}

function diff(a, b) {
  let s = 0;
  for (let i = 0; i < W * H * 3; i += 3) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  return s / (W * H * 3 * 255);
}

export async function mapSelfDrawing({ file, thresholds = {}, from = null, to = null, panel = null }) {
  if (!file || !fs.existsSync(file)) return { result: "FAIL", detail: "no map clip to measure" };
  const dur = await new Promise((res) => {
    const p = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
    let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => res(parseFloat(o.trim()) || 0));
  });
  if (!dur) return { result: "FAIL", detail: "the map clip has no readable duration" };
  // a window inside the film (the map element's own life), or the whole clip
  const t0 = from != null ? from : 0;
  const t1 = to != null ? to : dur;
  const span = Math.max(0.2, t1 - t0);
  const times = [t0 + span * 0.1, t0 + span * 0.5, t0 + span * 0.9];
  let frames;
  try { frames = await Promise.all(times.map((t) => frameRGB(file, t))); }
  catch (e) { return { result: "FAIL", detail: `frames could not be read: ${e.message.slice(0, 120)}` }; }
  const s = frames.map((f) => stats(f, panel));
  const grow = s[2].gold > s[0].gold * 1.15;                       // the route grows
  // names must be absent (or nearly) at the start and present at the end
  const labels = s[2].text > 0.00015 && s[0].text < s[2].text * 0.5;
  // a still picture scores 0 here by construction; this clip scores 0.0086 at
  // the overlay-safe land opacity, so 0.005 separates movement from a still frame
  const camera = diff(frames[0], frames[2]) > 0.005;
  // the chart is a bounded panel: no gold may sit outside the rectangle it
  // declares, so the coast and the route can never scatter over the picture
  const spill = s.reduce((a, b) => a + b.outside, 0);
  const contained = !panel || spill === 0;
  const missing = [];
  if (!grow) missing.push(`the gold route does not grow (${(s[0].gold * 100).toFixed(3)}% → ${(s[2].gold * 100).toFixed(3)}%)`);
  if (!labels) missing.push(`no place names appear (${(s[0].text * 100).toFixed(3)}% → ${(s[2].text * 100).toFixed(3)}%)`);
  if (!camera) missing.push(`the camera does not move (frame difference ${diff(frames[0], frames[2]).toFixed(4)})`);
  if (!contained) missing.push(`${spill} gold pixels sit outside the map panel`);
  const line = `gold ${(s[0].gold * 100).toFixed(3)}%→${(s[1].gold * 100).toFixed(3)}%→${(s[2].gold * 100).toFixed(3)}% · text ${(s[0].text * 100).toFixed(3)}%→${(s[2].text * 100).toFixed(3)}% · camera diff ${diff(frames[0], frames[2]).toFixed(4)}${panel ? ` · gold outside panel ${spill}` : ""}`;
  return missing.length
    ? { result: "FAIL", detail: `${missing.join("; ")} · ${line}` }
    : { result: "PASS", detail: `route grows, names appear, camera moves${panel ? ", chart stays inside its panel" : ""} · ${line}` };
}

if (process.argv[1] && process.argv[1].endsWith("mapcheck.mjs")) {
  mapSelfDrawing({ file: process.argv[2] }).then((r) => { console.log(r.result, "—", r.detail); process.exitCode = r.result === "PASS" ? 0 : 1; });
}
