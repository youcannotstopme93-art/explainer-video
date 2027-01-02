#!/usr/bin/env node
/* rules_basis_tests — a rule may not claim to be measured unless a named piece of
 * code measures it.
 *
 * Independent review, 2 Jan 2027: docs/EPISODE_ONLY_RULES.json said SAFE_AREA_10
 * and NO_LINE_CROSSES_SPEECH were "wired", and neither rule existed anywhere but
 * in the constitution's type table and its EXPECTED_MANDATORY list. A document
 * that says "wired" with no wire behind it is a claim dressed as evidence, and
 * the gate reads that document.
 *
 * The rule this test enforces: basis "wired" is allowed only when the rule names
 * `wired_by: {file, symbol}` — a real file, not the constitution table, that
 * contains the symbol. Anything else is "declared only", which says exactly what
 * it is.
 *
 * Positive: the shipped register has no false "wired".
 * Negative: a rule that claims wired with no wired_by is refused.
 * Adversarial: a wired_by pointing at the constitution table, or at a file that
 * does not exist, or at a file with no such symbol, is refused.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const REGISTER = path.join(ROOT, "docs", "EPISODE_ONLY_RULES.json");
const BASES = ["episode", "pixels", "wired", "declared only"];

export function wiredProblems(doc, readFile) {
  const out = [];
  const rules = (doc && doc.rules) || {};
  for (const [id, v] of Object.entries(rules)) {
    const basis = v && v.basis;
    if (!BASES.includes(basis)) { out.push({ id, why: `unknown basis "${basis}" — one of ${BASES.join(", ")}` }); continue; }
    if (basis !== "wired") continue;
    const wb = v.wired_by;
    if (!wb || !wb.file || !wb.symbol) { out.push({ id, why: "claims wired but names no wired_by {file, symbol}" }); continue; }
    if (/(^|\/)constitution(_v2)?\.mjs$/.test(wb.file)) { out.push({ id, why: "wired_by points at the constitution table, which measures nothing" }); continue; }
    const text = readFile(wb.file);
    if (text == null) { out.push({ id, why: `wired_by file ${wb.file} does not exist` }); continue; }
    if (!text.includes(wb.symbol)) out.push({ id, why: `${wb.file} contains no ${wb.symbol}` });
  }
  return out;
}

const isMain = process.argv[1] && process.argv[1].endsWith("rules_basis_tests.mjs");
if (isMain) {
  let pass = 0, fail = 0;
  const ok = (n, c, e = "") => { if (c) { pass++; console.log(`PASS  ${n}`); } else { fail++; console.log(`FAIL  ${n} ${e}`); } };
  const read = (f) => { try { return fs.readFileSync(path.join(ROOT, f), "utf8"); } catch { return null; } };

  const doc = JSON.parse(fs.readFileSync(REGISTER, "utf8"));
  const shipped = wiredProblems(doc, read);
  ok("no rule claims to be wired without a wire behind it", shipped.length === 0,
    shipped.map((p) => `${p.id}: ${p.why}`).join(" · "));

  const wiredNow = Object.entries(doc.rules).filter(([, v]) => v.basis === "wired").map(([k]) => k);
  ok("every wired rule names the file and symbol that measures it",
    wiredNow.every((id) => { const wb = doc.rules[id].wired_by; return wb && read(wb.file)?.includes(wb.symbol); }),
    wiredNow.join(","));

  /* negative: the exact defect the review found — a rule labelled wired, no wire */
  const negative = { rules: { SAFE_AREA_10: { basis: "wired", why: "the rule measures the ink on the film" } } };
  ok("a rule labelled wired with no wired_by is refused", wiredProblems(negative, read).length === 1,
    JSON.stringify(wiredProblems(negative, read)));

  /* adversarial 1: point wired_by at the constitution's own table */
  const adv1 = { rules: { X: { basis: "wired", wired_by: { file: "bin/constitution_v2.mjs", symbol: "X" } } } };
  ok("wired_by pointing at the constitution table is refused", wiredProblems(adv1, read).length === 1,
    JSON.stringify(wiredProblems(adv1, read)));

  /* adversarial 2: point wired_by at a file that does not exist */
  const adv2 = { rules: { X: { basis: "wired", wired_by: { file: "bin/does_not_exist.mjs", symbol: "X" } } } };
  ok("wired_by naming a missing file is refused", wiredProblems(adv2, read).length === 1,
    JSON.stringify(wiredProblems(adv2, read)));

  /* adversarial 3: a real file that does not contain the symbol */
  const adv3 = { rules: { X: { basis: "wired", wired_by: { file: "bin/produce.mjs", symbol: "thisSymbolIsNotInThatFile" } } } };
  ok("wired_by naming a real file without the symbol is refused", wiredProblems(adv3, read).length === 1,
    JSON.stringify(wiredProblems(adv3, read)));

  /* positive control: a properly wired rule passes */
  const good = { rules: { X: { basis: "wired", wired_by: { file: "bin/produce.mjs", symbol: "stageLogDoc" } } } };
  ok("a wired rule that names a real symbol passes", wiredProblems(good, read).length === 0,
    JSON.stringify(wiredProblems(good, read)));

  ok("an unknown basis is refused", wiredProblems({ rules: { X: { basis: "probably fine" } } }, read).length === 1);
  ok("the register still carries its rules", Object.keys(doc.rules).length >= 40, String(Object.keys(doc.rules).length));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
