/* Speech that carries no title — as a table for the owner to review.
 *
 * Built from the script's own words (each carries the time it is spoken), not
 * from the recognition, so the sentence in the table is the exact script text.
 * The proposed title is a contiguous 2-3 word phrase taken from that same
 * sentence — nothing is written by us, and every row says whether it holds a
 * number or a name.
 *
 * Usage: node bin/title_gap_segments.mjs /tmp/v6f > /tmp/gaps.json
 */
import fs from "node:fs";

const DIR = process.argv[2] || "/tmp/v6f";
const MIN = Number(process.argv[3] || 2.5);
const ep = JSON.parse(fs.readFileSync(`${DIR}/episode.json`, "utf8"));
const TOK = JSON.parse(fs.readFileSync(`${DIR}/words_aligned_filled.json`, "utf8")).tokens;
const nrm = (x) => String(x ?? "")
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
const tokText = TOK.map((t) => nrm(t.text));
const isNum = (s) => /[0-9\u0660-\u0669]/.test(s);

/* the recognition covers every spoken word, so it finds the runs; the script
 * tokens give each run its exact text. A word the alignment never placed leaves
 * a gap in the sentence, and the row says so with «…». */
const ASR = JSON.parse(fs.readFileSync(`${DIR}/words_asr_local.json`, "utf8")).words;
const placedTok = TOK.filter((t) => t.start != null && t.end != null);
const scriptTextBetween = (a, z) => {
  const hit = placedTok.filter((t) => t.start >= a - 0.45 && t.end <= z + 0.45);
  const words = hit.map((t) => t.text);
  const span = hit.length ? (hit[hit.length - 1].end - hit[0].start) : 0;
  const spoken = z - a;
  const missing = spoken - span > 1.0 ? " …" : "";
  return { text: words.join(" ") + missing, words, hasNum: hit.some((t) => isNum(t.text)) };
};

let cursor = 0;
const rows = [];
for (const b of ep.blocks) {
  const words = nrm(b.script).split(" ").filter(Boolean);
  let start = -1;
  for (let i = cursor; i + 4 < tokText.length; i++) {
    if (tokText.slice(i, i + 4).join(" ") === words.slice(0, 4).join(" ")) { start = i; break; }
  }
  if (start < 0) continue;
  cursor = start;
  const titles = (b.titles || []).map((t) => ({ in: t.in, out: t.out }));
  const covered = (a, z) => titles.some((t) => a < t.out && z > t.in);
  const run = [];
  const flush = () => {
    if (!run.length) return;
    const a = run[0].start, z = run[run.length - 1].end;
    if (z - a >= MIN) {
      const st = scriptTextBetween(b.audioStart + a, b.audioStart + z);
      const text = st.text || run.map((r) => r.text).join(" ");
      /* the proposed title: a contiguous 2-3 word phrase from this sentence,
       * preferring one that holds a number or a capitalised-looking name */
      const ws = (st.words.length ? st.words : run.map((r) => r.text));
      let best = null;
      for (const n of [3, 2]) {
        for (let i = 0; i + n <= ws.length; i++) {
          const phrase = ws.slice(i, i + n);
          const score = (phrase.some(isNum) ? 3 : 0) + (phrase.some((w) => /^[A-Z]/.test(w)) ? 2 : 0) + (phrase[0].length > 3 ? 1 : 0);
          if (!best || score > best.score) best = { phrase: phrase.join(" "), score, n };
        }
        if (best && best.score >= 3) break;
      }
      rows.push({
        block: b.id,
        from: +(b.audioStart + a).toFixed(2),
        to: +(b.audioStart + z).toFixed(2),
        seconds: +(z - a).toFixed(2),
        sentence: text,
        proposed: best ? best.phrase : text.split(" ").slice(0, 2).join(" "),
        has_number_or_name: st.hasNum ? "yes" : "",
      });
    }
    run.length = 0;
  };
  /* runs come from the recognition, in absolute time */
  const asr = ASR.filter((w) => w.start >= b.audioStart - 0.01 && w.end <= b.audioStart + b.seconds + 0.01);
  for (const w of asr) {
    const a = w.start - b.audioStart, z = w.end - b.audioStart;
    if (covered(a, z)) { flush(); continue; }
    run.push({ start: a, end: z, text: w.w });
  }
  flush();
}
rows.sort((x, y) => x.from - y.from);
console.log(JSON.stringify({ count: rows.length, min_seconds: MIN, rows }, null, 1));
