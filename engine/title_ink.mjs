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
