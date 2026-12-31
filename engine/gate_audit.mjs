/* gate_audit — which gate let what through, written by the gate itself.
 *
 * Owner decision 2026-12-31: every verdict leaves one line naming the film, its
 * sha, the command, the exit code and who allowed it. The first version of this
 * code read `items` from a scope that did not have it, so the append threw
 * `items is not defined` and no audit line was ever written — the rule
 * GATE_AUDIT_LOG then failed with "no out/gate_audit.jsonl". The entry is built
 * from the arguments it is given, and a missing list counts as an empty one.
 */
import fs from "node:fs";

export function summariseItems(items = []) {
  const list = Array.isArray(items) ? items : [];
  const mandatory = list.filter((i) => i && i.type === "mandatory");
  return {
    mandatory: mandatory.length,
    pass: mandatory.filter((i) => i.result === "PASS").length,
    fail: mandatory.filter((i) => i.result === "FAIL").length,
    unverified: mandatory.filter((i) => i.result === "UNVERIFIED").length,
  };
}

export function buildGateAuditEntry({ runId, film, filmSha256, constitutionSha256, items, decision, fast = false, command, at } = {}) {
  return {
    at: at || new Date().toISOString(),
    run_id: runId,
    film,
    film_sha256: filmSha256,
    constitution_sha256: constitutionSha256,
    gate_mode: fast ? "fast — not a delivery verdict" : "delivery",
    command,
    exit_code: decision === "PASS" ? 0 : 1,
    result: decision,
    counts: summariseItems(items),
    allowed_by: decision === "PASS"
      ? "bin/basira_v2.mjs — every mandatory rule PASS, human approval still pending"
      : "refused",
  };
}

export function appendGateAuditEntry(file, entry) {
  fs.appendFileSync(file, JSON.stringify(entry) + "\n");
  return entry;
}
