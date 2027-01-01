#!/usr/bin/env node
/* protocol_audit — the linter behind OP-2, OP-4 and OP-5.
 *
 *   node bin/protocol_audit.mjs <claims.json|-> [--json]
 *
 * A report is a claim record (docs/OPERATING_PROTOCOL.md § سجل الادعاءات). This
 * reads it and fails on the four ways a claim can be unsupported:
 *
 *   CLAIM_WITHOUT_EVIDENCE     a test/review/execution/measurement/render with no
 *                              command, no exit code or no evidence behind it
 *   DECISION_WITHOUT_REFERENCE an owner decision with no message id, commit, file:line
 *                              or doc anchor — a bare date is agent judgement
 *   TRANSFERRED_AS_FACT        a fact from an agent, tool, file or earlier session with
 *                              no specific source
 *   INVENTED_EXPLANATION       an explanation with no basis
 *   ASK_WITHOUT_SEARCH         a question that does not say where it looked
 *   ASK_FOR_DOCUMENTED         a question whose answer is already in the repository
 *   GAP_WITHOUT_SEARCH         a recorded gap that does not say where it looked
 *                              (a gap is honest; a gap with no search is a shrug)
 *   UNKNOWN_KIND               anything else — there is no back door
 *
 * Exit 0 clean, 1 violations, 2 usage. Nothing here touches a film or a master.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CODES = [
  "CLAIM_WITHOUT_EVIDENCE",
  "DECISION_WITHOUT_REFERENCE",
  "TRANSFERRED_AS_FACT",
  "INVENTED_EXPLANATION",
  "ASK_WITHOUT_SEARCH",
  "ASK_FOR_DOCUMENTED",
  "GAP_WITHOUT_SEARCH",
  "UNKNOWN_KIND",
  "MALFORMED_ITEM",
  "MALFORMED_RECORD",
];

const EVIDENCE_KINDS = new Set(["test", "review", "execution", "measurement", "render"]);
const TRANSFERRED_ORIGINS = new Set(["agent", "tool", "file", "session"]);
const REFERENCE = /^(message:\d+|commit:[0-9a-f]{7,40}|file:[^\s:]+:\d+|doc:[^\s#]+#\S+|sha256:[0-9a-f]{64}|run:\S.*exit=-?\d+)$/;

const str = (v) => (typeof v === "string" ? v.trim() : "");
export const isReference = (v) => REFERENCE.test(str(v));

export function auditClaims(record) {
  const items = record && Array.isArray(record.items) ? record.items : null;
  if (!items) return { violations: [{ code: "MALFORMED_RECORD", item: null, detail: "record has no items[] array" }], checked: 0 };
  const violations = [];
  let checked = 0;
  for (const [i, it] of items.entries()) {
    const id = it && it.id ? String(it.id) : `#${i}`;
    if (!it || typeof it !== "object" || Array.isArray(it)) {
      violations.push({ code: "MALFORMED_ITEM", item: id, detail: "item is not an object" });
      continue;
    }
    const kind = str(it.kind);
    checked++;
    if (EVIDENCE_KINDS.has(kind)) {
      const missing = [];
      if (!str(it.command)) missing.push("command");
      if (!Number.isInteger(it.exit_code)) missing.push("exit_code");
      if (!str(it.evidence)) missing.push("evidence");
      if (missing.length) violations.push({ code: "CLAIM_WITHOUT_EVIDENCE", item: id, detail: `${kind} without ${missing.join(", ")}` });
      continue;
    }
    if (kind === "decision") {
      if (!isReference(it.reference)) {
        violations.push({ code: "DECISION_WITHOUT_REFERENCE", item: id, detail: `reference ${JSON.stringify(it.reference ?? null)} is not message:/commit:/file:/doc:/run:` });
      }
      continue;
    }
    if (kind === "fact") {
      const origin = str(it.origin);
      if (TRANSFERRED_ORIGINS.has(origin) && !isReference(it.source)) {
        const s = str(it.source);
        violations.push({ code: "TRANSFERRED_AS_FACT", item: id, detail: `origin=${origin} with ${s ? `"${s}" (not a specific source)` : "no source"}` });
      }
      continue;
    }
    if (kind === "explanation") {
      if (!isReference(it.basis)) violations.push({ code: "INVENTED_EXPLANATION", item: id, detail: "explanation without a basis reference" });
      continue;
    }
    if (kind === "ask") {
      const searched = (Array.isArray(it.searched) ? it.searched : []).map(str).filter(Boolean);
      const found = (Array.isArray(it.found_in) ? it.found_in : []).map(str).filter(Boolean);
      if (!searched.length) violations.push({ code: "ASK_WITHOUT_SEARCH", item: id, detail: "ask without searched[]" });
      if (found.length) violations.push({ code: "ASK_FOR_DOCUMENTED", item: id, detail: `already documented in ${found.join(", ")}` });
      continue;
    }
    if (kind === "gap") {
      const searched = (Array.isArray(it.searched) ? it.searched : []).map(str).filter(Boolean);
      if (!str(it.what)) violations.push({ code: "MALFORMED_ITEM", item: id, detail: "gap without what" });
      if (!searched.length) violations.push({ code: "GAP_WITHOUT_SEARCH", item: id, detail: "gap without searched[]" });
      continue;
    }
    violations.push({ code: "UNKNOWN_KIND", item: id, detail: `kind ${JSON.stringify(kind)} is not one of test|review|execution|measurement|render|decision|fact|explanation|ask|gap` });
  }
  return { violations, checked };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const asJson = args.includes("--json");
  if (!file) {
    console.error("usage: node bin/protocol_audit.mjs <claims.json|-> [--json]");
    process.exit(2);
  }
  let record;
  try {
    const raw = file === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(file, "utf8");
    record = JSON.parse(raw);
  } catch (e) {
    console.error(`cannot read claim record ${file}: ${e.message}`);
    process.exit(2);
  }
  const r = auditClaims(record);
  if (asJson) console.log(JSON.stringify(r, null, 2));
  else {
    for (const v of r.violations) console.log(`${v.code}: ${v.item ?? "-"} — ${v.detail}`);
    console.log(`protocol_audit: ${r.checked} claim(s) checked, ${r.violations.length} violation(s)`);
  }
  process.exit(r.violations.length ? 1 : 0);
}
