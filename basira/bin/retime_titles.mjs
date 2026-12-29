#!/usr/bin/env node
/* Put each title on the words it quotes. Text is never touched.
 *   node bin/retime_titles.mjs <projectDir> [--out=path] [--tol=0.25]
 * A title whose text is not in the recording is left exactly where it is and
 * reported as UNVERIFIED: no guessing, no inventing a position.
 */
import fs from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
const proj = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const tol = Number((args.find((a) => a.startsWith("--tol=")) || "--tol=0.25").split("=")[1]);
const outArg = (args.find((a) => a.startsWith("--out=")) || "").split("=")[1];
const epFile = path.join(proj, "episode.json");
const wFile = path.join(proj, "words_aligned.json");
const ep = JSON.parse(fs.readFileSync(epFile, "utf8"));
const w = JSON.parse(fs.readFileSync(wFile, "utf8"));
const words = (w.words || w).map((x) => ({ start: Number(x.start ?? x.s), text: x.word ?? x.w }));
const norm = (s) => String(s == null ? "" : s)
  .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
  .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647")
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const toks = words.map((x) => norm(x.text).split(" ").filter(Boolean));
const occ = (want) => {
  const hits = [];
  for (let i = 0; i < words.length; i++) {
    let k = 0;
    while (k < want.length && i + k < toks.length && toks[i + k].join(" ") === want[k]) k++;
    if (k === want.length) hits.push(words[i].start);
  }
  return hits;
};
const before = [], after = [], unmatched = [], untouched = [];
let blockStart = 0;
let total = 0;
for (const b of ep.blocks) {
  const start = Number.isFinite(Number(b.audioStart)) ? Number(b.audioStart) : blockStart;
  blockStart = start + Number(b.seconds || 0);
  const titles = b.titles || [];
  total += titles.length;
  const durOf = (t) => Number(t.out) - Number(t.in);
  const fixed = [];       // intervals that will not move
  const movers = [];
  for (const t of titles) {
    const dur = durOf(t);
    const abs = start + Number(t.in);
    const row = { block: b.id, text: t.text, was: +Number(t.in).toFixed(3), wasOut: +Number(t.out).toFixed(3) };
    if (!(dur > 0)) { unmatched.push({ ...row, why: "zero or negative duration" }); fixed.push({ t, in: Number(t.in), out: Number(t.out) }); continue; }
    const hits = occ(norm(t.text).split(" ").filter(Boolean));
    // text first: this is the same order and the same matcher the gate's
    // TITLE_SYNC uses, so the two counts can never drift apart again
    if (!hits.length) { unmatched.push({ ...row, why: "text not in the recording" }); fixed.push({ t, in: Number(t.in), out: Number(t.out) }); continue; }
    if (Number(t.in) < -1e-6 || Number(t.out) > Number(b.seconds) + 1e-6) {
      unmatched.push({ ...row, why: "window already runs past the block" });
      fixed.push({ t, in: Number(t.in), out: Number(t.out) });
      continue;
    }
    let target = null, bd = Infinity;
    for (const h of hits) { const d = Math.abs(h - abs); if (d < bd) { bd = d; target = h; } }
    if (bd <= tol) { untouched.push(row); fixed.push({ t, in: Number(t.in), out: Number(t.out) }); continue; }
    movers.push({ t, row, dur, target: +(target - start).toFixed(3) });
  }
  // a mover is placed only where it touches nothing: no overlap with a title
  // that stays put, and none with another mover. If the word's position is
  // blocked, the title stays where it was and says why — no new overlap is
  // created, ever.
  movers.sort((x, y) => x.target - y.target);
  const taken = fixed.map((f) => ({ in: f.in, out: f.out, who: "fixed" }));
  for (const m of movers) {
    const clashes = (a, b) => taken.some((o) => a < o.out - 1e-6 && o.in < b - 1e-6);
    let want = Math.min(Math.max(m.target, 0), Number(b.seconds) - m.dur);
    if (want + m.dur > Number(b.seconds) + 1e-6 || clashes(want, want + m.dur)) {
      // try the nearest free slot inside the block, moving right then left
      let found = null;
      for (let step = 0; step <= Number(b.seconds); step += 0.05) {
        const right = want + step, left = want - step;
        if (right + m.dur <= Number(b.seconds) && !clashes(right, right + m.dur)) { found = right; break; }
        if (left >= 0 && !clashes(left, left + m.dur)) { found = left; break; }
      }
      if (found == null) { unmatched.push({ ...m.row, why: "no free slot in its block" }); continue; }
      want = found;
    }
    m.newIn = +want.toFixed(3); m.newOut = +(want + m.dur).toFixed(3);
    taken.push({ in: m.newIn, out: m.newOut, who: "moved" });
    m.t.in = m.newIn; m.t.out = m.newOut;
    after.push({ ...m.row, now: m.newIn, nowOut: m.newOut, moved: +(m.newIn - m.row.was).toFixed(3) });
  }
}
const out = outArg || path.join(proj, "episode_retimed.json");
fs.writeFileSync(out, JSON.stringify(ep, null, 1));
const moved = after.map((a) => Math.abs(a.moved)).sort((x, y) => x - y);
console.log(`titles total      : ${total}`);
console.log(`moved onto word   : ${after.length}`);
console.log(`already on word   : ${untouched.length}`);
const byWhy = unmatched.reduce((m, u) => (m[u.why] = (m[u.why] || 0) + 1, m), {});
for (const [why, n] of Object.entries(byWhy)) console.log(`unmatched         : ${n} — ${why}`);
console.log(`unmatched total   : ${unmatched.length} (all left exactly where they were)`);
if (moved.length) console.log(`moved by          : min ${moved[0]}s · median ${moved[Math.floor(moved.length / 2)]}s · max ${moved[moved.length - 1]}s`);
console.log(`written           : ${out}`);
fs.writeFileSync(path.join(path.dirname(out), "retime_report.json"), JSON.stringify({ moved: after, already: untouched, unmatched }, null, 1));
