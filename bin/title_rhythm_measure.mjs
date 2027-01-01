/* Title rhythm, measured on the episode as built.
 *
 * Owner, 2027-01-01 (voice): «مش عايز عناوين قليلة. العنوان يقعد المدة المناسبة
 * بتاعته — الراوي بينطق الجملة… الصوت متزامن مع الراوي، والعناوين كفاية، وما
 * يقعدش وقت طويل بين العنوانين. عايز تناسق.»
 *
 * So the numbers are: how much of the film carries a title, how long a title
 * stays, how long the gaps are, how many titles are shorter than the sentence
 * they stand for, and how many sentences have no title at all.
 *
 * Sentences are not punctuation here (the script has none); they are the runs
 * of speech between the narrator's pauses, taken from the audio recognition.
 */
import fs from "node:fs";

const DIR = process.argv[2] || "/tmp/v6f";
const PAUSE = Number(process.argv[3] || 0.35);   // seconds of silence that ends a sentence

const ep = JSON.parse(fs.readFileSync(`${DIR}/episode.json`, "utf8"));
const asr = JSON.parse(fs.readFileSync(`${DIR}/words_asr_local.json`, "utf8")).words;

/* --- titles on the film timeline ---------------------------------------- */
const titles = [];
for (const b of ep.blocks) {
  for (const t of b.titles || []) {
    titles.push({ block: b.id, text: t.text, gold: t.gold || "", start: +(b.audioStart + t.in).toFixed(3), end: +(b.audioStart + t.out).toFixed(3) });
  }
}
titles.sort((a, b) => a.start - b.start);

const filmEnd = Math.max(...ep.blocks.map((b) => b.audioStart + b.seconds));
const union = (iv) => {
  const s = iv.slice().sort((a, b) => a[0] - b[0]);
  let total = 0, curS = null, curE = null;
  for (const [a, b] of s) {
    if (curS === null) { curS = a; curE = b; continue; }
    if (a <= curE) curE = Math.max(curE, b);
    else { total += curE - curS; curS = a; curE = b; }
  }
  if (curS !== null) total += curE - curS;
  return total;
};
const visible = union(titles.map((t) => [t.start, t.end]));
const durations = titles.map((t) => +(t.end - t.start).toFixed(3));
const gaps = [];
for (let i = 1; i < titles.length; i++) {
  const g = +(titles[i].start - titles[i - 1].end).toFixed(3);
  if (g > 0) gaps.push({ at: titles[i - 1].end, gap: g });
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

/* --- speech timeline: every word the narrator says ---------------------- */
const speech = union(asr.map((w) => [w.start, w.end]));
const covered = union(titles.map((t) => [t.start, t.end]).map(([a, b]) => [a, b]));

/* speech time that carries a title: the fairer coverage figure, because the
 * film has music-only stretches where a title would be a caption on silence */
let speechWithTitle = 0;
{
  const iv = [];
  for (const w of asr) {
    const hit = titles.some((t) => w.start < t.end && w.end > t.start);
    if (hit) iv.push([w.start, w.end]);
  }
  speechWithTitle = union(iv);
}

/* --- sentences: runs of speech between pauses --------------------------- */
const sentences = [];
let cur = null;
for (const w of asr) {
  if (!cur) { cur = { start: w.start, end: w.end, words: [w.w] }; continue; }
  if (w.start - cur.end > PAUSE) { sentences.push(cur); cur = { start: w.start, end: w.end, words: [w.w] }; }
  else { cur.end = w.end; cur.words.push(w.w); }
}
if (cur) sentences.push(cur);

/* A title stands for the sentence its start falls in. */
const titleFor = (s) => titles.find((t) => t.start >= s.start - 0.6 && t.start <= s.end + 0.6);
const noTitle = sentences.filter((s) => !titleFor(s) && s.end - s.start > 0.8);
const short = [];
for (const t of titles) {
  const s = sentences.find((x) => t.start >= x.start - 0.6 && t.start <= x.end + 0.6);
  if (s && t.end < s.end - 0.05) short.push({ block: t.block, text: t.text, title: +(t.end - t.start).toFixed(2), sentence: +(s.end - s.start).toFixed(2), short_by: +(s.end - t.end).toFixed(2), sentence_end: +s.end.toFixed(2) });
}

/* --- does each title cover the phrase it shows? -------------------------
 * The phrase is located in the film's script tokens, which carry the times of
 * the words that were placed. A title that starts after its first word or ends
 * before its last word is short: the sentence is still being spoken and the
 * title has already gone. */
const TOK = JSON.parse(fs.readFileSync(`${DIR}/words_aligned_filled.json`, "utf8")).tokens;
const nrm = (x) => String(x ?? "")
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
const tokText = TOK.map((t) => nrm(t.text));
let cursor = 0;
const phraseFit = { placed: 0, starts_late: 0, ends_early: 0, both: 0, unplaced: 0, list: [] };
for (const b of ep.blocks) {
  const words = nrm(b.script).split(" ").filter(Boolean);
  /* the block's own slice of the film's script */
  let start = -1;
  for (let i = cursor; i + 4 < tokText.length; i++) {
    if (tokText.slice(i, i + 4).join(" ") === words.slice(0, 4).join(" ")) { start = i; break; }
  }
  if (start < 0) continue;
  cursor = start;
  const end = start + words.length;
  for (const t of b.titles || []) {
    const parts = [t.text, t.gold].filter(Boolean).map((x) => nrm(x).split(" ").filter(Boolean));
    let first = null, last = null, ok = true;
    for (const part of parts) {
      let found = -1;
      for (let i = start; i + part.length <= end; i++) {
        let m = true;
        for (let k = 0; k < part.length; k++) if (tokText[i + k] !== part[k]) { m = false; break; }
        if (m) { found = i; break; }
      }
      if (found < 0) { ok = false; break; }
      if (first === null || found < first) first = found;
      const l = found + part.length - 1;
      if (last === null || l > last) last = l;
    }
    if (!ok || TOK[first]?.start == null || TOK[last]?.end == null) { phraseFit.unplaced++; continue; }
    phraseFit.placed++;
    const s0 = TOK[first].start - b.audioStart, e0 = TOK[last].end - b.audioStart;
    const late = t.in > s0 + 0.15, early = t.out < e0 - 0.15;
    if (late && early) phraseFit.both++;
    else if (late) phraseFit.starts_late++;
    else if (early) phraseFit.ends_early++;
    if ((late || early) && phraseFit.list.length < 20) phraseFit.list.push({ block: b.id, text: t.text, gold: t.gold, title: [+t.in.toFixed(2), +t.out.toFixed(2)], phrase: [+s0.toFixed(2), +e0.toFixed(2)], late, early });
  }
}

/* --- speech that carries no title --------------------------------------
 * Maximal stretches of spoken words with no title on screen. A long one is a
 * sentence the narrator says with nothing drawn, which is what the owner
 * called «مفيش جملة من غير عنوان». */
const uncovered = [];
{
  let run = null;
  for (const w of asr) {
    const hit = titles.some((t) => w.start < t.end && w.end > t.start);
    if (hit) { if (run && run.end - run.start > 1.5) uncovered.push(run); run = null; continue; }
    if (!run) run = { start: w.start, end: w.end, words: [w.w] };
    else { run.end = w.end; run.words.push(w.w); }
  }
  if (run && run.end - run.start > 1.5) uncovered.push(run);
}

const out = {
  phrase_fit: phraseFit,
  uncovered_speech: { count: uncovered.length, over_3s: uncovered.filter((r) => r.end - r.start > 3).length, over_5s: uncovered.filter((r) => r.end - r.start > 5).length, seconds_total: +uncovered.reduce((n, r) => n + (r.end - r.start), 0).toFixed(1), longest: uncovered.slice().sort((a, b) => (b.end - b.start) - (a.end - a.start)).slice(0, 8).map((r) => ({ at: +r.start.toFixed(2), seconds: +(r.end - r.start).toFixed(2), words: r.words.join(" ") })) },
  film_seconds: +filmEnd.toFixed(2),
  titles: titles.length,
  visible_pct: +((visible / filmEnd) * 100).toFixed(1),
  duration: { mean: +mean(durations).toFixed(2), median: +durations.slice().sort((a, b) => a - b)[Math.floor(durations.length / 2)].toFixed(2), min: Math.min(...durations), max: Math.max(...durations), under_1s: durations.filter((d) => d < 1).length },
  gap: { mean: +mean(gaps.map((g) => g.gap)).toFixed(2), median: +gaps.map((g) => g.gap).sort((a, b) => a - b)[Math.floor(gaps.length / 2)].toFixed(2), over_5s: gaps.filter((g) => g.gap > 5).length, over_8s: gaps.filter((g) => g.gap > 8).length, worst: gaps.slice().sort((a, b) => b.gap - a.gap).slice(0, 5) },
  speech_seconds: +speech.toFixed(1),
  speech_with_title_pct: +((speechWithTitle / speech) * 100).toFixed(1),
  sentences: { count: sentences.length, pause_threshold: PAUSE, mean_seconds: +mean(sentences.map((s) => s.end - s.start)).toFixed(2) },
  short_titles: { count: short.length, list: short.slice(0, 20) },
  sentences_without_title: { count: noTitle.length, list: noTitle.slice(0, 20).map((s) => ({ start: +s.start.toFixed(2), seconds: +(s.end - s.start).toFixed(2), text: s.words.join(" ") })) },
};
fs.writeFileSync(`${DIR}/out/title_rhythm.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
