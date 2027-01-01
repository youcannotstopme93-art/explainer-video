/* loud_parse — read loudness numbers out of ffmpeg's own text.
 *
 * ffmpeg prints a running line per frame before it prints the result: the first
 * "I:" in an ebur128 run is -70.0 LUFS (nothing measured yet), and the last one
 * is the integrated loudness of the file. Reading the first match reported a
 * silent master for a mix that measures -16, and every number that came out of
 * that reader was wrong. These functions always take the last measurement, and
 * they are the only place that decision is made.
 */

const lastMatch = (text, re) => {
  const all = [...String(text).matchAll(re)];
  return all.length ? all[all.length - 1] : null;
};

/** integrated loudness in LUFS, from ebur128 output (last "I:" line) */
export function eburIntegrated(text) {
  const m = lastMatch(text, /I:\s*(-?[\d.]+)\s*LUFS/g);
  return m ? Number(m[1]) : null;
}

/** true peak in dBFS: the summary's "Peak:", else the last frame's TPK pair */
export function eburTruePeak(text) {
  const p = lastMatch(text, /Peak:\s*(-?[\d.]+)\s*dBFS/g);
  if (p) return Number(p[1]);
  const t = lastMatch(text, /TPK:\s*(-?[\d.]+)\s+(-?[\d.]+)\s*dBFS/g);
  return t ? Math.max(Number(t[1]), Number(t[2])) : null;
}

/** the loudnorm JSON block ffmpeg prints, or null */
export function loudnormJson(text) {
  const s = String(text);
  const a = s.lastIndexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b < a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}
