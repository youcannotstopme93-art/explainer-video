#!/usr/bin/env node
/* Verify a delivery lock against the commit it names.
 *
 *   node bin/check_delivery_lock.mjs [--lock docs/closure/DELIVERY_LOCK.json]
 *
 * For every artifact in the lock: read the bytes from
 * `git show <delivery_commit>:<path>`, hash them, and compare with the lock.
 * A file missing from that commit, a hash that differs, or a size that differs
 * is a failure: exit 1, naming the file and both values. All matching: exit 0
 * and the count.
 *
 * The working tree is checked too when the file is there: a lock that matches
 * the commit but not what is on disk would describe a delivery nobody has.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";

const ROOT = process.cwd();
const argv = process.argv.slice(2);
const li = argv.indexOf("--lock");
const LOCK = path.resolve(ROOT, li > -1 ? argv[li + 1] : "docs/closure/DELIVERY_LOCK.json");

const git = (...a) => {
  try { return execFileSync("git", a, { cwd: ROOT, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }); }
  catch { return null; }
};
const sha = (b) => createHash("sha256").update(b).digest("hex");

if (!existsSync(LOCK)) { console.log(`REFUSED lock_missing: ${LOCK}`); process.exit(1); }
let doc;
try { doc = JSON.parse(readFileSync(LOCK, "utf8")); }
catch (e) { console.log(`REFUSED lock_unreadable: ${e.message}`); process.exit(1); }

const problems = [];
const commit = doc.delivery_commit;
if (!commit || !/^[0-9a-f]{40}$/.test(commit)) problems.push(`delivery_commit is not a commit sha: ${JSON.stringify(commit)}`);
else if (!git("cat-file", "-e", `${commit}^{commit}`)) problems.push(`delivery_commit is not in this repository: ${commit}`);

const arts = Array.isArray(doc.artifacts) ? doc.artifacts : [];
if (!arts.length) problems.push("no artifacts in the lock");

let checked = 0;
for (const a of arts) {
  const p = a.path;
  if (!p) { problems.push("an artifact has no path"); continue; }
  if (!commit) { problems.push(`${p}: no delivery_commit to read from`); continue; }
  const blob = git("show", `${commit}:${p}`);
  if (!blob) { problems.push(`${p}: missing from ${commit.slice(0, 7)}`); continue; }
  const got = sha(blob);
  if (got !== a.sha256) { problems.push(`${p}: sha256 in git ${got} · in the lock ${a.sha256}`); continue; }
  if (blob.length !== a.bytes) { problems.push(`${p}: bytes in git ${blob.length} · in the lock ${a.bytes}`); continue; }
  const disk = path.join(ROOT, p);
  if (existsSync(disk)) {
    const d = readFileSync(disk);
    if (sha(d) !== a.sha256) { problems.push(`${p}: on disk ${sha(d)} · in the lock ${a.sha256}`); continue; }
  }
  checked++;
}

if (problems.length) {
  console.log(`REFUSED ${problems.length} problem(s) against ${commit ? commit.slice(0, 7) : "no commit"}:`);
  for (const p of problems) console.log("  " + p);
  process.exit(1);
}
console.log(`ACCEPTED: ${checked} artifact(s) match ${commit.slice(0, 7)} and the working tree (${doc.code_head ? "code head " + doc.code_head.slice(0, 7) : "no code head recorded"})`);
process.exit(0);
