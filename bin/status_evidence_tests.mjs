#!/usr/bin/env node
/* status_evidence_tests — the status may not contradict the evidence.
 *
 * Owner, 2 Jan 2027. The check refuses, with a non-zero exit:
 *   · a CLOSED item whose evidence says UNVERIFIED, PARTIAL or MISSING;
 *   · a CLOSED_DOC or CLOSED_CODE_ONLY item counted in the closed count;
 *   · an item with no run log tied to a HEAD and a SHA;
 *   · an owner decision (a D-* id in the registry) counted as a defect.
 *
 * It runs at delivery, beside closure_record_tests, so a ledger that flatters
 * itself cannot be delivered.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEDGER = path.join(ROOT, "docs", "CLOSURES.json");
const EVIDENCE = path.join(ROOT, "docs", "evidence");
const REGISTRY = path.join(ROOT, "docs", "closure", "DEFECT_REGISTRY_REVIEWER_b12ae8d.json");
const BAD_EVIDENCE = /UNVERIFIED|PARTIAL|MISSING/;

export function statusProblems(doc, { hasLog = () => false, registry = null } = {}) {
  const out = [];
  const items = (doc && doc.items) || [];
  for (const it of items) {
    const id = it.id || "-";
    /* only the fields that record a RESULT are read here: a test's description may
     * legitimately contain the word UNVERIFIED ("an unrecorded request is
     * UNVERIFIED"), and reading that as a failed evidence is the same kind of
     * false claim in the other direction */
    const ev = `${it.measured_note || ""} ${it.not_proven_why || ""}`;
    if (it.status === "CLOSED") {
      /* a closure whose own words say it was not verified is a contradiction */
      if (BAD_EVIDENCE.test(ev)) out.push({ id, why: "CLOSED while its evidence says UNVERIFIED, PARTIAL or MISSING" });
      /* a closure needs a run log for both sides */
      if (!hasLog(id, "before") || !hasLog(id, "after")) out.push({ id, why: "CLOSED with no run log for before and after" });
      if (!it.sha_at_commit || !it.sha_at_commit.commit) out.push({ id, why: "CLOSED with no sha_at_commit tying it to a commit" });
    }
    if ((it.status === "CLOSED_CODE_ONLY" || it.status === "CLOSED_DOC") && it.counted_closed === true) {
      out.push({ id, why: `${it.status} counted in the closed count` });
    }
  }
  /* an owner decision is not a defect: a D-* decision row must never be counted */
  if (registry && Array.isArray(registry.groups)) {
    for (const g of registry.groups) {
      for (const d of g.items || []) {
        const isDecision = /^D-\d+/.test(d.id) && /decision/i.test(`${d.source || ""} ${d.title || ""} ${g.name || ""}`);
        if (isDecision && d.status === "CLOSED") out.push({ id: d.id, why: "an owner decision counted as a closed defect" });
      }
    }
  }
  return out;
}

/* the closed count, stated once and used by the reports */
export function counts(items) {
  const n = (st) => items.filter((i) => i.status === st).length;
  return {
    closed: n("CLOSED"),
    closed_code_only: n("CLOSED_CODE_ONLY"),
    closed_doc: n("CLOSED_DOC"),
    reopened: n("REOPENED"),
    open: n("OPEN"),
    closed_count_excludes: ["CLOSED_CODE_ONLY", "CLOSED_DOC", "REOPENED", "OPEN"],
  };
}

const isMain = process.argv[1] && process.argv[1].endsWith("status_evidence_tests.mjs");
if (isMain) {
  let pass = 0, fail = 0;
  const ok = (n, c, e = "") => { if (c) { pass++; console.log(`PASS  ${n}`); } else { fail++; console.log(`FAIL  ${n} ${e}`); } };
  const doc = JSON.parse(fs.readFileSync(LEDGER, "utf8"));
  const hasLog = (id, when) => fs.existsSync(path.join(EVIDENCE, id, `${when}.log`));
  const reg = fs.existsSync(REGISTRY) ? JSON.parse(fs.readFileSync(REGISTRY, "utf8")) : null;

  const shipped = statusProblems(doc, { hasLog, registry: reg });
  ok("no item's status contradicts its evidence", shipped.length === 0, shipped.map((p) => `${p.id}: ${p.why}`).join(" · "));

  const base = { items: [{ id: "X", status: "CLOSED", positive_test: "passes", negative_test: "fails", adversarial_test: "forgery refused",
    impact_review: "none", sha_at_commit: { commit: "abc1234", file: "f", sha256: "a".repeat(64) } }] };
  const hasBoth = () => true;
  ok("a clean closure passes", statusProblems(base, { hasLog: hasBoth }).length === 0, JSON.stringify(statusProblems(base, { hasLog: hasBoth })));

  const unverified = JSON.parse(JSON.stringify(base));
  unverified.items[0].measured_note = "the tamper was UNVERIFIED";
  ok("a CLOSED item whose evidence says UNVERIFIED is refused", statusProblems(unverified, { hasLog: hasBoth }).length === 1,
    JSON.stringify(statusProblems(unverified, { hasLog: hasBoth })));

  const noLog = JSON.parse(JSON.stringify(base));
  ok("a CLOSED item with no run log is refused", statusProblems(noLog, { hasLog: () => false }).length === 1,
    JSON.stringify(statusProblems(noLog, { hasLog: () => false })));

  const codeOnly = { items: [{ id: "Y", status: "CLOSED_CODE_ONLY", counted_closed: true }] };
  ok("a CLOSED_CODE_ONLY item counted as closed is refused", statusProblems(codeOnly, { hasLog: hasBoth }).length === 1);

  const decision = { items: [] };
  const reg2 = { groups: [{ name: "the D-* ids in docs", items: [{ id: "D-001", title: "owner decision", source: "docs/DECISIONS.md decision", status: "CLOSED" }] }] };
  ok("an owner decision counted as a closed defect is refused", statusProblems(decision, { hasLog: hasBoth, registry: reg2 }).length === 1);

  const c = counts(doc.items);
  ok("the closed count does not include code-only, doc-only, reopened or open", c.closed === doc.items.filter((i) => i.status === "CLOSED").length,
    JSON.stringify(c));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
