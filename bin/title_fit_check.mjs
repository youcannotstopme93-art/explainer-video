#!/usr/bin/env node
/* title_fit_check — no title may leave the frame.
 *
 * The page is 1920x1080 and a title is drawn as a canvas (or two, when the line
 * has to be set on two lines). This walks every title of every block, seeks the
 * page to the title's own mid-point, and reads the box of each drawn canvas.
 * A canvas that starts left of 0, ends right of 1920, or leaves the frame top or
 * bottom is a clipped title: the frame would show part of a sentence.
 *
 *   node bin/title_fit_check.mjs <episodeDir> [--blocks=b01,b02] [--json]
 *
 * exit 0: every title inside the frame. exit 1: at least one is not.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../engine/server.mjs';
import { launch } from '../engine/browser.mjs';
import { systemReadSync } from "../engine/system_read.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM = path.resolve(HERE, '..');
const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith('--')) || '.');
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const only = String(opt('blocks', '')).split(',').filter(Boolean);
const asJson = args.includes('--json');

/* the rule, in one place, so the test can put a case through it without a page */
export function titleFitViolations(rows, W = 1920, H = 1080) {
  const bad = [];
  for (const r of rows) {
    if (r.docW !== W) bad.push(`${r.block}#${r.index}: document width ${r.docW}, not ${W}`);
    for (const b of r.boxes) {
      if (b.l < 0) bad.push(`${r.block}#${r.index}: title starts at x=${b.l}`);
      if (b.r > W) bad.push(`${r.block}#${r.index}: title ends at x=${b.r}`);
      if (b.t < 0) bad.push(`${r.block}#${r.index}: title starts at y=${b.t}`);
      if (b.b > H) bad.push(`${r.block}#${r.index}: title ends at y=${b.b}`);
    }
  }
  return bad;
}

if (process.argv[1] && process.argv[1].endsWith('title_fit_check.mjs')) {
  const EP = JSON.parse(fs.readFileSync(path.join(epDir, 'episode.json'), 'utf8'));
  const blocks = EP.blocks.filter((b) => !only.length || only.includes(b.id));
  const { server, port } = await startServer({ systemRoot: SYSTEM, projectDir: epDir, port: 0 });
  const CFG = JSON.parse(systemReadSync({ systemDir: SYSTEM }, "config.json"));
  const br = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
  const ctx = await br.newContext({ viewport: { width: EP.width || 1920, height: EP.height || 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const rows = [];
  for (const b of blocks) {
    await page.goto(`http://127.0.0.1:${port}/engine/block.html?block=${b.id}`, { waitUntil: 'networkidle' });
    for (let i = 0; i < (b.titles || []).length; i++) {
      const t = b.titles[i];
      const mid = +(t.in + (t.out - t.in) / 2).toFixed(3);
      await page.evaluate((s) => window.prepare(s), mid);
      await page.evaluate((s) => window.seekTo(s), mid);
      const m = await page.evaluate(() => {
        const el = document.getElementById('titles');
        const boxes = [];
        for (const k of el.children) {
          if (getComputedStyle(k).opacity === '0') continue;
          const cvs = [...k.querySelectorAll('canvas')];
          for (const c of (cvs.length ? cvs : [k])) {
            const r = c.getBoundingClientRect();
            boxes.push({ l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) });
          }
        }
        return { docW: document.documentElement.scrollWidth, boxes };
      });
      rows.push({ block: b.id, index: i, docW: m.docW, boxes: m.boxes });
    }
  }
  await br.close();
  if (server && server.close) server.close();
  const bad = titleFitViolations(rows, EP.width || 1920, EP.height || 1080);
  const titles = rows.length;
  const lines = rows.reduce((n, r) => n + (r.boxes.length > 1 ? 1 : 0), 0);
  if (asJson) console.log(JSON.stringify({ titles, twoLine: lines, violations: bad.length, detail: bad }, null, 1));
  else console.log(`title fit: ${titles} title(s) in ${blocks.length} block(s), ${lines} on two lines, ${bad.length} outside the frame`);
  for (const b of bad.slice(0, 40)) console.error(`  ${b}`);
  process.exit(bad.length ? 1 : 0);
}
