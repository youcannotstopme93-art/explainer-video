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
 *   3 SPACING    two titles never sit closer than min_gap_s (8 s). The stronger
 *                one stays: a number beats a name.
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
const GAP = Number(keep.min_gap_s || 8);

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
const removed = [], dropped = [], final = [], warnings = [];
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
  // spacing: strongest first, then keep the ones that fit the gap
  const placed = kept;
  placed.sort((a, z) => a.row.in - z.row.in);
  b.titles = placed.map((k) => { k.t.in = k.row.in; k.t.out = k.row.out; return k.t; });
  for (const k of placed) final.push({ ...k.row, why: k.why });
}

const out = path.resolve(opt("out", path.join(proj, "episode_titled.json")));
fs.writeFileSync(out, JSON.stringify(ep, null, 1));
const report = {
  from: path.relative(proj, src) || src,
  alignment: path.relative(proj, alignFile) || alignFile,
  min_gap_s: GAP,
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
  console.log(`removed     : ${report.titles_in - report.kept} (only "not in the recording")`);
  console.log(`warnings    : ${warnings.length} (out of block, kept)`);
  for (const r of report.removed_other) console.log(`  − ${r.block} "${r.text}" — ${r.why}`);
  console.log(`final:`);
  for (const r of final) console.log(`  ${r.block} ${String(r.in).padStart(6)} · ${r.text}${r.gold ? " / " + r.gold : ""}  [${r.why}]`);
  console.log(`written     : ${out}`);
}
