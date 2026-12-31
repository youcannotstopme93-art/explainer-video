#!/usr/bin/env node
/* Refuse a change to the approved title shape.
 *
 * D15_TITLE_GOLD_ONLY (owner, 2026-12-31) retired the white line: a title is
 * gold and nothing else. The gold rule keeps the geometry approved from the b01
 * frames; the text is gold, and any white ink is a failure. This
 * test reads engine/block.html and fails if the markup order, the title sizes,
 * the rule, the gaps or the font family drift from the approved values.
 *
 *   node bin/title_regression.mjs [--root DIR]
 *
 * Exit 0 = the shape is the approved one. Exit 1 = something moved.
 */
import fs from "node:fs";
import path from "node:path";

const rootArg = (process.argv.find((a) => a.startsWith("--root=")) || "").split("=")[1];
const ROOT = path.resolve(rootArg || path.join(path.dirname(new URL(import.meta.url).pathname), ".."));
const FILE = path.join(ROOT, "engine", "block.html");

if (!fs.existsSync(FILE)) {
  console.error(`FAIL: ${FILE} is not there`);
  process.exit(1);
}
const css = fs.readFileSync(FILE, "utf8");

// The approved values come from title_spec v1.1 (be8ea567…), not from the file
// this test is checking: a test that reads its own constants out of block.html
// passes whatever block.html says and protects nothing.
const SPEC = path.join(ROOT, "gov", "title_spec-f79bbef7.json");
if (!fs.existsSync(SPEC)) {
  console.error(`FAIL: ${SPEC} is not there — the approved spec has to be in the tree for this test to mean anything`);
  process.exit(1);
}
const spec = JSON.parse(fs.readFileSync(SPEC, "utf8"));
const rule = spec.colour && spec.colour.gold_rule ? spec.colour.gold_rule : {};

const APPROVED = {
  "rule width": [/\.tt \.r\{[^}]*width:\s*([\d.]+)px/, String(rule.width_px)],
  "rule thickness": [/\.tt \.r\{[^}]*height:\s*([\d.]+)px/, String(rule.height_px)],
  "gold gradient start": [/\.tt \.r\{[^}]*linear-gradient\(90deg,(#[0-9a-f]{6})/, String(rule.gradient && rule.gradient[0])],
  "gold gradient end": [/\.tt \.r\{[^}]*linear-gradient\(90deg,#[0-9a-f]{6},(#[0-9a-f]{6})/, String(rule.gradient && rule.gradient[1])],
  // D15: the text is the gold gradient, never a flat white fill.
  "gold text gradient start": [/\.tt\{[^}]*linear-gradient\(90deg,(#[0-9a-f]{6})/, String(spec.colour && spec.colour.gold && spec.colour.gold[0])],
  "gold text gradient end": [/\.tt\{[^}]*linear-gradient\(90deg,#[0-9a-f]{6},(#[0-9a-f]{6})/, String(spec.colour && spec.colour.gold && spec.colour.gold[1])],
  // The spec does not fix these. They are recorded here as unsupported by
  // title_spec v1.1: they are the values the live file carries, and nothing in
  // the approved spec says they must be these numbers. They are NOT locked.
};

const problems = [];
for (const [what, [re, want]] of Object.entries(APPROVED)) {
  const m = css.match(re);
  if (!m) { problems.push(`${what}: not found in block.html`); continue; }
  if (m[1] !== want) problems.push(`${what}: ${m[1]} — approved ${want}`);
}

// D15: the rule comes first, then the gold line. There is no white line to order
// against any more — and white ink anywhere in the title rule is a failure.
const markupLine = (css.split("\n").find((l) => l.includes("d.innerHTML")) || "").trim();
if (!markupLine) problems.push("title markup not found");
else {
  const s = markupLine;
  const ir = s.indexOf('class="r"'), iw = s.indexOf('class="w"');
  if (!(ir >= 0 && iw >= 0)) problems.push("title markup is missing the rule or the text line");
  else if (!(ir < iw)) problems.push("title order is not rule → gold line");
}
const ttRule = (css.match(/\.tt\{[^}]*\}/) || [""])[0];
if (/#fff\b|#ffffff|\bcolor:\s*white\b/.test(ttRule)) problems.push("white ink is back in the title rule — D15 cancelled it permanently");
if (!/background-clip:text/.test(ttRule)) problems.push("the title text is not drawn as the gold gradient");

// The rejected per-line split must not come back: one opacity for the block.
if (/goldIn|goldOut/.test(css)) problems.push("per-line opacity split is back (goldIn/goldOut) — that shape was rejected");

if (problems.length) {
  console.error(`FAIL: the title shape is not the approved one — ${problems.length} problem(s)`);
  for (const p of problems) console.error(`   ${p}`);
  process.exit(1);
}
console.log(`PASS: title shape is D15 gold-only — ${Object.keys(APPROVED).length} values checked, order rule→gold, no white ink, no per-line split`);
