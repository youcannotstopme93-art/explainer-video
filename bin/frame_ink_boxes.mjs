#!/usr/bin/env node
/* Every gold ink box on a frame, and every intersection between them.
 *
 *   node bin/frame_ink_boxes.mjs <film> <time> [--json]
 *   node bin/frame_ink_boxes.mjs <episodeDir> --titles [--from=0] [--to=999]
 *
 * Owner rule (31 Dec 23:15): any two things on screen at the same moment must
 * have a pixel gap between them — title × title, title × counter, title × rule,
 * counter × rule. The measurement is the frame, not the data.
 *
 * The declared rectangles in episode.json do not bound what is drawn: a 196px
 * counter in a box that ends at y=660 drew ink down to y=766, six pixels above
 * the hook title. This tool measures the ink itself.
 *
 * Gold is #D8B850 and the mask is tight (±16 per channel) so a fire, a sunset or
 * a sepia plate does not become a box. Components are joined into one box per
 * text line (same row band, horizontally adjacent), then every pair is compared.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

/* Two golds are on screen and both are ink: the peach keyword #FFC47D that
 * block.html draws for titles, and the darker #D8B850 the timeline, counter and
 * table strokes use. Masking only #D8B850 made the tool blind to every title —
 * a title overlapping another element measured as "no ink at all". */
/* The ink colours are the renderer's own: a title is #FAF7EF white with a #f0d47a
 * keyword, and the element strokes are the darker gold. Reading them from block.html
 * means the tool sees what block.html draws — masking one gold made it blind to every
 * white title, which is worse than a tool that does not run: it answers confidently
 * about half the picture (independent review, 2 Jan 2027). */
export const INK_COLOURS = (() => {
  const fallback = [[255, 196, 125], [216, 184, 80], [250, 247, 239], [240, 212, 122]];
  try {
    const html = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "engine", "block.html"), "utf8");
    const hexes = [...html.matchAll(/#([0-9a-fA-F]{6})\b/g)].map((m) => m[1]);
    const keep = [...new Set(hexes)].filter((h) => {
      const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
      return Math.min(r, g, b) > 150;   // light ink on a dark plate, never a shadow or a plate colour
    }).map((h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]);
    return keep.length ? [...new Set([...fallback, ...keep].map((c) => c.join(",")))].map((c) => c.split(",").map(Number)) : fallback;
  } catch { return fallback; }
})();
const GOLDS = INK_COLOURS;
/* the colours this tool masks, for a test or a person to read */
if (process.argv.includes("--colours")) { console.log(JSON.stringify(INK_COLOURS)); process.exit(0); }

const SCALE = 2;               // analyse at half resolution: 960x540
const ROW_JOIN = 8;            // px at analysis scale: same line if this close
const MIN_H = 2, MIN_W = 3;    // ignore specks

function rawAt(film, t, w, h) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", film, "-frames:v", "1",
    "-vf", `scale=${Math.round(w / SCALE)}:${Math.round(h / SCALE)}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`frame at ${t}s: ${String(r.stderr).slice(-160)}`);
  return { buf: r.stdout, w: Math.round(w / SCALE), h: Math.round(h / SCALE) };
}

function boxes(buf, w, h) {
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3;
    const near = GOLDS.some((g) => Math.abs(buf[i] - g[0]) <= 16 && Math.abs(buf[i + 1] - g[1]) <= 16 && Math.abs(buf[i + 2] - g[2]) <= 20);
    if (near) mask[y * w + x] = 1;
  }
  /* connected components, 4-neighbour, iterative */
  const seen = new Uint8Array(w * h), comps = [];
  const stack = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x;
    if (!mask[k] || seen[k]) continue;
    let x0 = x, x1 = x, y0 = y, y1 = y, n = 0;
    stack.length = 0; stack.push(k); seen[k] = 1;
    while (stack.length) {
      const p = stack.pop(), py = Math.floor(p / w), px = p - py * w;
      n++;
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
      const nb = [p - 1, p + 1, p - w, p + w];
      for (const q of nb) {
        if (q < 0 || q >= w * h || seen[q] || !mask[q]) continue;
        if ((q === p - 1 || q === p + 1) && Math.floor(q / w) !== py) continue;
        seen[q] = 1; stack.push(q);
      }
    }
    if (x1 - x0 + 1 >= MIN_W && y1 - y0 + 1 >= MIN_H) comps.push({ x0, x1, y0, y1, n });
  }
  /* one box per text line: components sharing a row band and near in x */
  comps.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const lines = [];
  for (const c of comps) {
    const host = lines.find((l) => !(c.y1 < l.y0 - ROW_JOIN || c.y0 > l.y1 + ROW_JOIN) && !(c.x1 < l.x0 - 40 || c.x0 > l.x1 + 40));
    if (host) {
      host.x0 = Math.min(host.x0, c.x0); host.x1 = Math.max(host.x1, c.x1);
      host.y0 = Math.min(host.y0, c.y0); host.y1 = Math.max(host.y1, c.y1); host.n += c.n;
    } else lines.push({ ...c });
  }
  return lines
    .filter((l) => l.n >= 12)
    .map((l) => ({ x0: l.x0 * SCALE, x1: l.x1 * SCALE, y0: l.y0 * SCALE, y1: l.y1 * SCALE, px: l.n * SCALE * SCALE }))
    .sort((a, b) => a.y0 - b.y0);
}

/* Parts of one word are one object: a diacritic, a dot or a hamza sits a few
 * pixels above its own letters and overlaps them horizontally. Without this
 * merge the tool reported a word against its own dot as an intersection — a
 * FAIL on a title that is perfectly clean. Two different objects (a title and a
 * counter, a title and a rule 48 px below it) are further apart than this. */
function mergeSameWord(bs) {
  const out = [];
  for (const b of bs) {
    const host = out.find((o) => Math.min(o.x1, b.x1) - Math.max(o.x0, b.x0) > 0
      && Math.max(o.y0, b.y0) - Math.min(o.y1, b.y1) <= 12);
    if (host) {
      host.x0 = Math.min(host.x0, b.x0); host.x1 = Math.max(host.x1, b.x1);
      host.y0 = Math.min(host.y0, b.y0); host.y1 = Math.max(host.y1, b.y1); host.px += b.px;
    } else out.push({ ...b });
  }
  return out.sort((a, b) => a.y0 - b.y0);
}

const overlap = (a, b) => {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) + 1;
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + 1;
  return w > 0 && h > 0 ? { w, h, px: w * h } : null;
};

function measure(film, t, W, H) {
  const { buf, w, h } = rawAt(film, t, W, H);
  const bs = mergeSameWord(boxes(buf, w, h));
  const hits = [];
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const o = overlap(bs[i], bs[j]);
    if (o) hits.push({ a: [bs[i].y0, bs[i].y1], b: [bs[j].y0, bs[j].y1], px: o.px });
  }
  /* The smallest gap between any two boxes, measured on BOTH axes: a pair
   * that is far apart horizontally and level vertically is not a -45 px gap,
   * it is a positive gap. Overlapping on both axes is an intersection and the
   * gap is 0, never a negative number. (Owner, 2027-01-01: «ممنوع يطلع سالب
   * لما مفيش تقاطع. الفجوة محورين مش محور واحد».) */
  let minGap = null;
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const a = bs[i], b = bs[j];
    const dx = Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1) - 1);
    const dy = Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1) - 1);
    const g = Math.max(dx, dy);
    if (minGap == null || g < minGap) minGap = g;
  }
  return { at: t, boxes: bs, intersections: hits, min_gap_px: minGap, verdict: hits.length ? "FAIL" : "PASS" };
}

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const pos = args.filter((a) => !a.startsWith("--"));
const epDir = path.resolve(pos[0] || ".");
const ep = fs.existsSync(path.join(epDir, "episode.json")) ? JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8")) : null;
/* the film can be named directly, so the tool can measure a test film that
 * lives beside the project instead of only out/episode.mp4 */
const filmArg = (args.find((a) => a.startsWith("--film=")) || "").split("=")[1];
/* the film's name is the episode's own: a project whose film is cleanroom.mp4 was
 * measured against a path that does not exist (independent review, 2 Jan 2027) */
const filmName = (() => { try { return JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8")).fileName || "episode.mp4"; } catch { return "episode.mp4"; } })();
const film = filmArg ? path.resolve(filmArg) : (ep ? path.resolve(epDir, "out", filmName) : path.resolve(pos[0]));
const W = (ep && ep.width) || 1920, H = (ep && ep.height) || 1080;

if (args.includes("--titles") && ep) {
  const from = Number((args.find((a) => a.startsWith("--from=")) || "").split("=")[1] || 0);
  const to = Number((args.find((a) => a.startsWith("--to=")) || "").split("=")[1] || 1e9);
  const rows = [];
  for (const b of ep.blocks || []) for (const t of b.titles || []) {
    const at = b.audioStart + (Number(t.in) + Number(t.out)) / 2;
    if (at < from || at > to) continue;
    try {
      const m = measure(film, at, W, H);
      /* how many titles the episode says are on screen at this instant. Two
       * declared titles that draw as ONE ink box are on top of each other: the
       * boxes are joined row by row, so an overlap cannot show up as an
       * intersection — it disappears into a single box. That is the merge. */
      const onScreen = (ep.blocks || []).flatMap((x) => (x.titles || []).filter((y) => at >= x.audioStart + Number(y.in) && at <= x.audioStart + Number(y.out))).length;
      const merged = (m.boxes || []).length < onScreen;
      /* a merged box is the overlap: two declared titles drawn as one cannot be
       * told apart on the frame, which is exactly what the rule forbids */
      rows.push({ block: b.id, text: t.text, gold: t.gold || "", titles_on_frame: onScreen, merged, ...m, verdict: merged ? "FAIL" : m.verdict });
    } catch (e) { rows.push({ block: b.id, text: t.text, error: e.message, verdict: "UNVERIFIED" }); }
  }
  const fails = rows.filter((r) => r.verdict === "FAIL" || r.merged);
  if (asJson) console.log(JSON.stringify({ film, measured: rows.length, fail: fails.length, rows }, null, 1));
  else {
    for (const r of rows) console.log(`${String(r.verdict).padEnd(6)} ${r.block} ${String(r.at).padStart(8)}s boxes ${r.boxes ? r.boxes.length : 0} min gap ${r.min_gap_px}${r.intersections && r.intersections.length ? " INTERSECTIONS " + JSON.stringify(r.intersections) : ""}  «${r.text}»`);
    console.log(`${rows.length} frames: ${fails.length} with an intersection or a merged box`);
  }
  process.exit(fails.length ? 1 : 0);
} else {
  const t = Number(pos[1]);
  const r = measure(film, t, W, H);
  if (asJson) console.log(JSON.stringify(r, null, 1));
  else {
    for (const b of r.boxes) console.log(`box y ${b.y0}-${b.y1} (h ${b.y1 - b.y0 + 1})  x ${b.x0}-${b.x1}  ${b.px} px`);
    console.log(`min gap ${r.min_gap_px} px · ${r.intersections.length} intersection(s) · ${r.verdict}`);
  }
  process.exit(r.verdict === "PASS" ? 0 : 1);
}
