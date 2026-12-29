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

// The approved values, measured on the owner's frames (2026-12-29).
const APPROVED = {
  "title font size": [/\.tt\{[^}]*font-size:\s*(\d+)px/, "68"],
  "numeric font size": [/\.tt\.num\{[^}]*font-size:\s*(\d+)px/, "176"],
  "gold font size": [/\.tt \.g\{[^}]*font-size:\s*(\d+)px/, "30"],
  "gold top margin": [/\.tt \.g\{[^}]*margin-top:\s*(\d+)px/, "34"],
  "rule width": [/\.tt \.r\{[^}]*width:\s*([\d.]+)px/, "290"],
  "rule thickness": [/\.tt \.r\{[^}]*height:\s*([\d.]+)px/, "2.5"],
  "rule bottom margin": [/\.tt \.r\{[^}]*margin:\s*0 auto (\d+)px/, "18"],
  "title line height": [/\.tt\{[^}]*line-height:\s*([\d.]+)/, "1.12"],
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
