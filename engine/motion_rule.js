/* motion_rule — the arithmetic behind GRAPHIC_MOTION_NO_STUTTER, kept pure so
 * the rule can be tested without decoding a film.
 *
 *   identical  a frame whose bytes are the frame before it. That is a repeated
 *              frame, and inside a graphic's window it is a stutter.
 *   still      a frame that changed less than STILL grey levels. Reported, not
 *              failed: a slow camera legitimately moves little per frame.
 *   travel     the difference between the window's first and last frame. A map
 *              whose camera does not travel is a still image with a caption.
 *   jump       a frame that moved much more than the frames around it, after
 *              the entrance. Compared with a local median, because the window
 *              mean is dominated by the graphic appearing.
 */
export const STILL = 0.02;
export const MAP_TRAVEL = 2.0;
export const JUMP_RATIO = 6;
export const JUMP_FLOOR = 8;

/* mean absolute difference on a sample every 7th byte: 8-bit grey frames */
export function madDiff(a, b, step = 7) {
  let s = 0, n = 0;
  for (let i = 0; i < a.length; i += step) { let v = a[i] - b[i]; if (v < 0) v = -v; s += v; n++; }
  return n ? s / n : 0;
}

export function sameFrame(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * @param frames  decoded frames of the element's window (length n+1)
 * @param type    element type; the jump rule applies to maps only
 * @param fps     frames per second of the film
 */
export function windowStats(frames, type, fps = 30) {
  const win = [], ident = [];
  for (let i = 1; i < frames.length; i++) { ident.push(sameFrame(frames[i - 1], frames[i])); win.push(madDiff(frames[i - 1], frames[i])); }
  let dup = 0, run = 0, longest = 0, still = 0;
  for (let i = 0; i < win.length; i++) {
    if (ident[i]) { dup++; run++; longest = Math.max(longest, run); } else run = 0;
    if (win[i] < STILL) still++;
  }
  const travel = frames.length > 1 ? madDiff(frames[0], frames[frames.length - 1]) : 0;
  let jumps = 0, jumpAt = -1, jumpRatio = 0;
  for (let i = (type === "map" ? Math.round(0.4 * fps) : win.length); i < win.length - 1; i++) {
    const nb = [];
    for (let k = i - 3; k <= i + 3; k++) if (k !== i && k >= 0 && k < win.length) nb.push(win[k]);
    nb.sort((a, c) => a - c);
    const med = nb[Math.floor(nb.length / 2)] || 0;
    const ratio = med > 0.001 ? win[i] / med : 0;
    if (win[i] > JUMP_FLOOR && ratio > JUMP_RATIO) { jumps++; if (ratio > jumpRatio) { jumpRatio = ratio; jumpAt = i; } }
  }
  const mean = win.length ? win.reduce((a, x) => a + x, 0) / win.length : 0;
  const sd = win.length ? Math.sqrt(win.reduce((a, x) => a + (x - mean) ** 2, 0) / win.length) : 0;
  const max = win.length ? Math.max(...win) : 0;
  const frozen = type === "map" && travel < MAP_TRAVEL;
  return {
    frames: frames.length, identical: dup, longest_run: longest, still,
    travel: +travel.toFixed(2), mean: +mean.toFixed(2), sd: +sd.toFixed(2), max: +max.toFixed(2),
    jumps, jump_at: jumpAt, jump_ratio: +jumpRatio.toFixed(1),
    fail: dup > 0 || frozen || jumps > 0,
    why: dup > 0 ? "repeated frame" : frozen ? "map camera does not travel" : jumps > 0 ? "sudden jump" : "",
  };
}
