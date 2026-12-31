/* dwell_rule — how long an element has to stay on screen.
 *
 * The owner's complaint (2026-12-31): everything on screen is timed weakly and
 * disappears before its seconds are up. Two measurements, both from the plan's
 * own data and both enforceable:
 *
 *   1 READING   an element stays long enough to read its own text at a normal
 *               Arabic pace. 0.09 s per glyph (about 11 glyphs a second) plus a
 *               0.5 s settling beat, bounded to 1.2 s at the floor and 6 s at
 *               the ceiling. Below that, the element is a flash, not a graphic.
 *   2 SENTENCE  an element never leaves before the spoken sentence it belongs to
 *               has finished. The sentence is the element's own source line,
 *               matched as a consecutive run of words in the alignment the build
 *               uses — never a guessed offset.
 *
 * A sentence that cannot be located in the alignment is UNVERIFIED for that
 * element: it is reported, never counted as a pass.
 */
export const GLYPH_SECONDS = 0.09;
export const SETTLE_SECONDS = 0.5;
/* Owner decision 2026-12-31 (320654791): no fixed minimum or maximum for any
 * element. An element stays as long as it needs to be understood and read, and it
 * stays until the end of the sentence it explains. The reading time below is a
 * rate, not a bound: it says how long this text takes to read, and the element
 * must cover it — nothing clamps it to a house number. */
export const GLYPH_SECONDS_PER_CHAR = 0.09;

const norm = (s) => String(s || "")
  .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
  .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
  .replace(/\u0649/g, "\u064A")
  .replace(/\u0629/g, "\u0647")
  .replace(/[^\p{L}\p{N}\s]/gu, " ")
  .replace(/\s+/g, " ").trim();

/* Bookkeeping keys are not on screen. An element's data carries the plate's
 * file name, its licence sentence, its hash and the crop description; counting
 * those as "its own text" asked a picture to stay 41 s on screen to be read.
 * Only the text the element draws counts. */
const NOT_DRAWN = /^(file|files|path|paths|src|source|license|licence|sha256|sha|hash|crop|cropped|note|notes|reason|credit|credits|url|link|attribution|desc|description|role|id|kind|type|mime|bytes|size|at|from|to|panel|style|font|color|colour)$|_note$/i;

export function stringsOf(el) {
  const out = [];
  const walk = (x, key) => {
    if (key && NOT_DRAWN.test(key)) return;
    if (typeof x === "string") out.push(x);
    else if (Array.isArray(x)) x.forEach((y) => walk(y, key));
    else if (x && typeof x === "object") for (const k of Object.keys(x)) walk(x[k], k);
  };
  walk((el && el.data) || {});
  return out;
}

export function readingSeconds(text) {
  const n = String(text || "").replace(/\s+/g, "").length;
  return n * GLYPH_SECONDS + SETTLE_SECONDS;
}

export function sentenceEnd(el, tokens) {
  const want = norm((el && el.source && el.source.text) || "").split(" ").filter(Boolean);
  if (!want.length || !tokens || !tokens.length) return null;
  const words = tokens.map((t) => norm(t.text));
  for (let i = 0; i + want.length <= words.length; i++) {
    let hit = true;
    for (let k = 0; k < want.length; k++) if (words[i + k] !== want[k]) { hit = false; break; }
    if (hit) {
      const last = tokens[i + want.length - 1];
      return typeof last.end === "number" ? last.end : last.start;
    }
  }
  return null;
}

export function dwellVerdict(el, audioStart, tokens) {
  const dur = Number(el.out) - Number(el.in);
  const need = readingSeconds(stringsOf(el).join(" "));
  const problems = [];
  if (!(dur > 0)) problems.push({ kind: "NO_DWELL", detail: `${el.id}: out ${el.out} is not after in ${el.in}` });
  else if (dur + 1e-6 < need) problems.push({ kind: "TOO_SHORT", detail: `${el.id}: ${dur.toFixed(2)} s on screen, ${need.toFixed(2)} s needed to read its own text` });
  const sEnd = sentenceEnd(el, tokens);
  if (sEnd == null) return { problems, sentence: "unmapped", need, dur };
  const outAbs = Number(audioStart || 0) + Number(el.out);
  if (outAbs < sEnd - 0.05) problems.push({ kind: "CUT_BEFORE_SENTENCE", detail: `${el.id}: leaves at ${outAbs.toFixed(2)} s, its spoken sentence ends at ${sEnd.toFixed(2)} s` });
  return { problems, sentence: sEnd, need, dur };
}
