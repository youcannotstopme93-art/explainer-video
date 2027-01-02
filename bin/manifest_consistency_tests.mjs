#!/usr/bin/env node
/* manifest_consistency_tests — a report may not name a tree it cannot account for.
 *
 * Owner, 2 Jan 2027: every report and manifest must say which HEAD it was read
 * from, which commit stores it, and — when it names an older HEAD — that it is an
 * older generation. A document that points at a generation it does not declare is
 * refused, and so is one that names a commit that is not in the repository.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const git = (a) => spawnSync("git", a, { cwd: ROOT, encoding: "utf8" });
const HEAD = (git(["rev-parse", "HEAD"]).stdout || "").trim();
const FILES = [
  "docs/reports/PHASE0_REPORT.md", "docs/reports/STATUS.md", "docs/reports/GENERATIONS.md",
  "docs/closure/MERGED_REGISTRY.json", "docs/closure/PHASE_COVERAGE.json", "docs/closure/CLOSURE_REGISTRY.json",
];

export function namedHeads(text) {
  const out = new Set();
  for (const m of text.matchAll(/on HEAD `([0-9a-f]{7,40})`/g)) out.add(m[1]);
  for (const m of text.matchAll(/"head":\s*"([0-9a-f]{7,40})"/g)) out.add(m[1]);
  for (const m of text.matchAll(/"head_when_generated":\s*"([0-9a-f]{7,40})"/g)) out.add(m[1]);
  return [...out];
}

export function headProblems(text, head, isCommit, isAncestor) {
  const out = [];
  for (const h of namedHeads(text)) {
    if (!isCommit(h)) { out.push({ head: h, why: "not a commit in this repository" }); continue; }
    if (h === head) continue;
    if (!isAncestor(h, head)) { out.push({ head: h, why: "not an ancestor of the current HEAD" }); continue; }
    /* an older generation is allowed only when the document says so */
    if (!/older|previous generation|generations|GENERATION_BINDING/i.test(text)) out.push({ head: h, why: "names an older HEAD without declaring it a previous generation" });
  }
  return out;
}

const isMain = process.argv[1] && process.argv[1].endsWith("manifest_consistency_tests.mjs");
if (isMain) {
  let pass = 0, fail = 0;
  const ok = (n, c, e = "") => { if (c) { pass++; console.log(`PASS  ${n}`); } else { fail++; console.log(`FAIL  ${n} ${e}`); } };
  const isCommit = (h) => git(["cat-file", "-e", `${h}^{commit}`]).status === 0;
  const isAncestor = (a, b) => git(["merge-base", "--is-ancestor", a, b]).status === 0;

  let bad = [];
  for (const f of FILES) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    for (const pr of headProblems(fs.readFileSync(p, "utf8"), HEAD, isCommit, isAncestor)) bad.push(`${f}: ${pr.head.slice(0, 7)} — ${pr.why}`);
  }
  ok("no report names a tree it cannot account for", bad.length === 0, bad.join(" · "));

  const forged = `Generated on HEAD \`${"0".repeat(40)}\`.`;
  ok("a HEAD that is not a commit is refused", headProblems(forged, HEAD, isCommit, isAncestor).length === 1,
    JSON.stringify(headProblems(forged, HEAD, isCommit, isAncestor)));

  const older = (git(["rev-parse", "HEAD~3"]).stdout || "").trim();
  const undeclared = `Generated on HEAD \`${older}\`.`;
  ok("an older HEAD with no declaration is refused", headProblems(undeclared, HEAD, isCommit, isAncestor).length === 1,
    JSON.stringify(headProblems(undeclared, HEAD, isCommit, isAncestor)));
  ok("an older HEAD declared as a previous generation passes",
    headProblems(`Generated on HEAD \`${older}\` — a previous generation, see docs/reports/GENERATIONS.md.`, HEAD, isCommit, isAncestor).length === 0);
  ok("the current HEAD passes", headProblems(`Generated on HEAD \`${HEAD}\`.`, HEAD, isCommit, isAncestor).length === 0);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
