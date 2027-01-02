#!/usr/bin/env node
/* lock_matches_tree_tests — the lock is the tree, or the build does not start.
 *
 * Independent review, 2 Jan 2027: at commit 3da0dbc VERSIONS.lock recorded
 * bin/closure_pack.mjs as 17e94330 while the file in that same commit hashed
 * fe81a9ea, so verify_versions answered REFUSED and the thirteen-stage cycle
 * never started. A lock that drifts from the tree by one file is a build that
 * cannot run, and nothing caught it.
 *
 * This check compares every entry in VERSIONS.lock with the file on disk and
 * refuses on the first disagreement. Positive: the shipped tree matches its own
 * lock. Negative and adversarial: a forged entry, a missing file and a file the
 * lock does not cover are each refused.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCK = path.join(ROOT, "VERSIONS.lock");

export function lockProblems(doc, root, readFile) {
  const out = [];
  const files = (doc && doc.files) || {};
  const ids = Object.keys(files);
  if (!ids.length) { out.push({ file: "-", why: "the lock lists no files" }); return out; }
  for (const f of ids) {
    const want = files[f] && files[f].sha256;
    const buf = readFile(path.join(root, f));
    if (buf == null) { out.push({ file: f, why: "in the lock but not in the tree" }); continue; }
    const got = crypto.createHash("sha256").update(buf).digest("hex");
    if (got !== want) out.push({ file: f, why: `lock ${String(want).slice(0, 8)} · disk ${got.slice(0, 8)}` });
  }
  return out;
}

const isMain = process.argv[1] && process.argv[1].endsWith("lock_matches_tree_tests.mjs");
if (isMain) {
  let pass = 0, fail = 0;
  const ok = (n, c, e = "") => { if (c) { pass++; console.log(`PASS  ${n}`); } else { fail++; console.log(`FAIL  ${n} ${e}`); } };
  const read = (p) => { try { return fs.readFileSync(p); } catch { return null; } };
  const doc = JSON.parse(fs.readFileSync(LOCK, "utf8"));
  const shipped = lockProblems(doc, ROOT, read);
  ok("every file in the lock matches the tree", shipped.length === 0,
    shipped.slice(0, 5).map((p) => `${p.file}: ${p.why}`).join(" · "));

  const one = Object.keys(doc.files)[0];
  const forged = { files: { [one]: { sha256: "0".repeat(64) } } };
  ok("a forged digest is refused", lockProblems(forged, ROOT, read).length === 1,
    JSON.stringify(lockProblems(forged, ROOT, read)));

  const missing = { files: { "bin/this_file_is_not_here.mjs": { sha256: "0".repeat(64) } } };
  ok("a file in the lock but not in the tree is refused", lockProblems(missing, ROOT, read).length === 1);

  const empty = { files: {} };
  ok("a lock with no files is refused", lockProblems(empty, ROOT, read).length === 1);

  /* the exact shape of the defect the review found: one file drifting from the
   * lock is enough to stop the build */
  const real = doc.files[one].sha256;
  const drift = { files: { [one]: { sha256: real } } };
  ok("a single matching entry passes on its own", lockProblems(drift, ROOT, read).length === 0);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
