#!/usr/bin/env node
// Bind every closure artifact to the commit that carries its exact bytes.
// build  -> docs/closure/GENERATION_BINDING.json   (refuses to bind uncommitted bytes)
// check  -> exit 0 only when no artifact contradicts its own commit status
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

const ROOT = process.cwd();
const BINDING = "docs/closure/GENERATION_BINDING.json";
const ARTIFACTS = [
  "docs/closure/CLOSURE_REGISTRY.json",
  "docs/closure/DEFECT_REGISTRY.json",
  "docs/closure/MERGED_REGISTRY.json",
  "docs/closure/PHASE_COVERAGE.json",
  "docs/closure/PHASE_0_REPORT.md",
  "docs/closure/VERIFY_REPORT.md",
  "docs/closure/GENERATION_REPORT.md",
  "docs/closure/evidence/reviewer/runlog.json",
  "docs/reports/PHASE0_REPORT.md",
  "docs/reports/GENERATIONS.md",
  "docs/reports/STATUS.md",
  "docs/evidence/index.md",
];
const HISTORICAL = {
  "docs/closure/DEFECT_REGISTRY.json": "reviewer v6 registry; row data untouched, annotations only",
  "docs/closure/GENERATION_REPORT.md": "reviewer generation report",
  "docs/closure/VERIFY_REPORT.md": "reviewer verification report",
  "docs/closure/evidence/reviewer/runlog.json": "verbatim reviewer run log",
};
const BANNED = /not committed yet|not yet committed|not committed|uncommitted/i;

const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const isAncestor = (a, b) => {
  try { execFileSync("git", ["merge-base", "--is-ancestor", a, b], { cwd: ROOT, stdio: "ignore" }); return true; }
  catch { return false; }
};
const blobAt = (commit, path) => {
  try { return execFileSync("git", ["show", `${commit}:${path}`], { cwd: ROOT, maxBuffer: 1 << 28 }); }
  catch { return null; }
};

function build() {
  const head = git("rev-parse", "HEAD");
  const rows = [];
  const problems = [];
  for (const path of ARTIFACTS) {
    if (!existsSync(`${ROOT}/${path}`)) { problems.push(`${path}: artifact_missing`); continue; }
    const bytes = readFileSync(`${ROOT}/${path}`);
    const digest = sha256(bytes);
    const text = bytes.toString("utf8");
    if (BANNED.test(text)) problems.push(`${path}: contradiction_not_committed`);
    const carried = head;
    const clean = (() => { try { execFileSync("git", ["diff-index", "--quiet", "HEAD", "--", path], { cwd: ROOT, stdio: "ignore" }); return true; } catch { return false; } })();
    const blob = blobAt(carried, path);
    if (!blob) { problems.push(`${path}: carried_by_missing_file`); continue; }
    if (!clean) { problems.push(`${path}: uncommitted_bytes (working tree differs from HEAD)`); continue; }
    if (sha256(blob) !== digest) { problems.push(`${path}: bytes_differ (tree bytes are not in ${carried.slice(0,7)})`); continue; }
    const declared = (() => { try { const j = JSON.parse(text); return j.generated_at_head || j.head || null; } catch { return null; } })();
    rows.push({ path, sha256: digest, bytes: bytes.length, carried_by: carried, declared_head: declared, historical: HISTORICAL[path] || false });
  }
  const doc = {
    schema: "generation-binding/1",
    generated_at: new Date().toISOString(),
    generated_at_head: head,
    code_commit_tested: head,
    carried_by_note: "carried_by is the commit whose tree holds these exact bytes (HEAD at build, proven by diff-index and blob sha256). No artifact names its own carrier: any value written inside a file names the commit before the one that carries those bytes. The binding file's own carrier is recomputed by check, never self-claimed.",
    artifacts: rows,
    problems,
  };
  writeFileSync(`${ROOT}/${BINDING}`, JSON.stringify(doc, null, 2) + "\n");
  console.log(`binding built at ${head}: ${rows.length} artifacts, ${problems.length} problems`);
  for (const p of problems) console.log("  PROBLEM " + p);
  return problems.length ? 1 : 0;
}

function check(manifestPath) {
  const path = manifestPath || `${ROOT}/${BINDING}`;
  const reasons = [];
  if (!existsSync(path)) { console.log("REFUSED artifact_missing: " + path); return 1; }
  const doc = JSON.parse(readFileSync(path, "utf8"));
  const head = git("rev-parse", "HEAD");
  if (!doc.generated_at_head) reasons.push("missing_generated_at_head");
  else if (!isAncestor(doc.generated_at_head, head)) reasons.push(`head_not_ancestor: ${doc.generated_at_head.slice(0,7)} is not an ancestor of HEAD ${head.slice(0,7)}`);
  if (!Array.isArray(doc.artifacts) || doc.artifacts.length === 0) reasons.push("no_artifacts");
  for (const a of doc.artifacts || []) {
    const abs = `${ROOT}/${a.path}`;
    if (!existsSync(abs)) { reasons.push(`artifact_missing: ${a.path}`); continue; }
    const bytes = readFileSync(abs);
    if (BANNED.test(bytes.toString("utf8"))) reasons.push(`contradiction_not_committed: ${a.path}`);
    if (!a.carried_by) { reasons.push(`carried_by_missing: ${a.path}`); continue; }
    if (!isAncestor(a.carried_by, head)) { reasons.push(`carried_by_not_ancestor: ${a.path} carrier ${a.carried_by.slice(0,7)} is not an ancestor of HEAD`); }
    const blob = blobAt(a.carried_by, a.path);
    if (!blob) { reasons.push(`carried_by_missing_file: ${a.path} not in ${a.carried_by.slice(0,7)}`); continue; }
    if (sha256(blob) !== sha256(bytes)) reasons.push(`bytes_differ: ${a.path} tree bytes differ from ${a.carried_by.slice(0,7)}`);
    if (a.declared_head && !isAncestor(a.declared_head, head)) {
      reasons.push(`declared_head_not_ancestor: ${a.path} claims generation ${a.declared_head.slice(0,7)}, which is not in this history`);
    }
    if (!("declared_head" in a)) {
      reasons.push(`older_generation_undeclared: ${a.path} has no declared generation in the binding`);
    }
  }
  const selfClean = (() => { try { execFileSync("git", ["cat-file", "-e", `HEAD:${BINDING}`], { cwd: ROOT, stdio: "ignore" }); return true; } catch { return false; } })();
  console.log(`checked ${path} against HEAD ${head.slice(0,7)}; binding bytes in HEAD: ${selfClean ? "yes" : "no"}`);
  if (reasons.length) { console.log("REFUSED " + reasons.length + " reason(s):"); for (const r of reasons) console.log("  " + r); return 1; }
  console.log("ACCEPTED: every artifact's bytes are carried by a real commit and no file claims it is uncommitted");
  return 0;
}

const mode = process.argv[2];
const mi = process.argv.indexOf("--manifest");
const mp = mi > -1 ? process.argv[mi + 1] : null;
if (mode === "build") process.exit(build());
else if (mode === "check") process.exit(check(mp));
else { console.log("usage: generation_binding.mjs build|check [--manifest PATH]"); process.exit(2); }
