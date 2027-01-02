#!/usr/bin/env node
/* phase0_inventory — the phase 0 records, grounded in the commits before phase 1.
 *
 * The phase 0 item list is not recorded in this repository as a list. What is
 * recorded is the work: the commits. This script takes every commit before the
 * oldest phase 1 fix and writes one record each, status UNVERIFIED: the code is
 * there and nothing has measured it before and after. A commit is not a closure.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEDGER = path.join(ROOT, "docs", "CLOSURES.json");
const git = (a) => spawnSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
const doc = JSON.parse(fs.readFileSync(LEDGER, "utf8"));
const have = new Set(doc.items.map((i) => i.id));

const count = (sha) => Number((git(["rev-list", "--count", sha]).stdout || "0").trim());
const p1 = doc.items.filter((i) => i.phase === "1" && i.fix_commit).map((i) => ({ id: i.id, sha: i.fix_commit, n: count(i.fix_commit) }));
if (!p1.length) { console.error("no phase 1 commits to bound phase 0"); process.exit(2); }
const bound = p1.sort((a, b) => a.n - b.n)[0];
const list = (git(["rev-list", "--reverse", `HEAD`]).stdout || "").trim().split("\n").filter(Boolean).slice(0, bound.n - 1);
let added = 0;
for (const sha of list) {
  const id = `P0-${sha.slice(0, 7)}`;
  if (have.has(id)) continue;
  const subject = (git(["log", "-1", "--format=%s", sha]).stdout || "").trim();
  const files = (git(["show", "--name-only", "--format=", sha]).stdout || "").trim().split("\n").filter(Boolean);
  const code = files.find((f) => /^(bin|engine)\//.test(f) && !/tests?\.mjs$/.test(f)) || files[0] || "";
  const shaAt = code ? crypto.createHash("sha256").update(git(["show", `${sha}:${code}`]).stdout).digest("hex") : "";
  doc.items.push({
    id, status: "OPEN", phase: "0", title: subject,
    root_cause: `${subject} — the commit as it stands; the defect it answers is not restated here because the phase 0 item list is not in the tree`,
    fix_commit: sha.slice(0, 7), files: files.slice(0, 6), sha_file: code, sha256: shaAt,
    sha_at_commit: { commit: sha.slice(0, 7), file: code, sha256: shaAt },
    next_step: `UNVERIFIED: needs a before/after pair (git archive ${sha.slice(0, 7)}^ and the same suite on ${sha.slice(0, 7)}); until those two logs exist this item is open`,
  });
  added++;
}
fs.writeFileSync(LEDGER, JSON.stringify(doc, null, 1) + "\n");
console.log(`phase 0: ${added} record(s) added, bounded by ${bound.id} @ ${bound.sha}`);
