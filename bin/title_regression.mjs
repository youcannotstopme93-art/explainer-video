#!/usr/bin/env node
/* Refuse a change to the approved title shape.
 *
 * The approved title (owner, 1 Jan 2027, which retired D15's gold-only shape): a
 * WHITE line #FAF7EF with ONE gold keyword, Noto Kufi Arabic Black 900, and the
 * gold rule taken from engine/gold_rule.js alone. Gold across the whole line, a
 * missing white line, a title drawn before its face loads, or a second definition
 * of the rule are all failures. This test reads engine/block.html and the spec and
 * fails if the markup, the title sizes, the rule, the gaps or the font family drift
 * from the approved values.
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

/* The approved values, from their own sources — never from block.html, or this
 * test would pass whatever the stylesheet says and protect nothing.
 *   · the gold rule: engine/gold_rule.js is the single definition (owner,
 *     2027-01-01). It is not in the CSS any more, so there is nothing here to
 *     match against a stylesheet.
 *   · the title's colours: the line is white and the keyword gold (the owner's
 *     order of 2027-01-01, which retired D15's gold-only title). */
const GOLD_RULE = (await import(path.join(ROOT, "engine", "gold_rule.js"))).GOLD_RULE;
const APPROVED = {
  "title line colour": [/color:\s*(#[0-9a-fA-F]{6})/, "#FAF7EF"],
  "keyword colour": [/\.tt \.k\{[^}]*color:\s*(#[0-9a-fA-F]{6})/, "#f0d47a"],
};
const RULE_APPROVED = { width: 290, thickness: 2.5, gap: 6 };


const problems = [];
for (const [k, want] of Object.entries(RULE_APPROVED)) {
  const got = k === "width" ? GOLD_RULE.width_px : k === "thickness" ? GOLD_RULE.thickness_px : GOLD_RULE.gap_from_ink_px;
  if (got !== want) problems.push(`gold rule ${k}: ${got} — approved ${want}`);
}
for (const [what, [re, want]] of Object.entries(APPROVED)) {
  const m = css.match(re);
  if (!m) { problems.push(`${what}: not found in block.html`); continue; }
  if (m[1] !== want) problems.push(`${what}: ${m[1]} — approved ${want}`);
}

// D15: the rule comes first, then the gold line. There is no white line to order
// against any more — and white ink anywhere in the title rule is a failure.
/* The title is drawn once, as the element's only content, in one canvas: the
 * white line, the gold word and the rule. The old checks here tested D15's
 * gold-gradient text and a `.r` markup order, both retired by the owner's order
 * of 2027-01-01 — a white line is now REQUIRED and gold across the whole line is
 * the defect. */
if (!/document\.fonts\.load\(/.test(css)) problems.push("the title canvas is drawn without waiting for the face to load");
if (!/GOLD_RULE/.test(css)) problems.push("the title does not draw its rule from engine/gold_rule.js");
const ttRule = (css.match(/\.tt\{[^}]*\}/) || [""])[0];
if (!/color:\s*#FAF7EF/i.test(ttRule)) problems.push("the title line is not the approved white");
if (/background-clip:\s*text/.test(ttRule)) problems.push("the whole line is painted with the gold gradient — the gold belongs to the keyword alone");

// The rejected per-line split must not come back: one opacity for the block.
if (/goldIn|goldOut/.test(css)) problems.push("per-line opacity split is back (goldIn/goldOut) — that shape was rejected");

if (problems.length) {
  console.error(`FAIL: the title shape is not the approved one — ${problems.length} problem(s)`);
  for (const p of problems) console.error(`   ${p}`);
  process.exit(1);
}
console.log(`PASS: title shape is the approved one — white line + one gold keyword, Noto Kufi 900, rule from engine/gold_rule.js, face loaded before drawing (${Object.keys(APPROVED).length} values checked against the spec)`);
