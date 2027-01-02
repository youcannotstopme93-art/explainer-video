#!/usr/bin/env node
/* Verify a delivery lock against the commit it certifies.
 *
 *   node bin/check_delivery_lock.mjs [--lock docs/closure/DELIVERY_LOCK.json]
 *
 * The proof is the recomputation, not the file: for every artifact the bytes
 * are read with `git show <delivery_commit>:<path>`, hashed here, and measured
 * here. The values written in the lock are only what those recomputations are
 * compared against. A file missing from that commit, a sha256 that differs, or
 * a size that differs is a failure: exit 1, naming the file and both values.
 * When the file is also on disk, the disk copy is recomputed the same way, so a
 * lock cannot describe bytes nobody has. All matching: exit 0 and the count.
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
const short = (s) => String(s || "").slice(0, 7);

if (!existsSync(LOCK)) { console.log(`REFUSED lock_missing: ${LOCK}`); process.exit(1); }
let doc;
try { doc = JSON.parse(readFileSync(LOCK, "utf8")); }
catch (e) { console.log(`REFUSED lock_unreadable: ${e.message}`); process.exit(1); }

/* The certified state splits in two. FROZEN files belong to a closed phase: any
 * drift from the delivery commit is a failure. LIVE files move with the phase
 * that is running; their drift is printed, not failed, because the certificate
 * itself is still verified from git at the delivery commit. */
const FROZEN = new Set([
  "docs/reports/PHASE0_REPORT.md",
  "docs/closure/evidence/phase-0/run-manifest.json",
  "docs/closure/evidence/phase-0/hashes.sha256",
  "docs/closure/evidence/phase-2/run-manifest.json",
  "docs/closure/evidence/phase-2/hashes.sha256",
]);

const problems = [];
const moved = [];
const commit = doc.delivery_commit;
if (!commit || !/^[0-9a-f]{40}$/.test(commit)) problems.push(`delivery_commit is not a commit sha: ${JSON.stringify(commit)}`);
else if (!git("cat-file", "-e", `${commit}^{commit}`)) problems.push(`delivery_commit is not in this repository: ${commit}`);

const arts = Array.isArray(doc.artifacts) ? doc.artifacts : [];
if (!arts.length) problems.push("no artifacts in the lock");

let matched = 0;
for (const a of arts) {
  const p = a.path;
  if (!p) { problems.push("an artifact has no path"); continue; }
  if (!commit) { problems.push(`${p}: no delivery_commit to read from`); continue; }
  const blob = git("show", `${commit}:${p}`);
  if (!blob) { problems.push(`${p}: missing from ${short(commit)} — git has no such path in that commit`); continue; }
  const gotSha = sha(blob);
  const gotBytes = blob.length;
  let bad = false;
  if (gotSha !== a.sha256) { problems.push(`${p}: sha256 recomputed from git ${gotSha} · recorded in the lock ${a.sha256}`); bad = true; }
  if (gotBytes !== a.bytes) { problems.push(`${p}: bytes recomputed from git ${gotBytes} · recorded in the lock ${a.bytes}`); bad = true; }
  if (bad) continue;
  const disk = path.join(ROOT, p);
  if (existsSync(disk)) {
    const d = readFileSync(disk);
    const dSha = sha(d);
    if (dSha !== a.sha256 || d.length !== a.bytes) {
      if (FROZEN.has(p)) { problems.push(`${p}: FROZEN file moved — working tree ${dSha} (${d.length} B) · delivery commit ${a.sha256} (${a.bytes} B)`); continue; }
      moved.push(p);
    }
  }
  matched++;
}

if (moved.length) console.log(`moved since the delivery commit (LIVE, not a failure): ${moved.join(", ")}`);
if (problems.length) {
  console.log(`REFUSED ${problems.length} problem(s) against delivery commit ${short(commit)}:`);
  for (const p of problems) console.log("  " + p);
  process.exit(1);
}
const roles = Array.isArray(doc.commits) ? doc.commits.map((c) => `${c.key} ${short(c.sha)}`).join(" · ") : "";
console.log(`ACCEPTED: ${matched} artifact(s) recomputed from git at delivery commit ${short(commit)} and from the working tree${roles ? ` (${roles})` : ""}`);
process.exit(0);
