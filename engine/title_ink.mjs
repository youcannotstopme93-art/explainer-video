/* The visible glyph height, measured from the frame.
 *
 * Rule 43 asks how tall the VISIBLE GLYPH is. The measure takes the tallest
 * CLUSTER of gold ink rows: the rows of one text line sit within a few px of each
 * other, while the gold rule is its own thin line above the text and the plate's
 * bright tan is far less dense per row. This function is that measure, lifted out
 * of bin/titlecheck.mjs so it can be pointed at a frame whose glyph height is
 * known — an instrument that has never been given a known input cannot be trusted
 * on an unknown one.
 *
 * gray: one byte per pixel, row-major, w*h.
 */
export const GOLD_LO = 150;
export const MIN_INK_PER_ROW = 5;
export const ROW_GAP = 14;      // a gap wider than this starts a new run

export function inkHeightFromGray(gray, w, h, { goldLo = GOLD_LO, minInk = MIN_INK_PER_ROW, rowGap = ROW_GAP } = {}) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let ink = 0;
    for (let x = 0; x < w; x++) if (gray[y * w + x] >= goldLo) ink++;
    if (ink >= minInk) rows.push(y);
  }
  let top = -1, bottom = -1, runTop = -1;
  for (let i = 0; i < rows.length; i++) {
    if (i === 0 || rows[i] - rows[i - 1] > rowGap) runTop = rows[i];
    if (rows[i] - runTop + 1 > bottom - top + 1) { top = runTop; bottom = rows[i]; }
  }
  return top >= 0 ? { height: bottom - top + 1, top, bottom, rows: rows.length } : { height: null, top: null, bottom: null, rows: 0 };
}

/* a frame with gold bars at known heights, for the test and for anyone checking the
 * instrument: bars is [{top, height, x, width}] */
export function grayWithBars(w, h, bars, { bg = 20, gold = 210 } = {}) {
  const g = Buffer.alloc(w * h, bg);
  for (const b of bars) for (let y = b.top; y < b.top + b.height; y++) for (let x = b.x; x < b.x + b.width; x++) if (y >= 0 && y < h && x >= 0 && x < w) g[y * w + x] = gold;
  return g;
}

/* The measure that cancels the plate: a row counts as glyph ink only where the film
 * is brighter than the same frame without the title by at least `delta`. An absolute
 * threshold cannot tell a glyph from a bright plate — a 65-row bright band 40 px
 * above a 100 px glyph read 140 on this instrument, and a bright band 8 px above it
 * read 108 (measured, 2 Jan 2027). The plate cancels; the drawn ink does not. */
export const TITLE_DELTA = 45;

export function inkHeightFromDelta(nowGray, gapGray, w, h, { delta = TITLE_DELTA, minInk = MIN_INK_PER_ROW, rowGap = ROW_GAP } = {}) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let ink = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (nowGray[i] - gapGray[i] >= delta) ink++;
    }
    if (ink >= minInk) rows.push(y);
  }
  let top = -1, bottom = -1, runTop = -1;
  for (let i = 0; i < rows.length; i++) {
    if (i === 0 || rows[i] - rows[i - 1] > rowGap) runTop = rows[i];
    if (rows[i] - runTop + 1 > bottom - top + 1) { top = runTop; bottom = rows[i]; }
  }
  return top >= 0 ? { height: bottom - top + 1, top, bottom, rows: rows.length } : { height: null, top: null, bottom: null, rows: 0 };
}

/* The title's own box, measured on the EXPECTED layer: that layer holds the title and
 * nothing else, so its ink box is the title's box. Measuring the whole band counted a
 * counter that shared the screen as title ink (222 px, D-GLYPH-03). */
export function titleBoxFromGray(gray, w, h, inkLevel = 140) {
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (gray[y * w + x] > inkLevel) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null;
}

/* A frame with no title on it. A moment 0.3 s before a title can land inside the next
 * title, and then the "plate" already carries ink and the delta collapses (a 120 px
 * title read 17 px on the second project). */
export function gapMoment(titles, t, blockSeconds) {
  const busy = (x) => (titles || []).some((o) => x >= o.in - 0.05 && x <= o.out + 0.05);
  const candidates = [t.in - 0.3, t.out + 0.3, t.in - 0.6, t.out + 0.6, 0.1, blockSeconds - 0.2];
  const found = candidates.map((x) => +x.toFixed(2)).find((x) => x > 0 && x < blockSeconds && !busy(x));
  return found ?? (t.in > 0.35 ? t.in - 0.3 : Math.min(blockSeconds - 0.1, t.out + 0.3));
}

/* the delta ink inside a box, cropped out of a band */
export function cropGray(gray, bandW, bandH, box) {
  if (!box) return { g: gray, w: bandW, h: bandH };
  const x0 = Math.max(0, box.x), y0 = Math.max(0, box.y);
  const w = Math.min(box.w, bandW - x0), h = Math.min(box.h, bandH - y0);
  if (w <= 0 || h <= 0) return { g: gray, w: bandW, h: bandH };
  const o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * w + x] = gray[(y + y0) * bandW + (x + x0)];
  return { g: o, w, h };
}
