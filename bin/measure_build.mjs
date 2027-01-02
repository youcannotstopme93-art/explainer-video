#!/usr/bin/env node
/**
 * measure_build — declare what is actually drawn, before anything is judged.
 *
 *   node bin/measure_build.mjs <episodeDir> [--json] [--no-shots] [--no-titles]
 *
 * Three things the gate cannot check without:
 *   · rect  — the box each element occupies, from the engine's own geometry
 *             (engine/elements.js elementBox), so the safe area and the
 *             title/element intersection are measured against the drawing and
 *             not against a guess;
 *   · lines — the box of every drawn line of every title, measured in the real
 *             renderer with the real font (getClientRects on the text node), so
 *             a rule or an element that crosses a word is detectable;
 *   · shots — the plate's shot boundaries, detected on the plate itself, so
 *             "is the frame empty" can be asked of a real shot and not of a
 *             guessed interval.
 *
 * It writes into episode.json and nothing else. Idempotent: running it twice
 * produces the same numbers on the same inputs.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { elementBox } from "../engine/elements.js";
import { systemReadSync } from "../engine/system_read.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM = path.resolve(HERE, "..");
const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const has = (k) => args.includes(`--${k}`);
const only = (() => { const a = args.find((x) => x.startsWith("--blocks=")); return a ? a.split("=")[1].split(",").filter(Boolean) : null; })();
const FORCE = has("force");
/* bin/frame_ink_boxes.mjs analyses at half resolution but reports its boxes
 * already multiplied back into frame pixels, so they are used as they come:
 * doubling them again put every title at y=1368 in a 1080 frame */
const SCALE_INK = 1;
const EP = path.join(epDir, "episode.json");
if (!fs.existsSync(EP)) { console.error(`[measure] no episode.json in ${epDir}`); process.exit(2); }
const ep = JSON.parse(fs.readFileSync(EP, "utf8"));
const CFG = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config.json"));

/* ---- 1 · element rects, from the engine's own geometry ------------------- */
let elCount = 0;
const save = () => fs.writeFileSync(EP, JSON.stringify(ep, null, 1));
for (const b of ep.blocks) {
  if (only && !only.includes(b.id)) continue;
  for (const el of b.elements || []) {
    const box = elementBox(el);
    if (!box || !(box.w > 0) || !(box.h > 0)) { console.error(`[measure] ${b.id} ${el.id}: no box`); continue; }
    el.rect = { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.w), h: Math.round(box.h) };
    elCount++;
  }
}

/* ---- 2 · shot boundaries, detected on the plate -------------------------- */
function shotsOf(plateAbs, seconds) {
  const r = spawnSync("ffmpeg", ["-v", "info", "-i", plateAbs, "-an",
    "-vf", "select='gt(scene,0.28)',showinfo", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 26 });
  const times = [];
  for (const m of (r.stderr || "").matchAll(/pts_time:([0-9.]+)/g)) {
    const t = Number(m[1]);
    if (t > 0.35 && t < seconds - 0.35) times.push(t);
  }
  const cuts = [0, ...times.sort((a, c) => a - c), seconds];
  const out = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = +cuts[i].toFixed(2), b = +cuts[i + 1].toFixed(2);
    if (b - a > 0.2) out.push({ in: a, out: b });
  }
  return out;
}
if (!has("no-shots")) {
  for (const b of ep.blocks) {
    if (only && !only.includes(b.id)) continue;
    if (!FORCE && (b.shots || []).length) continue;
    const plate = path.join(epDir, b.plate);
    if (!fs.existsSync(plate)) { console.error(`[measure] ${b.id}: plate missing ${plate}`); continue; }
    b.shots = shotsOf(plate, b.seconds);
    save();
    console.log(`[measure] ${b.id}: ${b.shots.length} shots`);
  }
}

/* ---- 3 · title rects and line boxes, measured on the film ---------------- */
/* The owner's rule is that the measurement is the frame, not the data. This
 * stage used to read the renderer's DOM (#titles .tt, then a Range over .w and
 * .g). engine/block.html now draws every title line on its own canvas, so those
 * text nodes do not exist and the stage reported "drew nothing" for a film that
 * plainly draws its titles (independent review, 2 Jan 2027). It now measures the
 * film: bin/frame_ink_boxes.mjs reads the ink off a frame at the title's own
 * moment with the renderer's ink colours, joins the pixels into one box per
 * line, and this stage records those boxes. A project with no film has no title
 * measurement, and says so instead of guessing from the DOM. */
if (!has("no-titles")) {
  const filmName = ep.fileName || "episode.mp4";
  const film = path.join(epDir, "out", filmName);
  if (!fs.existsSync(film)) {
    console.error(`[measure] no film at ${path.relative(epDir, film)} — the titles are not measured from the DOM, so they stay unmeasured`);
  } else {
    const TOOL = path.join(HERE, "frame_ink_boxes.mjs");
    for (const b of ep.blocks) {
      if (only && !only.includes(b.id)) continue;
      if (!(b.titles || []).length) continue;
      if (!FORCE && (b.titles || []).every((t) => t.lines && t.lines.length && t.measured_on === "film")) continue;
      const from = Number(b.audioStart || 0), to = from + Number(b.seconds || 0);
      const r = spawnSync("node", [TOOL, epDir, "--titles", "--json", `--from=${from}`, `--to=${to}`], { encoding: "utf8", maxBuffer: 1 << 28 });
      let rows = [];
      try { rows = JSON.parse(r.stdout).rows || []; } catch { rows = []; }
      const mine = rows.filter((x) => x.block === b.id);
      let measured = 0;
      (b.titles || []).forEach((t, i) => {
        const row = mine[i];
        const bs = (row && row.boxes) || [];
        if (!bs.length) { console.error(`[measure] ${b.id} title ${i} drew nothing on the film at ${row ? row.at : "?"}s`); return; }
        /* the tool analyses at half resolution; the boxes are reported in that
         * scale, so they are doubled back into frame pixels */
        const boxes = bs.map((x) => ({ x: x.x0 * SCALE_INK, y: x.y0 * SCALE_INK, w: (x.x1 - x.x0 + 1) * SCALE_INK, h: (x.y1 - x.y0 + 1) * SCALE_INK }));
        const x0 = Math.min(...boxes.map((x) => x.x)), y0 = Math.min(...boxes.map((x) => x.y));
        const x1 = Math.max(...boxes.map((x) => x.x + x.w)), y1 = Math.max(...boxes.map((x) => x.y + x.h));
        t.lines = boxes;
        t.rect = { x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) };
        t.measured_on = "film";
        t.measured_at = row.at;
        measured++;
      });
      save();
      console.log(`[measure] ${b.id}: ${measured}/${(b.titles || []).length} titles measured on the film`);
    }
  }
}

fs.writeFileSync(EP, JSON.stringify(ep, null, 1));
const titleCount = ep.blocks.reduce((n, b) => n + (b.titles || []).filter((t) => t.lines && t.lines.length).length, 0);
const titleTotal = ep.blocks.reduce((n, b) => n + (b.titles || []).length, 0);
const shotTotal = ep.blocks.reduce((n, b) => n + (b.shots || []).length, 0);
console.log(JSON.stringify({
  episode: ep.id, blocks: ep.blocks.length,
  elements_with_rect: elCount, titles_with_lines: `${titleCount}/${titleTotal}`,
  shots: shotTotal, wrote: EP,
}, null, 0));
