#!/usr/bin/env node
// Every artifact is bound to one code HEAD C.
//   build  -> docs/closure/GENERATION_BINDING.json
//   check  -> exit 0 only when every live artifact declares C itself and every
//             historical record declares its own generation and why it is historical.
// C is fixed by BASIRA_HEAD so artifacts can be committed after C without
// changing what they say. carried_by is always the real commit that holds the
// bytes: no artifact names its own carrier.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

const ROOT = process.cwd();
const BINDING = "docs/closure/GENERATION_BINDING.json";
const LIVE = [
  "docs/closure/CLOSURE_REGISTRY.json",
  "docs/closure/MERGED_REGISTRY.json",
  "docs/closure/PHASE_COVERAGE.json",
  "docs/reports/STATUS.md",
  "docs/reports/GENERATIONS.md",
  "docs/evidence/index.md",
  "docs/closure/evidence/phase-1/run-manifest.json",
];
const HISTORICAL = [
  { path: "docs/reports/PHASE0_REPORT.md", generation: "4b92bd1ced7a6db83e744c1ec145c78796115966", reason: "frozen: the phase-0 report is certified at the delivery commit and is never regenerated", note: null },
  { path: "docs/closure/evidence/phase-0/run-manifest.json", generation: "4b92bd1ced7a6db83e744c1ec145c78796115966", reason: "frozen: phase 0 is closed and certified at the delivery commit; this manifest is never regenerated", note: null },
  { path: "docs/closure/evidence/phase-2/run-manifest.json", generation: "4b92bd1ced7a6db83e744c1ec145c78796115966", reason: "frozen: phase 2 has not started; the manifest is the one phase 0 was delivered with", note: null },
  { path: "docs/closure/DEFECT_REGISTRY_REVIEWER_b12ae8d.json", generation: "b12ae8d62eb9fc6b6a3d864372082e6be4096dd0", reason: "the reviewer's own defect registry, kept byte for byte", note: "docs/closure/DEFECT_REGISTRY_REVIEWER_b12ae8d.note.md" },
  { path: "docs/closure/VERIFY_REPORT_REVIEWER.md", generation: "b12ae8d62eb9fc6b6a3d864372082e6be4096dd0", reason: "the reviewer's own verification report, kept byte for byte", note: "docs/closure/VERIFY_REPORT_REVIEWER.note.md" },
  { path: "docs/closure/GENERATION_REPORT_REVIEWER.md", generation: "b12ae8d62eb9fc6b6a3d864372082e6be4096dd0", reason: "the reviewer's own generation report, kept byte for byte", note: "docs/closure/GENERATION_REPORT_REVIEWER.note.md" },
  { path: "docs/closure/evidence/reviewer/runlog.json", generation: "b12ae8d62eb9fc6b6a3d864372082e6be4096dd0", reason: "the reviewer's run log, kept byte for byte", note: null },
];
const BANNED = /not committed yet|not yet committed|not committed|uncommitted/i;

const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const isAncestor = (a, b) => { try { execFileSync("git", ["merge-base", "--is-ancestor", a, b], { cwd: ROOT, stdio: "ignore" }); return true; } catch { return false; } };
const blobAt = (c, p) => { try { return execFileSync("git", ["show", `${c}:${p}`], { cwd: ROOT, maxBuffer: 1 << 28 }); } catch { return null; } };
const clean = (p) => { try { execFileSync("git", ["diff-index", "--quiet", "HEAD", "--", p], { cwd: ROOT, stdio: "ignore" }); return true; } catch { return false; } };
const declaredOf = (text) => {
  try { const j = JSON.parse(text); return j.generated_at_head || j.head || j.head_when_generated || null; } catch { /* markdown */ }
  const m = text.match(/HEAD `([0-9a-f]{40})`/) || text.match(/HEAD ([0-9a-f]{40})/);
  return m ? m[1] : null;
};

function build() {
  const C = (process.env.BASIRA_HEAD || git("rev-parse", "HEAD")).trim();
  const HEAD = git("rev-parse", "HEAD");
  const problems = [];
  const artifacts = [];
  for (const path of LIVE) {
    if (!existsSync(`${ROOT}/${path}`)) { problems.push(`${path}: artifact_missing`); continue; }
    const bytes = readFileSync(`${ROOT}/${path}`);
    if (BANNED.test(bytes.toString("utf8"))) problems.push(`${path}: contradiction_not_committed`);
    if (!clean(path)) { problems.push(`${path}: uncommitted_bytes`); continue; }
    const declared = declaredOf(bytes.toString("utf8"));
    if (declared !== C) problems.push(`${path}: declared_head ${String(declared).slice(0, 7)} is not C ${C.slice(0, 7)}`);
    artifacts.push({ path, sha256: sha256(bytes), bytes: bytes.length, declared_head: declared, carried_by: HEAD });
  }
  const historical = [];
  for (const h of HISTORICAL) {
    if (!existsSync(`${ROOT}/${h.path}`)) { problems.push(`${h.path}: artifact_missing`); continue; }
    const bytes = readFileSync(`${ROOT}/${h.path}`);
    if (!clean(h.path)) { problems.push(`${h.path}: uncommitted_bytes`); continue; }
    if (h.note && !existsSync(`${ROOT}/${h.note}`)) problems.push(`${h.path}: note_missing ${h.note}`);
    historical.push({ ...h, sha256: sha256(bytes), bytes: bytes.length, carried_by: HEAD });
  }
  const doc = {
    schema: "generation-binding/2",
    generated_at: new Date().toISOString(),
    code_head: C,
    generated_at_head: C,
    carried_by_note: "carried_by is the commit whose tree holds these exact bytes (HEAD at build, proven by diff-index and blob sha256). No artifact names its own carrier: a value written inside a file names the commit before the one that carries those bytes. The binding's own carrier is recomputed by check.",
    artifacts, historical, problems,
  };
  writeFileSync(`${ROOT}/${BINDING}`, JSON.stringify(doc, null, 2) + "\n");
  console.log(`binding built: C=${C} artifacts=${artifacts.length} historical=${historical.length} problems=${problems.length}`);
  for (const p of problems) console.log("  PROBLEM " + p);
  return problems.length ? 1 : 0;
}

function check(manifestPath) {
  const path = manifestPath || `${ROOT}/${BINDING}`;
  const reasons = [];
  if (!existsSync(path)) { console.log("REFUSED artifact_missing: " + path); return 1; }
  const doc = JSON.parse(readFileSync(path, "utf8"));
  const HEAD = git("rev-parse", "HEAD");
  const C = doc.generated_at_head;
  if (!C) reasons.push("missing_generated_at_head");
  else if (!isAncestor(C, HEAD)) reasons.push(`head_not_ancestor: C ${C.slice(0, 7)} is not in this history`);
  if (doc.code_head && doc.code_head !== C) reasons.push(`code_head_disagrees: ${doc.code_head.slice(0, 7)} vs ${String(C).slice(0, 7)}`);
  if (!Array.isArray(doc.artifacts) || !doc.artifacts.length) reasons.push("no_artifacts");
  for (const a of doc.artifacts || []) {
    const abs = `${ROOT}/${a.path}`;
    if (!existsSync(abs)) { reasons.push(`artifact_missing: ${a.path}`); continue; }
    const bytes = readFileSync(abs);
    if (BANNED.test(bytes.toString("utf8"))) reasons.push(`contradiction_not_committed: ${a.path}`);
    if (a.declared_head !== C) reasons.push(`live_declared_head_mismatch: ${a.path} declares ${String(a.declared_head).slice(0, 7)} not C ${String(C).slice(0, 7)}`);
    if (!a.carried_by) { reasons.push(`carried_by_missing: ${a.path}`); continue; }
    if (!isAncestor(a.carried_by, HEAD)) reasons.push(`carried_by_not_ancestor: ${a.path}`);
    const blob = blobAt(a.carried_by, a.path);
    if (!blob) { reasons.push(`carried_by_missing_file: ${a.path} not in ${a.carried_by.slice(0, 7)}`); continue; }
    if (sha256(blob) !== sha256(bytes)) reasons.push(`bytes_differ: ${a.path} differs from ${a.carried_by.slice(0, 7)}`);
  }
  const hist = doc.historical || [];
  if (!hist.length) reasons.push("no_historical_records");
  for (const h of hist) {
    const abs = `${ROOT}/${h.path}`;
    if (!existsSync(abs)) { reasons.push(`artifact_missing: ${h.path}`); continue; }
    if (!h.generation || !/^[0-9a-f]{40}$/.test(h.generation)) reasons.push(`historical_generation_missing: ${h.path}`);
    else if (!isAncestor(h.generation, HEAD)) reasons.push(`historical_generation_not_in_history: ${h.path}`);
    if (!h.reason) reasons.push(`historical_reason_missing: ${h.path}`);
    if (!h.carried_by) { reasons.push(`carried_by_missing: ${h.path}`); continue; }
    const blob = blobAt(h.carried_by, h.path);
    if (!blob) { reasons.push(`carried_by_missing_file: ${h.path}`); continue; }
    if (sha256(blob) !== sha256(readFileSync(abs))) reasons.push(`bytes_differ: ${h.path}`);
  }
  const selfInHead = (() => { try { execFileSync("git", ["cat-file", "-e", `HEAD:${BINDING}`], { cwd: ROOT, stdio: "ignore" }); return true; } catch { return false; } })();
  console.log(`checked ${path}: C=${C} HEAD=${HEAD.slice(0, 7)} binding in HEAD: ${selfInHead ? "yes" : "no"}`);
  if (reasons.length) { console.log("REFUSED " + reasons.length + " reason(s):"); for (const r of reasons) console.log("  " + r); return 1; }
  console.log(`ACCEPTED: ${(doc.artifacts || []).length} live artifacts declare C, ${hist.length} historical records declare their generation and reason, and every byte is carried by a real commit`);
  return 0;
}

const mode = process.argv[2];
const mi = process.argv.indexOf("--manifest");
const mp = mi > -1 ? process.argv[mi + 1] : null;
if (mode === "build") process.exit(build());
else if (mode === "check") process.exit(check(mp));
else { console.log("usage: generation_binding.mjs build|check [--manifest PATH]"); process.exit(2); }
