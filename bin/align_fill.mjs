/* Fill the words the alignment never placed, from the audio recognition.
 *
 * 494 of the script's 2105 words carry no time (`no_match_in_window`), and
 * every title whose phrase holds one of them cannot be measured or ordered.
 * The recognition heard the whole film, so each unplaced word is looked for in
 * its own window — between the placed words on either side of it — and takes
 * the time of the recognition word it matches. Nothing is guessed: a word that
 * has no candidate in its window stays unplaced, and every fill is marked
 * `status: "asr_fill"` with the distance it matched at.
 *
 * Writes a NEW file; the original alignment is never touched.
 * Usage: node bin/align_fill.mjs /tmp/v6f
 */
import fs from "node:fs";

const DIR = process.argv[2] || "/tmp/v6f";
const src = `${DIR}/words_aligned_forced_20261230.json`;
const TOK = JSON.parse(fs.readFileSync(src, "utf8"));
const ASR = JSON.parse(fs.readFileSync(`${DIR}/words_asr_local.json`, "utf8")).words;

const nrm = (x) => String(x ?? "")
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();

function dist(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

const tokens = TOK.tokens.map((t) => ({ ...t }));
const used = new Set();
for (const t of tokens) if (t.start != null) used.add(+t.start.toFixed(3));

let filled = 0, missed = 0;
for (let i = 0; i < tokens.length; i++) {
  const t = tokens[i];
  if (t.start != null) continue;
  let lo = 0, hi = Infinity;
  for (let k = i - 1; k >= 0; k--) if (tokens[k].start != null) { lo = tokens[k].end ?? tokens[k].start; break; }
  for (let k = i + 1; k < tokens.length; k++) if (tokens[k].start != null) { hi = tokens[k].start; break; }
  if (!(hi > lo)) { missed++; continue; }
  const forms = [t.text, ...(t.spoken || [])].map(nrm).filter(Boolean);
  let best = null;
  for (const w of ASR) {
    if (w.start < lo - 0.4 || w.start > hi + 0.4) continue;
    if (used.has(+w.start.toFixed(3))) continue;
    const c = nrm(w.w);
    for (const f of forms) {
      const d = dist(f, c);
      const limit = f.length >= 5 ? 2 : 1;
      if (d <= limit && (!best || d < best.d)) best = { d, start: w.start, end: w.end, heard: w.w };
    }
  }
  if (best) {
    t.start = +best.start.toFixed(2); t.end = +best.end.toFixed(2);
    t.status = "asr_fill"; t.fill_distance = best.d; t.heard = best.heard;
    used.add(+best.start.toFixed(3));
    filled++;
  } else missed++;
}

const out = { ...TOK, kind: "aligned+asr_fill", provenance: { from: src.split("/").pop(), filled, missed, rule: "unplaced word matched inside its own window at distance <=1 (<=2 for 5+ letters); no guess outside the window" }, tokens };
fs.writeFileSync(`${DIR}/words_aligned_filled.json`, JSON.stringify(out, null, 1));
const placed = tokens.filter((t) => t.start != null).length;
console.log(JSON.stringify({ tokens: tokens.length, placed, filled, still_unplaced: tokens.length - placed, missed }, null, 1));
