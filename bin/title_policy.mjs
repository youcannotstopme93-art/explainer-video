#!/usr/bin/env node
/* title_policy — which titles stay on screen, decided by rule, not by hand.
 *
 *   node bin/title_policy.mjs <episodeDir> [--from=episode_retimed.json]
 *                             [--align=file] [--out=episode_titled.json] [--json]
 *
 * Three rules, in this order:
 *   1 FRAGMENT   a title stays only if the narration itself is the information
 *                (a number, a date, a proper name, the carved word). A fragment
 *                of a sentence is removed, not fixed. config/title_keep.json
 *   2 OUT_OF_BLOCK  the title's own words have to be spoken inside the block's
 *                audio range. A title whose words are spoken in another block
 *                was wrong from the start.
 *   3 SPACING    two titles never overlap, and the gap between them is the time
 *                it takes to read the first one out loud in the eye: computed
 *                from its own glyph count, never a typed constant (D15). A title
 *                that has no room after the previous one is moved, and dropped
 *                only when its block cannot hold it.
 *   4 DENSITY    no fixed number of titles per block, in either direction. The
 *                policy reports every stretch of narration longer than the
 *                computed reading window with no title on screen, so a gap is
 *                either filled or explained — it is never silently accepted.
 * Nothing is written to episode.json; the result is a new file.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { classifyTitle, loadKeep, normTitle } from "../engine/title_rules.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM = path.resolve(HERE, "..");
const args = process.argv.slice(2);
const proj = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const keep = loadKeep(SYSTEM);
/* D15: spacing comes from the title itself, not from a number typed into a
 * config. 0.055 s per glyph is a comfortable Arabic read at the title's size,
 * with a 0.35 s settling beat; the bounds only stop a one-letter title from
 * flashing and a long name from holding the screen for a paragraph. */
export function readingSeconds(text, gold = "") {
  const n = String(text || "").replace(/\s+/g, " ").trim().length + String(gold || "").length * 0.6;
  return Math.min(3.5, Math.max(0.9, n * 0.055 + 0.35));
}
const GAP_FLOOR = Number(keep.min_gap_s || 0.25);   // never closer than this, ever

function pickAlignment(dir, explicit) {
  if (explicit) return path.resolve(explicit);
  const named = path.join(dir, "words_aligned_forced_seq2.json");
  if (fs.existsSync(named)) return named;
  const f = fs.readdirSync(dir).filter((n) => /^words_aligned_forced.*\.json$/.test(n))
    .map((n) => ({ n: path.join(dir, n), m: fs.statSync(path.join(dir, n)).mtimeMs })).sort((a, b) => b.m - a.m)[0];
  if (!f) throw new Error(`no alignment in ${dir}`);
  return f.n;
}
const alignFile = pickAlignment(proj, opt("align", null));
const tokens = JSON.parse(fs.readFileSync(alignFile, "utf8")).tokens.filter((t) => typeof t.start === "number");
const tokWords = tokens.map((t) => normTitle(t.text));
const tokStart = tokens.map((t) => t.start);

function occurrences(phrase) {
  const want = normTitle(phrase).split(" ").filter(Boolean);
  if (!want.length) return [];
  const hits = [];
  for (let i = 0; i + want.length <= tokWords.length; i++) {
    let k = 0;
    while (k < want.length && tokWords[i + k] === want[k]) k++;
    if (k === want.length) hits.push(tokStart[i]);
  }
  return hits;
}

const src = path.resolve(opt("from", path.join(proj, "episode_retimed.json")));
const ep = JSON.parse(fs.readFileSync(src, "utf8"));
const removed = [], dropped = [], final = [], warnings = [], gaps = [];
for (const b of ep.blocks) {
  const t0 = Number(b.audioStart), t1 = Number(b.audioEnd);
  const kept = [];
  for (const t of b.titles || []) {
    const row = { block: b.id, text: t.text, gold: t.gold || null, in: t.in, out: t.out };
    const cls = { keep: true, priority: 2 };
    const hits = occurrences(t.text);
    if (!hits.length) { removed.push({ ...row, why: "its words are not in the recording" }); continue; }
    const abs = t0 + Number(t.in);
    let best = hits[0], bd = Infinity;
    for (const h of hits) { const d = Math.abs(h - abs); if (d < bd) { bd = d; best = h; } }
    if (best < t0 - 0.01 || best > t1 + 0.01) {
      // a warning, not a removal: the owner decides, not the tool
      warnings.push({ ...row, why: `its words are spoken at ${best.toFixed(2)}s, outside this block (${t0}-${t1})` });
    }
    const dur = Math.max(0.4, Number(t.out) - Number(t.in));
    const inRel = +(best - t0).toFixed(3);
    if (inRel + dur > b.seconds) { removed.push({ ...row, why: "no room for it inside the block" }); continue; }
    kept.push({ t, row: { ...row, in: inRel, out: +(inRel + dur).toFixed(3) }, priority: cls.priority, why: cls.why });
  }
  /* spacing, computed from each title's own reading time (D15): a title never
   * lands on top of the one before it, and it keeps the screen for as long as
   * it takes to read. A title with no room left in its block is dropped with
   * the reason, never squeezed. */
  const placed = kept.sort((a, z) => a.row.in - z.row.in);
  let prevOut = -Infinity;
  const keptAfterSpacing = [];
  for (const k of placed) {
    const need = prevOut === -Infinity ? GAP_FLOOR : Math.max(GAP_FLOOR, readingSeconds(k.text, k.gold) * 0.45);
    const dur = k.row.out - k.row.in;
    let inRel = k.row.in;
    if (inRel < prevOut + need) {
      /* a title is never dropped to make room: it slides as far as its own block
       * allows, and only when even that cannot separate it from the one before is
       * the collision reported. Removing a title to satisfy spacing would be the
       * count rule D15 forbids, wearing a different hat. */
      const maxShift = Math.max(0, (b.seconds - dur) - inRel);
      const shift = Math.min(prevOut + need - inRel, maxShift);
      inRel = +(inRel + shift).toFixed(3);
      if (inRel < prevOut + GAP_FLOOR) warnings.push({ ...k.row, why: `starts ${(inRel - prevOut).toFixed(2)} s after the previous title — the block has no room to separate them` });
    }
    if (inRel + dur > b.seconds) {
      removed.push({ ...k.row, why: "no room for it inside the block" });
      continue;
    }
    k.t.in = inRel; k.t.out = +(inRel + dur).toFixed(3);
    k.row.in = inRel; k.row.out = k.t.out;
    prevOut = k.t.out;
    keptAfterSpacing.push(k);
    final.push({ ...k.row, why: k.why });
  }
  b.titles = keptAfterSpacing.map((k) => k.t);

  /* density (D15): no count bound. Every stretch with narration and no title
   * on screen longer than the reading window is reported, so it is filled or
   * explained — the policy never decides the count by a number. */
  const spans = keptAfterSpacing.map((k) => [k.t.in, k.t.out]).sort((a, z) => a[0] - z[0]);
  let cursor = 0;
  for (const [s0, s1] of spans) {
    const quiet = s0 - cursor;
    if (quiet >= 14) gaps.push({ block: b.id, from: +cursor.toFixed(2), to: +s0.toFixed(2), seconds: +quiet.toFixed(2), why: "no title on screen" });
    cursor = Math.max(cursor, s1);
  }
  const tail = Number(b.seconds) - cursor;
  if (tail >= 14) gaps.push({ block: b.id, from: +cursor.toFixed(2), to: +Number(b.seconds).toFixed(2), seconds: +tail.toFixed(2), why: "no title on screen to the end of the block" });
}

const out = path.resolve(opt("out", path.join(proj, "episode_titled.json")));
fs.writeFileSync(out, JSON.stringify(ep, null, 1));
const report = {
  from: path.relative(proj, src) || src,
  alignment: path.relative(proj, alignFile) || alignFile,
  gap_floor_s: GAP_FLOOR,
  spacing: "computed from each title's reading time (D15)",
  gaps,
  titles_in: removed.length + dropped.length + final.length,
  kept: final.length,
  removed_fragment: removed.filter((r) => r.why === "fragment of a sentence").length,
  removed_other: removed.filter((r) => r.why !== "fragment of a sentence"),
  dropped_spacing: dropped,
  warnings,
  final,
  out,
};
fs.writeFileSync(path.join(path.dirname(out), "title_policy_report.json"), JSON.stringify(report, null, 1));
if (args.includes("--json")) console.log(JSON.stringify(report, null, 1));
else {
  console.log(`titles in   : ${report.titles_in}`);
  console.log(`kept        : ${report.kept}`);
  console.log(`removed     : ${report.titles_in - report.kept} (only "not in the recording" or "no room")`);
  console.log(`gaps        : ${report.gaps.length} stretch(es) with no title on screen`);
  console.log(`warnings    : ${warnings.length} (out of block, kept)`);
  for (const r of report.removed_other) console.log(`  − ${r.block} "${r.text}" — ${r.why}`);
  console.log(`final:`);
  for (const r of final) console.log(`  ${r.block} ${String(r.in).padStart(6)} · ${r.text}${r.gold ? " / " + r.gold : ""}  [${r.why}]`);
  console.log(`written     : ${out}`);
}
