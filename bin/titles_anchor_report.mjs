#!/usr/bin/env node
/* titles_anchor_report — the positive side of the anchor law.
 *
 * The gate refuses a title on an unmeasured or function word. This report says
 * the other half out loud: for every title, which word carries it, whether that
 * word is a content word, and whether it was measured — and it exits non-zero
 * unless every single title's anchor is a measured content word.
 *
 *   node bin/titles_anchor_report.mjs projects/roanoke_v6 [--json]
 */
import fs from "node:fs";
import path from "node:path";
import { normaliseArabic } from "../engine/elements.js";

const epDir = process.argv[2];
if (!epDir) { console.error("usage: titles_anchor_report <episode dir> [--json]"); process.exit(2); }
const nw = (s) => normaliseArabic(String(s)).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const EP = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const pin = EP.wordsAlignment;
if (!pin || !pin.file) { console.error("no pinned wordsAlignment"); process.exit(2); }
const al = JSON.parse(fs.readFileSync(path.join(epDir, pin.file), "utf8"));
const byWord = new Map();
for (const t of al.tokens || []) {
  const k = nw(t.text);
  if (!byWord.has(k)) byWord.set(k, []);
  byWord.get(k).push(t);
}

const rows = [];
for (const b of EP.blocks || []) {
  for (const tt of b.titles || []) {
    const words = nw(tt.text).split(" ").filter(Boolean);
    const anchor = words[0] || "";
    const cands = byWord.get(anchor) || [];
    /* The title's in is relative to its block; the alignment's starts are absolute
     * seconds in the episode. Comparing them directly is what made this report
     * meaningless, so the anchor is looked up on the absolute timeline and only
     * inside the title's own block (owner, 2 Jan 2027 01:23). */
    const a0 = Number(b.audioStart) || 0;
    const absIn = a0 + Number(tt.in ?? 0);
    let tok = null, best = 1e9;
    for (const c of cands) {
      if (!Number.isFinite(c.start)) continue;
      if (c.start < a0 - 0.001 || c.start > a0 + Number(b.seconds ?? 1e9)) continue;
      const d = Math.abs(c.start - absIn);
      if (d < best) { best = d; tok = c; }
    }
    /* the anchor must be NEAR the title's start, not merely somewhere in the
     * block: a word measured ten seconds away is not what the title sits on */
    const TOL = 1.5;
    const measured = !!tok && best <= TOL;
    const content = cands.length > 0 && cands.every((c) => c.kind !== "function");
    rows.push({ block: b.id, title: tt.text, anchor, measured, content,
      kind: cands.length ? (content ? "content" : "function") : "unknown",
      start: measured ? tok.start : null, delta: measured ? Number(best.toFixed(3)) : null });
  }
}

const bad = rows.filter((r) => !r.measured || !r.content);
const summary = {
  titles: rows.length,
  anchors_measured_content: rows.length - bad.length,
  refused: bad.length,
  by_reason: {
    not_measured: rows.filter((r) => !r.measured).length,
    function_word: rows.filter((r) => r.measured && !r.content).length,
    unknown_word: rows.filter((r) => !r.content && !byWord.has(r.anchor)).length,
  },
  blocked: bad.map((r) => `${r.block} «${r.title}» anchor «${r.anchor}» ${r.measured ? r.kind : "unmeasured"}`),
};
if (process.argv.includes("--json")) console.log(JSON.stringify({ summary, rows }, null, 1));
else {
  console.log(`titles ${summary.titles} · anchors that are a measured content word ${summary.anchors_measured_content} · refused ${summary.refused}`);
  console.log(`  not measured ${summary.by_reason.not_measured} · function word ${summary.by_reason.function_word} · unknown ${summary.by_reason.unknown_word}`);
  for (const r of bad) console.log(`  RED ${r.block} «${r.title}» anchor «${r.anchor}» ${r.measured ? r.kind : "unmeasured"}`);
}
process.exit(bad.length ? 1 : 0);
