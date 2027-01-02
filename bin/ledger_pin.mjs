#!/usr/bin/env node
/* ledger_pin — pins each ledger item's sha256 to the commit that fixed it.
 *
 *   node bin/ledger_pin.mjs
 *
 * A digest that is not tied to a commit drifts: the record said produce.mjs was
 * 82214a9b… (true at 8537aab) while the file at HEAD was 7a9b9258… after a later
 * commit touched it. Each item now carries sha_at_commit {commit, file, sha256},
 * computed with `git show <commit>:<file>`, and bin/closure_record_tests.mjs
 * checks it against that commit rather than against HEAD.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEDGER = path.join(ROOT, "docs", "CLOSURES.json");
const doc = JSON.parse(fs.readFileSync(LEDGER, "utf8"));
const shaAt = (commit, file) => {
  const r = spawnSync("git", ["show", `${commit}:${file}`], { cwd: ROOT, maxBuffer: 1 << 28 });
  if (r.status !== 0) return null;
  return crypto.createHash("sha256").update(r.stdout).digest("hex");
};
let pinned = 0, failed = 0;
for (const it of doc.items || []) {
  if (!it.fix_commit || !(it.files || []).length) continue;
  const file = it.sha_file || it.files[0];
  const sha = shaAt(it.fix_commit, file);
  if (!sha) { console.error(`${it.id}: ${file} is not in ${it.fix_commit}`); failed++; continue; }
  it.sha_at_commit = { commit: it.fix_commit, file, sha256: sha };
  pinned++;
}
fs.writeFileSync(LEDGER, JSON.stringify(doc, null, 1) + "\n");
console.log(`pinned ${pinned} item(s)${failed ? `, ${failed} failed` : ""}`);
process.exit(failed ? 1 : 0);
