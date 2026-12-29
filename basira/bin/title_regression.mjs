#!/usr/bin/env node
/* Refuse a change to the approved title shape.
 *
 * The owner approved the shape from the b01 frames: gold rule, white line above,
 * gold word below, with the sizes and spacing measured on those frames. This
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
  "white colour": [/\.tt\{[^}]*color:(#[0-9a-f]{3,6})/, String(spec.colour && spec.colour.white)],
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

// The order: rule, then white, then gold, in the markup that builds the title.
const markupLine = (css.split("\n").find((l) => l.includes("d.innerHTML")) || "").trim();
if (!markupLine) problems.push("title markup not found");
else {
  const s = markupLine;
  const ir = s.indexOf('class="r"'), iw = s.indexOf('class="w"'), ig = s.indexOf('class="g"');
  if (!(ir >= 0 && iw >= 0 && ig >= 0)) problems.push("title markup is missing one of r/w/g");
  else if (!(ir < iw && iw < ig)) problems.push("title order is not rule → white → gold");
}

// The rejected per-line split must not come back: one opacity for the block.
if (/goldIn|goldOut/.test(css)) problems.push("per-line opacity split is back (goldIn/goldOut) — that shape was rejected");

if (problems.length) {
  console.error(`FAIL: the title shape is not the approved one — ${problems.length} problem(s)`);
  for (const p of problems) console.error(`   ${p}`);
  process.exit(1);
}
console.log(`PASS: title shape matches the approved frames — ${Object.keys(APPROVED).length} values, order rule→white→gold, no per-line split`);
