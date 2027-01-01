#!/usr/bin/env node
// Measure the DB Cooper title shape on a reference frame.
//
// The recorded shape (docs/DELIVERY_CHECKS.md, item 3): one line, text #FAF7EF
// with one keyword #FFC47D, the gold rule 4-5 px thick under the keyword only,
// ink height 93-112 px, rule 170-204 px from the bottom of a 1080 frame.
//
// Everything here is measured from pixels. The gold mask is the title's own
// peach (#FFC47D), not the darker element gold: a rule is a long unbroken run
// of that colour in one row, which is what separates it from a gold glyph.
//
//   node bin/title_ref_measure.mjs <frame> [--json]
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const asJson = args.includes('--json');

function raw(f) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(String(r.stderr).slice(-200));
  return r.stdout;
}
function dims(f) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f], { encoding: 'utf8' });
  const [w, h] = String(r.stdout).trim().split(',').map(Number);
  return { w, h };
}

const { w, h } = dims(file);
const buf = raw(file);
const px = (x, y) => { const i = (y * w + x) * 3; return [buf[i], buf[i + 1], buf[i + 2]]; };
const isGold = ([r, g, b]) => Math.abs(r - 255) <= 24 && Math.abs(g - 196) <= 28 && Math.abs(b - 125) <= 34;
const isWhite = ([r, g, b]) => r >= 232 && g >= 228 && b >= 214 && Math.abs(r - b) <= 34;
const luma = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

const y0 = Math.floor(h * 0.60);
const rows = [];
for (let y = y0; y < h; y++) {
  let goldRun = 0, bestGold = 0, goldN = 0, whiteN = 0, darkN = 0;
  for (let x = 0; x < w; x++) {
    const p = px(x, y);
    if (isGold(p)) { goldN++; goldRun++; if (goldRun > bestGold) bestGold = goldRun; } else goldRun = 0;
    if (isWhite(p)) whiteN++;
    if (luma(p) < 80) darkN++;
  }
  rows.push({ y, bestGold, goldN, whiteN, darkN });
}

/* the rule: consecutive rows with one long unbroken gold run */
const ruleRows = rows.filter((r) => r.bestGold >= Math.min(160, w * 0.12));
const groups = [];
for (const r of ruleRows) {
  const last = groups[groups.length - 1];
  if (last && r.y - last.y1 <= 1) { last.y1 = r.y; last.rows++; } else groups.push({ y0: r.y, y1: r.y, rows: 1 });
}
/* the rule is a thin line: 4-5 px in the recorded shape. A taller group is the
 * keyword's own descenders touching the line, not the line itself. */
const thin = groups.filter((g) => g.rows >= 2 && g.rows <= 7);
const rule = (thin.length ? thin : groups).sort((a, b) => b.rows - a.rows)[0] || null;

/* the text: rows with glyph ink above the rule (or anywhere if no rule) */
const limitY = rule ? rule.y0 - 1 : h;
const textRows = rows.filter((r) => r.y < limitY && (r.whiteN + r.goldN) > 12 && r.darkN > 4);
const inkTop = textRows.length ? textRows[0].y : null;
const inkBottom = textRows.length ? textRows[textRows.length - 1].y : null;

/* lines: a vertical gap of more than 14 px with no glyph rows starts a new line */
const bands = [];
for (const r of textRows) {
  const last = bands[bands.length - 1];
  if (last && r.y - last.y1 <= 14) { last.y1 = r.y; } else bands.push({ y0: r.y, y1: r.y });
}

const out = {
  file,
  width: w, height: h,
  rule: rule ? { top: rule.y0, bottom: rule.y1, thickness: rule.rows, from_bottom: h - 1 - rule.y1 } : null,
  ink_top: inkTop, ink_bottom: inkBottom,
  ink_height: inkTop != null ? inkBottom - inkTop + 1 : null,
  lines: bands.length,
  line_bands: bands,
  gold_pixels: rows.reduce((n, r) => n + r.goldN, 0),
  white_pixels: rows.reduce((n, r) => n + r.whiteN, 0),
};
if (asJson) console.log(JSON.stringify(out, null, 1));
else console.log(`${file}: rule ${rule ? `${rule.rows}px @ ${h - 1 - rule.y1} from bottom` : 'none'} · ink ${out.ink_height}px · lines ${out.lines}`);
