#!/usr/bin/env node
/* The audit line is sealed, and a file on disk is not evidence that this run wrote it.
 *
 *   node bin/audit_line_sealed_tests.mjs
 *
 * Independent review (2 Jan 2027): a forged line sealed with the same public seal()
 * and pasted after a real one turned the audit rule back to PASS, because the rule
 * read the last line of out/gate_audit.jsonl instead of the entry the run built.
 *
 *   1. a perfect sealed PASS line on disk, with no entry from this run, is not a pass;
 *   2. a forged line for this run, pasted after a real FAIL line, does not flip it;
 *   3. a genuine entry from this run passes — the control that shows 1 and 2 are not
 *      passing merely because the rule refuses everything;
 *   4. a line from another run cannot stand in for this run.
 * A tree that reads the file fails 1 and 2.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { CHECKS } from "./constitution_v2.mjs";
import { sealed } from "../engine/evidence_seal.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const root = process.cwd();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "audit-seal-"));
const film = path.join(dir, "episode.mp4");
fs.writeFileSync(film, "the film this run judged\n");
const sha = crypto.createHash("sha256").update(fs.readFileSync(film)).digest("hex");
const log = path.join(dir, "gate_audit.jsonl");
const entry = (over = {}) => ({ run_id: "run-A", film: "episode.mp4", film_sha256: sha,
  command: "node bin/basira_v2.mjs projects/x --only=gate", exit_code: 0, result: "PASS",
  allowed_by: "every mandatory rule PASS", ...over });
const ctx = (extra = {}) => ({ outDir: dir, film, runId: "run-A", systemDir: root, ...extra });
const write = (rows) => fs.writeFileSync(log, rows.map((r) => JSON.stringify(sealed(r, sha, root))).join("\n") + "\n");

/* 1 — a file is a human record, not evidence that this run wrote it */
write([entry()]);
const fileOnly = await CHECKS.check_gate_audit_log(ctx());
t("a sealed PASS line on disk, with no entry from this run, is not a pass",
  fileOnly.result !== "PASS", `${fileOnly.result}: ${fileOnly.detail}`);

/* 2 — the review's attack: real FAIL, then a forged PASS for the same run */
write([entry({ exit_code: 1, result: "FAIL" }), entry({})]);
const forged = await CHECKS.check_gate_audit_log(ctx({ auditEntry: entry({ exit_code: 1, result: "FAIL" }) }));
t("a forged line pasted after a real one does not flip the verdict", forged.result !== "PASS", `${forged.result}: ${forged.detail}`);

/* 3 — control: this run's own entry passes */
write([entry()]);
const genuine = await CHECKS.check_gate_audit_log(ctx({ auditEntry: entry() }));
t("a genuine entry from this run passes", genuine.result === "PASS", `${genuine.result}: ${genuine.detail}`);

/* 4 — a line from another run cannot stand in for this run */
write([entry({ run_id: "run-Z" })]);
const otherRun = await CHECKS.check_gate_audit_log(ctx({ auditEntry: entry({ run_id: "run-Z" }) }));
t("a line from another run cannot carry this run", otherRun.result !== "PASS", `${otherRun.result}: ${otherRun.detail}`);

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${fails === 0 ? "all cases pass" : fails + " case(s) failed"}`);
process.exit(fails ? 1 : 0);
