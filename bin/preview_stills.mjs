#!/usr/bin/env node
// Preview stills: render one block's frame at a chosen moment through the real
// engine page, without rendering the film.
//
//   node bin/preview_stills.mjs <episodeDir> --at=b07@198.5,b22@631.2 --out=/tmp/stills
//
// Times are absolute seconds in the episode. The still is the same page the
// renderer draws, so what the still shows is what the film would show.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../engine/server.mjs';
import { launch } from '../engine/browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM = path.resolve(HERE, '..');
const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith('--')) || '.');
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const OUT = path.resolve(opt('out', '/tmp/stills'));
const pairs = String(opt('at', '')).split(',').filter(Boolean).map((s) => {
  const [id, t] = s.split('@');
  return { id: id.trim(), t: Number(t) };
});
fs.mkdirSync(OUT, { recursive: true });

const CFG = JSON.parse(fs.readFileSync(path.join(SYSTEM, 'config.json'), 'utf8'));
const EP = JSON.parse(fs.readFileSync(path.join(epDir, 'episode.json'), 'utf8'));
/* The page clamps a frame index to B.frameCount, and the renderer sets that from
 * the frames it actually extracted. A stale 750 in the file makes the page ask
 * for frames that do not exist and draw black, which looks exactly like a block
 * with no plate. Sync it to what is on disk for the stills, then put it back. */
const frameCounts = {};
for (const b of EP.blocks) {
  const d = path.join(epDir, 'out', 'frames', b.id);
  if (!fs.existsSync(d)) continue;
  const n = fs.readdirSync(d).filter((f) => f.startsWith('f_')).length;
  if (n && n !== b.frameCount) { frameCounts[b.id] = b.frameCount; b.frameCount = n; }
}
if (Object.keys(frameCounts).length) fs.writeFileSync(path.join(epDir, 'episode.json'), JSON.stringify(EP, null, 1));
const byId = new Map(EP.blocks.map((b) => [b.id, b]));

const { server, port } = await startServer({ systemRoot: SYSTEM, projectDir: epDir, port: 0 });
const br = await launch({ playwrightPath: CFG.playwrightPath, chromePath: CFG.chromePath });
const ctx = await br.newContext({ viewport: { width: EP.width || 1920, height: EP.height || 1080 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();

const made = [];
let current = null;
for (const { id, t } of pairs) {
  const b = byId.get(id);
  if (!b) { console.error(`no block ${id}`); continue; }
  const rel = +(t - b.audioStart).toFixed(3);
  if (rel < 0 || rel > b.seconds) { console.error(`${id} ${t} outside the block (${b.audioStart}..${b.audioStart + b.seconds})`); continue; }
  if (current !== id) {
    await page.goto(`http://127.0.0.1:${port}/engine/block.html?block=${id}`, { waitUntil: 'networkidle' });
    current = id;
  }
  await page.evaluate((s) => window.prepare(s), rel);
  await page.evaluate((s) => window.seekTo(s), rel);
  const file = path.join(OUT, `${id}_${String(t).replace('.', 'p')}.png`);
  /* the canvas, not the compositor: a page screenshot can come back as a stale
   * surface — b27's left third returned black while the canvas itself was drawn
   * full frame (toDataURL of the same canvas at the same moment was bright across
   * its whole width). A still that is not the canvas is not evidence. */
  const url = await page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"));
  fs.writeFileSync(file, Buffer.from(String(url).split(",")[1], "base64"));
  made.push({ block: id, at: t, rel, file });
  console.log(`still ${file} (${id} @ ${t}s)`);
}
await br.close();
if (server && server.close) server.close();
if (Object.keys(frameCounts).length) {
  const back = JSON.parse(fs.readFileSync(path.join(epDir, 'episode.json'), 'utf8'));
  for (const b of back.blocks) if (frameCounts[b.id] !== undefined) b.frameCount = frameCounts[b.id];
  fs.writeFileSync(path.join(epDir, 'episode.json'), JSON.stringify(back, null, 1));
}
fs.writeFileSync(path.join(OUT, 'stills.json'), JSON.stringify(made, null, 1));
console.log(`${made.length} still(s) in ${OUT}`);
