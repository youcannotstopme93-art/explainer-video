#!/usr/bin/env node
/* Rule parity between the constitution and the gate's code.
 *
 * The owner's rule (2026-12-30): no constitution may say one thing while the code
 * does another. Two directions are checked:
 *   - every rule that names a check must have that check in CHECKS;
 *   - every check in CHECKS must be named by a rule.
 * A human rule carries no check by design: its verdict is PENDING_REVIEW.
 *
 *   node bin/rule_parity.mjs [--constitution FILE] [--strict]
 *
 * Without --strict an orphan check is reported and the exit code stays 0; with
 * --strict it fails, which is how it would sit inside the gate.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS } from "./constitution_v2.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const strict = args.includes("--strict");
const file = path.resolve(arg("--constitution", path.join(here, "..", "config", "constitution.json")));
const doc = JSON.parse(fs.readFileSync(file, "utf8"));
const rules = doc.rules || [];
const code = Object.keys(CHECKS).filter((k) => k.startsWith("check_"));

const named = new Map();
for (const r of rules) if (r.check) named.set(r.check, (named.get(r.check) || []).concat(r.id));

const missing = [];
for (const r of rules) {
  if (!r.check) {
    if (r.type !== "human") missing.push({ id: r.id, check: null, why: "no check and not a human rule" });
    continue;
  }
  if (!code.includes(r.check)) missing.push({ id: r.id, check: r.check, why: "check not implemented in CHECKS" });
}
const orphans = code.filter((c) => !named.has(c));
const human = rules.filter((r) => !r.check && r.type === "human").map((r) => r.id);

console.log(`constitution      : ${path.relative(process.cwd(), file)} · version ${doc.version || "?"}`);
console.log(`rules             : ${rules.length}`);
console.log(`  with a check    : ${rules.length - human.length - missing.filter((m) => !m.check).length}`);
console.log(`  human (no check): ${human.length}${human.length ? " — " + human.join(", ") : ""}`);
console.log(`checks in code    : ${code.length}`);
console.log("");
console.log(`rules without an implementation : ${missing.length}`);
for (const m of missing) console.log(`  ${m.id} → ${m.check || "(none)"} — ${m.why}`);
console.log(`checks without a rule           : ${orphans.length}`);
for (const o of orphans) console.log(`  ${o}`);
const bad = missing.length + (strict ? orphans.length : 0);
console.log("");
console.log(bad ? `PARITY: FAIL (${bad})` : `PARITY: PASS${orphans.length ? ` (with ${orphans.length} unreferenced check${orphans.length > 1 ? "s" : ""})` : ""}`);
process.exit(bad ? 1 : 0);
