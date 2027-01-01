/* Speech that carries no title — candidate titles under the owner's v2 rules.
 *
 * Owner, 2027-01-01 (after rejecting the first table):
 *  1. 1-3 words, complete meaning — not the opening words of the sentence.
 *  2. may not end with: من على في و بس اللي مش أو ما كل مع إن عن إلى ده دي
 *     كان كانت زي عشان فيه تاني بعدين لحد.
 *  3. no «…» — a phrase whose words are not in the script leaves the cell empty
 *     and says why.
 *  4. Western digits only: 145, not ١٤٥.
 *  5. the title must appear literally inside the block's script (digits
 *     converted) — checked in code, and a phrase that fails is rejected.
 *  6. full names are allowed when complete.
 *  7. when a segment has no useful title, say so instead of forcing one.
 *
 * Every candidate comes from the sentence itself; nothing is written by us.
 * Usage: node bin/title_gap_segments.mjs /tmp/v6f [min_seconds]
 */
import fs from "node:fs";

const DIR = process.argv[2] || "/tmp/v6f";
const MIN = Number(process.argv[3] || 1.5);

const ep = JSON.parse(fs.readFileSync(`${DIR}/episode.json`, "utf8"));
const TOK = JSON.parse(fs.readFileSync(`${DIR}/words_aligned_filled.json`, "utf8")).tokens;
const ASR = JSON.parse(fs.readFileSync(`${DIR}/words_asr_local.json`, "utf8")).words;

const FORBIDDEN_END = new Set(["من","على","في","و","بس","اللي","مش","أو","او","ما","كل","مع","إن","ان","عن","إلى","الى","ده","دي","كان","كانت","زي","عشان","فيه","تاني","بعدين","لحد","ثم","لو","قد","لا","لم","لن","هو","هي","أن"]);
const FORBIDDEN_START = new Set(["من","في","على","إلى","الى","مع","عن","عند","بعد","قبل","زي","يعني","بس","لو","و","أو","او","ما","كل","ده","دي","اللي","إن","ان","كان","كانت","لما","حتى","ثم","ولا"]);
const AR_DIGITS = /[\u0660-\u0669]/;
const toWest = (s) => String(s).replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
const nrm = (x) => toWest(String(x ?? ""))
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
const isNum = (s) => /[0-9]/.test(toWest(s));

/* the segment list: recognition runs with no title on screen */
const segs = [];
for (const b of ep.blocks) {
  const titles = (b.titles || []).map((t) => ({ in: t.in, out: t.out }));
  const covered = (a, z) => titles.some((t) => a < t.out && z > t.in);
  const asr = ASR.filter((w) => w.start >= b.audioStart - 0.01 && w.end <= b.audioStart + b.seconds + 0.01);
  let run = null;
  const flush = () => {
    if (run && run.end - run.start >= MIN) segs.push({ block: b.id, start: run.start, end: run.end });
    run = null;
  };
  for (const w of asr) {
    const a = w.start - b.audioStart, z = w.end - b.audioStart;
    if (covered(a, z)) { flush(); continue; }
    if (!run) run = { start: a, end: z }; else run.end = z;
  }
  flush();
}

const rows = [];
for (const s of segs) {
  const b = ep.blocks.find((x) => x.id === s.block);
  const lo = b.audioStart + s.start - 0.45, hi = b.audioStart + s.end + 0.45;
  const scriptWords = TOK.filter((t) => t.start != null && t.start >= lo && t.end <= hi).map((t) => toWest(t.text));
  const sentence = scriptWords.join(" ");
  const scriptNorm = nrm(b.script);

  let best = null, rejected = {};
  const consider = (ws, i) => {
    const phrase = ws.join(" ");
    const last = ws[ws.length - 1];
    if (ws.length < 1 || ws.length > 3) return "words_out_of_range";
    if (FORBIDDEN_END.has(last)) return "ends_with_connective";
    if (i === 0) return "opens_the_sentence";
    if (FORBIDDEN_START.has(ws[0])) return "opens_with_connective";
    if (!scriptNorm.includes(nrm(phrase))) return "not_literal_in_script";
    if (ws.every((w) => w.length <= 2)) return "no_content_word";
    /* a single word is a title only when it is a number; «سابها» is not one */
    if (ws.length === 1 && !isNum(last)) return "single_word_not_a_title";
    /* a phrase should end on a thing, not on a verb: Arabic verbs here open
     * with ي/ت/ن/ا and do not carry the noun endings, so such an ending is
     * scored down rather than banned — the rules the owner set are the ban. */
    const verbish = /^[يتنا]/.test(last) && !/(ة|ات|ين|ون|ان|ه)$/.test(last);
    const score = (ws.some(isNum) ? 4 : 0) + (ws.length >= 2 ? 2 : 0) + (ws.some((w) => w.length >= 4) ? 1 : 0) - (verbish ? 3 : 0);
    if (!best || score > best.score) best = { phrase, score, words: ws.length, at: i };
    return null;
  };
  for (let n = 3; n >= 1; n--) {
    for (let i = 0; i + n <= scriptWords.length; i++) {
      const why = consider(scriptWords.slice(i, i + n), i);
      if (why) rejected[why] = (rejected[why] || 0) + 1;
    }
  }
  rows.push({
    block: s.block,
    from: +(b.audioStart + s.start).toFixed(2),
    to: +(b.audioStart + s.end).toFixed(2),
    seconds: +(s.end - s.start).toFixed(2),
    sentence,
    title: best ? best.phrase : "",
    words: best ? best.words : 0,
    has_number_or_name: best && best.phrase.split(" ").some(isNum) ? "yes" : "",
    verdict: best ? "PASS" : "EMPTY",
    why: best ? "" : (Object.entries(rejected).sort((a, b) => b[1] - a[1])[0]?.[0] || "no_script_words"),
    words_in_script: scriptWords.length,
  });
}
rows.sort((x, y) => x.from - y.from);
const pass = rows.filter((r) => r.verdict === "PASS").length;
console.log(JSON.stringify({ segments: rows.length, pass, empty: rows.length - pass, rows }, null, 1));
