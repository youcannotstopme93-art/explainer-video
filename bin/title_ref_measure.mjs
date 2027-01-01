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
/* the rule on a dark plate is the same hue, dimmer: a tight mask on the peach
 * dropped it on three of the fourteen reference frames. */
const isRuleGold = ([r, g, b]) => r >= 205 && g >= 150 && g <= 215 && b >= 85 && b <= 165 && (r - b) >= 55 && (g - b) >= 25;
/* the anti-aliased edge of a glyph is the difference between 98 and 103 px of
 * ink depending on the plate behind it: a bright sky clips the edge rows out of
 * a tight mask and the same title measures shorter. The threshold sits at the
 * edge's colour, not the core's. */
const isWhite = ([r, g, b]) => r >= 214 && g >= 208 && b >= 194 && Math.abs(r - b) <= 42;
const luma = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

/* A title glyph carries its own dark shadow; a bright cloud or a pale rock does
 * not. Requiring a dark neighbour within a few pixels is what separates the
 * title's ink from a photographic background, and it is why the plain colour
 * masks gave 90-258 px of "ink" on the reference frames. */
const dark = new Uint8Array(w * h);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (luma(px(x, y)) < 70) dark[y * w + x] = 1;
const hasDarkNear = (x, y, r = 7) => {
  for (let dy = -r; dy <= r; dy++) {
    const yy = y + dy; if (yy < 0 || yy >= h) continue;
    for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx; if (xx < 0 || xx >= w) continue;
      if (dark[yy * w + xx]) return true;
    }
  }
  return false;
};

const y0 = Math.floor(h * 0.60);
const rows = [];
for (let y = y0; y < h; y++) {
  let goldRun = 0, bestGold = 0, goldN = 0, whiteN = 0, darkN = 0;
  for (let x = 0; x < w; x++) {
    const p = px(x, y);
    /* the rule is a line, not a glyph: it carries no shadow, so the run is
     * counted on the plain gold mask while the text needs the shadow */
    if (isGold(p) || isRuleGold(p)) { goldRun++; if (goldRun > bestGold) bestGold = goldRun; if (hasDarkNear(x, y)) goldN++; } else goldRun = 0;
    if (isWhite(p) && hasDarkNear(x, y)) whiteN++;
    if (luma(p) < 80) darkN++;
  }
  rows.push({ y, bestGold, goldN, whiteN, darkN });
}

/* the rule: consecutive rows with one long unbroken gold run */
const ruleRows = rows.filter((r) => r.bestGold >= Math.min(160, w * 0.12));
const groups = [];
for (const r of ruleRows) {
  const last = groups[groups.length - 1];
  if (last && r.y - last.y1 <= 1) { last.y1 = r.y; last.rows++; last.best = Math.max(last.best, r.bestGold); } else groups.push({ y0: r.y, y1: r.y, rows: 1, best: r.bestGold });
}
/* the rule is a thin line: 4-5 px in the recorded shape. A taller group is the
 * keyword's own descenders touching the line, not the line itself. */
const thin = groups.filter((g) => g.rows >= 2 && g.rows <= 7);
/* the rule is the group with the longest unbroken run of gold, not the tallest:
 * a keyword's descenders form a taller group than the line under it. */
const rule = (thin.length ? thin : groups).sort((a, b) => b.best - a.best)[0] || null;

/* the text: rows with glyph ink above the rule (or anywhere if no rule) */
const limitY = rule ? rule.y0 - 1 : h;
/* the band is measured against the frame's own strongest text row, not against
 * a fixed pixel count: a dark plate lets faint anti-aliased rows through and a
 * bright one clips them, and the same title measured 103 px on one and 98 on the
 * other. A row belongs to the line when it carries a real share of the ink. */
const above = rows.filter((r) => r.y < limitY);
const peak = Math.max(1, ...above.map((r) => r.whiteN + r.goldN));
const textRows = above.filter((r) => (r.whiteN + r.goldN) >= Math.max(6, Math.round(peak * 0.12)));
const inkTop = textRows.length ? textRows[0].y : null;
const inkBottom = textRows.length ? textRows[textRows.length - 1].y : null;

/* lines: a vertical gap of more than 14 px with no glyph rows starts a new line */
const bands = [];
for (const r of textRows) {
  const last = bands[bands.length - 1];
  if (last && r.y - last.y1 <= 14) { last.y1 = r.y; } else bands.push({ y0: r.y, y1: r.y });
}

/* the shadow: how far the dark copy sits below the glyph's own bottom edge. The
 * record puts it at 4-6 px. Measured per column from the bottom-most glyph pixel
 * down to the first dark pixel, then the median over columns. */
let shadow = null;
if (inkBottom != null) {
  const gaps = [];
  for (let x = 0; x < w; x++) {
    let yb = null;
    for (let y = inkTop; y <= inkBottom; y++) {
      const p = px(x, y);
      if ((isWhite(p) || isGold(p)) && hasDarkNear(x, y)) yb = y;
    }
    if (yb == null) continue;
    /* the shadow is a copy of the glyph pushed down: it starts at the glyph's
     * own edge and ends `offset` pixels lower, so the measurement is the BOTTOM
     * of the first dark run below the glyph, not its top. */
    let d = 1;
    while (d <= 14 && yb + d < h && luma(px(x, yb + d)) >= 70) d++;
    if (d > 14 || yb + d >= h) continue;
    let end = d;
    while (end + 1 <= 14 && yb + end + 1 < h && luma(px(x, yb + end + 1)) < 70) end++;
    /* if the dark run reaches the window's end, the plate behind the shadow is
     * dark too and the offset cannot be separated from it: that column says
     * nothing, it is not a 14 px shadow. */
    if (end < 14 && yb + end + 1 < h && luma(px(x, yb + end + 1)) >= 70) gaps.push(end);
  }
  gaps.sort((a, b) => a - b);
  shadow = gaps.length >= Math.max(8, Math.round(w * 0.02)) ? gaps[Math.floor(gaps.length / 2)] : null;
}

const out = {
  file,
  width: w, height: h,
  rule: rule ? { top: rule.y0, bottom: rule.y1, thickness: rule.rows, from_bottom: h - 1 - rule.y1 } : null,
  ink_top: inkTop, ink_bottom: inkBottom,
  ink_height: inkTop != null ? inkBottom - inkTop + 1 : null,
  lines: bands.length,
  shadow_px: shadow,
  line_bands: bands,
  gold_pixels: rows.reduce((n, r) => n + r.goldN, 0),
  white_pixels: rows.reduce((n, r) => n + r.whiteN, 0),
};
if (asJson) console.log(JSON.stringify(out, null, 1));
else console.log(`${file}: rule ${rule ? `${rule.rows}px @ ${h - 1 - rule.y1} from bottom` : 'none'} · ink ${out.ink_height}px · lines ${out.lines} · shadow ${out.shadow_px}px`);
