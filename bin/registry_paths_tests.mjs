#!/usr/bin/env node
/* registry_paths_tests — every evidence path the registry names exists in the tree.
 *
 * Owner, 2 Jan 2027: the registry pointed at docs/closure/evidence/reviewer/runlog.json
 * and that path was not in the branch, so an outside reviewer hit a 404. A
 * reference to a file is a promise that the file is there; this check keeps it.
 *
 * It walks every string in the registry, takes the ones that look like repository
 * paths, and refuses when one is missing — naming it.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REG = path.join(ROOT, "docs", "closure", "DEFECT_REGISTRY_REVIEWER_b12ae8d.json");

export function pathsIn(node, out = new Set()) {
  if (typeof node === "string") {
    for (const m of node.matchAll(/(?:^|[\s(`"'])((?:docs|bin|engine|config|projects|assets)\/[A-Za-z0-9._\-\/]+)/g)) out.add(m[1].replace(/[.,;:)]+$/, ""));
  } else if (Array.isArray(node)) for (const x of node) pathsIn(x, out);
  else if (node && typeof node === "object") for (const v of Object.values(node)) pathsIn(v, out);
  return out;
}

/* the question is whether the path is in the COMMITTED tree, not on this disk:
 * .gitignore carries *.log, so every evidence log was present locally and absent
 * from the branch — the reviewer's 404s (2 Jan 2027) */
const inHead = (root, p) => spawnSync("git", ["cat-file", "-e", `HEAD:${p}`], { cwd: root }).status === 0;

export function missingPaths(doc, root, exists = (p) => fs.existsSync(p)) {
  return [...pathsIn(doc)].filter((p) => !exists(path.join(root, p))).sort();
}

const isMain = process.argv[1] && process.argv[1].endsWith("registry_paths_tests.mjs");
if (isMain) {
  let pass = 0, fail = 0;
  const ok = (n, c, e = "") => { if (c) { pass++; console.log(`PASS  ${n}`); } else { fail++; console.log(`FAIL  ${n} ${e}`); } };
  const doc = JSON.parse(fs.readFileSync(REG, "utf8"));
  const missing = missingPaths(doc, ROOT, (abs) => inHead(ROOT, path.relative(ROOT, abs)));
  ok("every evidence path the registry names exists in the committed tree", missing.length === 0, missing.join(" · "));
  const all = [...pathsIn(doc)];
  ok("the registry names at least one path", all.length > 0, String(all.length));
  ok("the reviewer's run log is in the committed tree",
    inHead(ROOT, "docs/closure/evidence/reviewer/runlog.json"));
  /* negative and adversarial */
  const fake = { groups: [{ items: [{ evidence: "docs/closure/does-not-exist.json" }] }] };
  ok("a missing path is refused and named", missingPaths(fake, ROOT).length === 1, JSON.stringify(missingPaths(fake, ROOT)));
  const deep = { a: [{ b: ["see docs/reports/STATUS.md and bin/produce.mjs"] }] };
  ok("paths inside prose are found", pathsIn(deep).size === 2, JSON.stringify([...pathsIn(deep)]));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
