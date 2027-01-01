#!/usr/bin/env node
/* Rewrite the titles that carry no purpose, by the pattern the owner approved.
 *
 *   node bin/title_rewrite_purposeless.mjs <episodeDir> [--write] [--json]
 *
 * The pattern, exactly as approved on 2027-01-01:
 *   · the text is a phrase of the words the narration actually speaks at that
 *     moment — taken verbatim from the measured alignment, never invented;
 *   · the gold word is the important spoken word of that phrase;
 *   · `in` is the measured start of the phrase's first word;
 *   · the title declares its purpose, one of the four;
 *   · a title that cannot carry a purpose, or that only repeats the title
 *     before it, is removed;
 *   · a title longer than the reading window is shortened to it.
 * Without --write it only reports what it would do.
 */
import fs from "node:fs";
import path from "node:path";
import { purposeOf } from "../engine/title_purpose.js";

const dir = path.resolve(process.argv[2] || ".");
const WRITE = process.argv.includes("--write");
const JSON_OUT = process.argv.includes("--json");
const epFile = path.join(dir, "episode.json");
const ep = JSON.parse(fs.readFileSync(epFile, "utf8"));

const alignFile = ["words_aligned_forced_20261230.json", "words_aligned_filled.json", "words_aligned.json"]
  .map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
if (!alignFile) { console.error("no words alignment in " + dir); process.exit(2); }
const toks = (JSON.parse(fs.readFileSync(alignFile, "utf8")).tokens || []).map((w) => ({ t: w.start, x: String(w.text || "").trim() })).filter((w) => w.x);

const STOP = new Set(["من", "على", "في", "اللي", "ال", "و", "بس", "ما", "زي", "ان", "إن", "كان", "دي", "ده", "هو", "هي", "مع", "عن", "لحد", "قبل", "بعد", "كل", "او", "أو", "ثم", "قد", "لا", "لم", "له", "لها", "لهم", "به", "بها"]);
const CONFIRM = ["لسه", "موجودة", "موجود", "فاضي", "آخر", "اخر", "واحدة", "كله", "تمام", "بالظبط", "أكيد", "اكيد"];
const norm = (s) => String(s || "").replace(/[\u064B-\u0652\u0670\u0640]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const READ_SECONDS = 3.0, MIN_SECONDS = 1.2;
let ENTITIES = new Set();
try {
  const keep = JSON.parse(fs.readFileSync(path.join(dir, "..", "..", "config", "title_keep.json"), "utf8"));
  ENTITIES = new Set((keep.entities || []).map(norm));
} catch { /* the fixture projects have no keep file */ }
const report = { titles_in: 0, rewritten: 0, removed: [], declared: {}, long_after: 0, unproven: [] };

for (const b of ep.blocks || []) {
  const off = b.audioStart || 0;
  const titles = b.titles || [];
  if (!titles.length) continue;
  const keep = [];
  let prevText = "";
  for (const t of titles) {
    report.titles_in++;
    const p = purposeOf(t, null);
    if (p.purpose) {
      /* already justified: its words are untouched, but a title without an
       * anchor has never been proven to stand on a spoken word — give it the
       * measured word at its own start, from the same alignment */
      let fixed = t;
      if (!t.anchor || !t.anchor.word) {
        const at = off + (t.in ?? 0);
        const w = toks.filter((x) => typeof x.t === "number" && x.t >= at - 0.9).sort((a, z) => a.t - z.t)[0];
        if (w) fixed = { ...t, anchor: { word: w.x, at: +(w.t - off).toFixed(2) } };
      }
      keep.push(fixed); prevText = norm(fixed.text); continue;
    }

    const s = off + (t.in ?? 0), e = off + (t.out ?? 0);
    /* the phrase is the words the narration speaks inside this title's own
     * measured window — taken in order from the alignment, never invented. */
    let win = toks.filter((w) => typeof w.t === "number" && w.t >= s - 0.9 && w.t <= e + 0.6);
    if (!win.length) win = toks.filter((w) => typeof w.t === "number" && w.t >= s - 1.8 && w.t <= s + 2.6);
    /* a title does not start on a particle and does not end on one: trim both
     * ends so the phrase reads as words, not as a slice of a sentence. */
    while (win.length > 1 && STOP.has(norm(win[0].x))) win = win.slice(1);
    let phrase = win.slice(0, 3);
    if (phrase.length && STOP.has(norm(phrase[phrase.length - 1].x)) && win[phrase.length]) phrase = win.slice(0, 4);
    const text = phrase.map((w) => w.x).join(" ");
    const words = new Set(norm(text).split(" ").filter(Boolean));
    const prevWords = new Set(prevText.split(" ").filter(Boolean));
    const subset = words.size && [...words].every((w) => prevWords.has(w));
    if (!text || norm(text) === prevText || subset) {
      report.removed.push({ block: b.id, text: t.text, why: "its words are already on the previous title in the same moment — no purpose of its own" });
      continue;
    }
    /* the gold word is the one worth reading: a number, a proper name, or the
     * longest word of the phrase — never a particle, never a verb ending. */
    const content = phrase.filter((w) => !STOP.has(norm(w.x)));
    const scored = content.map((w) => {
      const x = norm(w.x);
      let score = x.length;
      if (/\d/.test(x)) score += 10;          /* a year or a number */
      if (ENTITIES.has(x)) score += 8;        /* a proper name */
      if (/^ال/.test(x)) score += 4;          /* a noun with the article */
      if (/(ات|ين|ون|ه|ة)$/.test(x)) score += 1;
      if (/^(و|ب|ل|ف|ك)/.test(x)) score -= 3; /* joined particle */
      if (/^(ارسموا|سابت|كانت|كان|قال|راح|نزل|لقى|بقى|عمل)/.test(x)) score -= 6; /* a verb */
      return { w, score };
    }).sort((a, z) => z.score - a.score);
    const gold = scored.length ? scored[0].w.x : phrase[phrase.length - 1].x;

    let purpose = "clarify";
    if (/\d{3,4}/.test(norm(text))) purpose = "name_or_date";
    else if (phrase.some((w) => CONFIRM.includes(norm(w.x)))) purpose = "confirm";
    else if (keep.length === 0) purpose = "transition";

    const inRel = +(phrase[0].t - off).toFixed(2);
    const dur = Math.min(READ_SECONDS, Math.max(MIN_SECONDS, (t.out ?? inRel + 2) - (t.in ?? inRel)));
    /* two titles never share the screen: the window stops before the next one */
    const nextIn = (titles[titles.indexOf(t) + 1] || {}).in;
    let outRel = +(inRel + dur).toFixed(2);
    if (typeof nextIn === "number" && nextIn - 0.15 < outRel) outRel = +Math.max(inRel + 0.6, nextIn - 0.15).toFixed(2);

    keep.push({ ...t, text, gold, in: inRel, out: outRel, purpose, rewritten_from: t.text,
      /* the title stands on a word the narration speaks, at its measured time —
       * the anchor the sync rule asks for, taken from the same alignment */
      anchor: { word: phrase[0].x, at: inRel } });
    report.rewritten++;
    report.declared[purpose] = (report.declared[purpose] || 0) + 1;
    if (dur > 5) report.long_after++;
    prevText = norm(text);
  }
  b.titles = keep;
}

/* the count the owner asked for, measured on the result */
let total = 0, inferred = 0, long = 0, declared = 0;
for (const b of ep.blocks || []) for (const t of b.titles || []) {
  total++;
  const p = purposeOf(t, null);
  if (!p.purpose) report.unproven.push({ block: b.id, text: t.text, why: "still no purpose" });
  else if (p.how.startsWith("inferred")) inferred++; else declared++;
  if ((t.out - t.in) > 5) long++;
}
report.final = { titles: total, declared, inferred, longer_than_5s: long };

if (WRITE) fs.writeFileSync(epFile, JSON.stringify(ep, null, 1) + "\n");
if (JSON_OUT) console.log(JSON.stringify(report, null, 1));
else {
  console.log(`rewritten ${report.rewritten} · removed ${report.removed.length} · unproven ${report.unproven.length}`);
  console.log(`final: ${total} titles · ${declared} declared · ${inferred} inferred · ${long} longer than 5 s`);
  console.log(WRITE ? "written to episode.json" : "dry run — nothing written");
}
