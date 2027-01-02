#!/usr/bin/env node
/* The binding check must refuse contradictions, not describe them. Every case is
 * a real mutation of a real binding run through the real CLI, asserting the exit
 * code and the named reason. A check that never refuses is unproven. */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const ROOT = process.cwd();
const BINDING = `${ROOT}/docs/closure/GENERATION_BINDING.json`;
if (!existsSync(BINDING)) { console.log("FAIL no binding to test against; run build first"); process.exit(1); }
const base = JSON.parse(readFileSync(BINDING, "utf8"));
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
const C = base.generated_at_head;
const fixture = "docs/evidence/GENERATION_BINDING/fixture_contradiction.txt";
const clone = () => JSON.parse(JSON.stringify(base));
const cases = [
  { name: "positive: the real binding is accepted", mutate: (d) => d, expect: 0, token: "ACCEPTED" },
  { name: "negative: no generated_at_head", mutate: (d) => { delete d.generated_at_head; return d; }, expect: 1, token: "missing_generated_at_head" },
  { name: "negative: C is not in this history", mutate: (d) => { d.generated_at_head = "0".repeat(40); return d; }, expect: 1, token: "head_not_ancestor" },
  { name: "negative: a live artifact declares another head", mutate: (d) => { d.artifacts[0].declared_head = "86277e5" + "0".repeat(33); return d; }, expect: 1, token: "live_declared_head_mismatch" },
  { name: "negative: a live artifact says it is not committed", mutate: (d) => { d.artifacts.push({ path: fixture, sha256: "x", declared_head: C, carried_by: head }); return d; }, expect: 1, token: "contradiction_not_committed" },
  { name: "negative: carried_by does not hold the file", mutate: (d) => { d.artifacts.push({ path: "docs/reports/GENERATIONS.md", sha256: "x", declared_head: C, carried_by: "86277e5" + "0".repeat(33) }); return d; }, expect: 1, token: "carried_by" },
  { name: "negative: bytes differ from the carrier", mutate: (d) => { d.artifacts.push({ path: "docs/closure/CLOSURE_REGISTRY.json", sha256: "x", declared_head: C, carried_by: "4d0ba45c858402c4a28c87fb906b1b2a93777253" }); return d; }, expect: 1, token: "bytes_differ" },
  { name: "negative: a historical record with no generation", mutate: (d) => { delete d.historical[0].generation; return d; }, expect: 1, token: "historical_generation_missing" },
  { name: "negative: a historical record with no reason", mutate: (d) => { delete d.historical[0].reason; return d; }, expect: 1, token: "historical_reason_missing" },
  { name: "negative: no live artifacts at all", mutate: (d) => { d.artifacts = []; return d; }, expect: 1, token: "no_artifacts" },
  { name: "negative: an artifact that is not in the tree", mutate: (d) => { d.artifacts[0].path = "docs/closure/DOES_NOT_EXIST.json"; return d; }, expect: 1, token: "artifact_missing" },
];
let fail = 0;
for (const c of cases) {
  const path = "/tmp/binding_case.json";
  writeFileSync(path, JSON.stringify(c.mutate(clone()), null, 1));
  let out = "", code = 0;
  try { out = execFileSync("node", ["bin/generation_binding.mjs", "check", "--manifest", path], { cwd: ROOT, encoding: "utf8" }); }
  catch (e) { out = `${e.stdout || ""}${e.stderr || ""}`; code = e.status ?? 1; }
  const ok = code === c.expect && out.includes(c.token);
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${c.name} — exit ${code} (expected ${c.expect}), reason ${out.includes(c.token) ? "named" : "MISSING"}`);
}
console.log(`\n${cases.length - fail}/${cases.length} generation-binding cases pass`);
process.exit(fail ? 1 : 0);
