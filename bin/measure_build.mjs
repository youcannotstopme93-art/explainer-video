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
import { startServer } from "../engine/server.mjs";
import { launch } from "../engine/browser.mjs";
import { systemReadSync } from "../engine/system_read.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM = path.resolve(HERE, "..");
const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const has = (k) => args.includes(`--${k}`);
const only = (() => { const a = args.find((x) => x.startsWith("--blocks=")); return a ? a.split("=")[1].split(",").filter(Boolean) : null; })();
const FORCE = has("force");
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

/* ---- 3 · title rects and line boxes, measured in the renderer ------------ */
if (!has("no-titles")) {
  const { server, port } = await startServer({ systemRoot: SYSTEM, projectDir: epDir });
  const br = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
  const ctx = await br.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  for (const b of ep.blocks) {
    if (only && !only.includes(b.id)) continue;
    if (!(b.titles || []).length) continue;
    if (!FORCE && (b.titles || []).every((t) => t.lines && t.lines.length)) { continue; }
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${port}/engine/block.html?block=${b.id}`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
    await page.waitForTimeout(400);
    const measured = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll("#titles .tt").forEach((d) => {
        const prev = d.style.opacity;
        d.style.opacity = "1";
        const lines = [];
        for (const sel of [".w", ".g"]) {
          const node = d.querySelector(sel);
          if (!node || !node.firstChild) continue;
          const r = document.createRange();
          r.selectNodeContents(node);
          for (const box of r.getClientRects()) {
            if (box.width > 0 && box.height > 0) lines.push({ x: box.x, y: box.y, w: box.width, h: box.height });
          }
        }
        d.style.opacity = prev;
        if (!lines.length) { out.push(null); return; }
        const x0 = Math.min(...lines.map((l) => l.x)), y0 = Math.min(...lines.map((l) => l.y));
        const x1 = Math.max(...lines.map((l) => l.x + l.w)), y1 = Math.max(...lines.map((l) => l.y + l.h));
        out.push({
          rect: { x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) },
          lines: lines.map((l) => ({ x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w), h: Math.round(l.h) })),
        });
      });
      return out;
    });
    (b.titles || []).forEach((t, i) => {
      const m = measured[i];
      if (!m) { console.error(`[measure] ${b.id} title ${i} drew nothing`); return; }
      t.rect = m.rect; t.lines = m.lines;
    });
    save();
    console.log(`[measure] ${b.id}: ${(b.titles || []).length} titles measured`);
    await page.close();
  }
  await br.close();
  server.close();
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
