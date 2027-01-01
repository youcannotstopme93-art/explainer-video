/* Title rhythm fix — the title stays as long as its sentence is spoken.
 *
 * Owner, 2027-01-01 (voice): «العنوان يقعد المدة المناسبة بتاعته — الراوي بينطق
 * الجملة… وما يقعدش وقت طويل بين العنوانين». Measured before the fix
 * (out/title_rhythm.json): 24 titles ended before the last word of their own
 * phrase, 4 started after the first word.
 *
 * This only ever makes a title longer, never shorter, never moves a title to a
 * different phrase, and never lets two titles overlap: a title's end is capped
 * at the next title's start minus a beat.
 *
 * Usage: node bin/title_rhythm_fix.mjs /tmp/v6f [--apply]
 */
import fs from "node:fs";

const DIR = process.argv[2] || "/tmp/v6f";
const APPLY = process.argv.includes("--apply");
const BEAT = 0.12;        // the gap kept before the next title
const TAIL = 0.10;        // how far past the last word a title may run

const ep = JSON.parse(fs.readFileSync(`${DIR}/episode.json`, "utf8"));
const TOK = JSON.parse(fs.readFileSync(`${DIR}/words_aligned_filled.json`, "utf8")).tokens;
const nrm = (x) => String(x ?? "")
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
const tokText = TOK.map((t) => nrm(t.text));

let cursor = 0, changed = 0, unplaced = 0, capped = 0;
const log = [];
for (const b of ep.blocks) {
  const words = nrm(b.script).split(" ").filter(Boolean);
  let start = -1;
  for (let i = cursor; i + 4 < tokText.length; i++) {
    if (tokText.slice(i, i + 4).join(" ") === words.slice(0, 4).join(" ")) { start = i; break; }
  }
  if (start < 0) continue;
  cursor = start;
  const end = start + words.length;
  const ts = (b.titles || []).slice().sort((x, y) => x.in - y.in);
  for (let n = 0; n < ts.length; n++) {
    const t = ts[n];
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
    if (!ok || TOK[first]?.start == null || TOK[last]?.end == null) { unplaced++; continue; }
    const phraseStart = TOK[first].start - b.audioStart;
    const phraseEnd = TOK[last].end - b.audioStart;
    const nextIn = n + 1 < ts.length ? ts[n + 1].in : b.seconds;
    let inS = t.in, outS = t.out;
    if (outS < phraseEnd - 0.05) outS = phraseEnd + TAIL;
    if (inS > phraseStart + 0.05) inS = phraseStart;
    if (outS > nextIn - BEAT) { outS = Math.max(nextIn - BEAT, t.out); capped++; }
    if (inS < 0) inS = 0;
    if (outS - inS > 0.3 && (Math.abs(inS - t.in) > 0.001 || Math.abs(outS - t.out) > 0.001)) {
      log.push({ block: b.id, text: t.text, gold: t.gold, from: [+t.in.toFixed(2), +t.out.toFixed(2)], to: [+inS.toFixed(2), +outS.toFixed(2)] });
      changed++;
      if (APPLY) { t.in = +inS.toFixed(2); t.out = +outS.toFixed(2); }
    }
  }
}
if (APPLY) fs.writeFileSync(`${DIR}/episode.json`, JSON.stringify(ep, null, 1));
const report = { applied: APPLY, changed, capped_by_next_title: capped, unplaced, list: log.slice(0, 40) };
fs.writeFileSync(`${DIR}/out/title_rhythm_fix.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ applied: APPLY, changed, capped_by_next_title: capped, unplaced }, null, 1));
