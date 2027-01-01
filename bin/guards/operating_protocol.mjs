#!/usr/bin/env node
/* operating_protocol — a project guard, NOT a constitutional rule.
 *
 * Why it is not in the constitution: the approved constitution is 94 rules and the
 * owner has not approved a 95th. This guard enforces the owner's instruction of
 * 1 Jan 2027 (Telegram 332212591) without changing that count.
 *
 * What it enforces: the protocol file every session loads is present, the three
 * pointer files a session actually opens are generated from it and not stale, and
 * the linter that catches unsupported claims still catches them. A guard that only
 * checked the file exists would pass on a protocol nobody reads.
 *
 * Run: node bin/guards/operating_protocol.mjs [system-root]
 * Exit 1 with one line per problem. Nothing here is a delivery verdict.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bootCheck } from "../protocol_boot.mjs";
import { checkSync, POINTERS, CANONICAL } from "../protocol_sync.mjs";
import { auditClaims } from "../protocol_audit.mjs";

export const GUARD = "operating_protocol";
export const NOT_A_CONSTITUTION_RULE = true;

const CLEAN = { items: [
  { id: "c1", kind: "test", claim: "a check ran", command: "node bin/operating_protocol_tests.mjs", exit_code: 0, evidence: "run:node bin/operating_protocol_tests.mjs exit=0" },
  { id: "c2", kind: "decision", claim: "the protocol is a standing rule", reference: "message:332212591" },
] };
const DIRTY = { items: [
  { id: "d1", kind: "review", claim: "I reviewed the maps", evidence: "I looked at them" },
  { id: "d2", kind: "decision", claim: "owner approved the pace", reference: "2026-12-31" },
] };

export function runGuard({ sys }) {
  const lines = [];
  const boot = bootCheck(sys);
  if (boot.result !== "PASS") lines.push(...boot.lines.filter((l) => !l.startsWith("PROTOCOL_LOADED")));
  const sync = checkSync(sys);
  if (sync.result !== "PASS") lines.push(...sync.drift.map((d) => `PROTOCOL_STALE: ${d.path} — ${d.reason}`));

  const clean = auditClaims(CLEAN);
  if (clean.violations.length) lines.push(`AUDIT_TOO_STRICT: a clean claim record reported ${clean.violations.length} violation(s): ${clean.violations.map((v) => v.code).join(",")}`);
  const dirty = auditClaims(DIRTY);
  const got = dirty.violations.map((v) => v.code).sort().join(",");
  const want = "CLAIM_WITHOUT_EVIDENCE,DECISION_WITHOUT_REFERENCE";
  if (got !== want) lines.push(`AUDIT_TOO_LAZY: an unsupported claim record reported "${got || "nothing"}", expected "${want}"`);

  const result = lines.length ? "FAIL" : "PASS";
  const detail = result === "PASS"
    ? `${CANONICAL} loaded with ${boot.rules.length} rules, ${POINTERS.length} pointers in sync, linter rejects unsupported claims`
    : `${lines.length} problem(s)`;
  return { guard: GUARD, result, detail, lines, rules: boot.rules, pointers: POINTERS };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const sys = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".."));
  const r = runGuard({ sys });
  for (const l of r.lines) console.log(l);
  console.log(`guard ${GUARD}: ${r.result} — ${r.detail}`);
  process.exit(r.result === "PASS" ? 0 : 1);
}
