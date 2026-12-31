#!/usr/bin/env node
/* constitution_tests — the rule file's own integrity, and the corrections the
 * owner made on 2026-12-31.
 *   node bin/constitution_tests.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { constitutionIntegrity, CHECKS } from "./constitution_v2.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log(`RED  ${n}${e ? " :: " + e : ""}`); } };

const file = path.join(ROOT, "config", "constitution.json");
const doc = JSON.parse(fs.readFileSync(file, "utf8"));
const integ = constitutionIntegrity(file, doc);
ok("the constitution passes its own integrity check", (integ.problems || []).length === 0, (integ.problems || []).slice(0, 3).join(" | "));

const ids = new Set(doc.rules.map((r) => r.id));
for (const id of ["GRAPHIC_MOTION_NO_STUTTER", "MASTER_AUDIO_320K", "ILLUSTRATION_REQUIRED"]) {
  ok(`${id} is in the rule file`, ids.has(id));
  const rule = doc.rules.find((r) => r.id === id);
  ok(`${id} is wired to a check that exists`, Boolean(rule && rule.check && typeof CHECKS[rule.check] === "function"), rule && rule.check);
}

/* zero illustrations is a FAIL, never a PASS */
const r0 = await CHECKS.check_illustration_required({ ep: { blocks: [{ id: "b01", elements: [] }] } });
ok("an episode with no illustration FAILs", r0.result === "FAIL", r0.detail);
const r1 = await CHECKS.check_illustration_required({ ep: { blocks: [{ id: "b01", elements: [{ type: "illustration", data: {} }] }] } });
ok("an illustration with nothing to draw FAILs", r1.result === "FAIL", r1.detail);
const r2 = await CHECKS.check_illustration_required({ ep: { blocks: [{ id: "b01", elements: [{ type: "illustration", data: { shapes: [{ kind: "text", x: 1, y: 1, text: "x" }] } }] }] } });
ok("a drawn illustration PASSes", r2.result === "PASS", r2.detail);

const stutter = doc.rules.find((r) => r.id === "GRAPHIC_MOTION_NO_STUTTER");
ok("the stutter rule is mandatory and wired", Boolean(stutter) && stutter.type === "mandatory" && stutter.check === "check_graphic_motion_no_stutter");

console.log(JSON.stringify({ pass, fail }));
process.exit(fail ? 1 : 0);
