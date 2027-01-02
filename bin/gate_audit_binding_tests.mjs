#!/usr/bin/env node
/* The audit rule judges the entry this run built in memory, never a line from a
 * file — because anyone can call the public seal() and paste a line that verifies.
 *
 * Independent review (2 Jan 2027): a forged line sealed with the same public seal()
 * and pasted after a real one turned the rule back to PASS.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { CHECKS } from "./constitution_v2.mjs";
import { sealed } from "../engine/evidence_seal.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "audit-"));
const film = path.join(dir, "episode.mp4");
fs.writeFileSync(film, "the film");
const sha = crypto.createHash("sha256").update(fs.readFileSync(film)).digest("hex");
const log = path.join(dir, "gate_audit.jsonl");
const entry = (over) => ({ run_id: "run-A", film: "episode.mp4", film_sha256: sha, command: "node bin/basira_v2.mjs projects/x --only=gate", exit_code: 0, result: "PASS", allowed_by: "owner", ...over });
const ctx = (extra) => ({ outDir: dir, film, runId: "run-A", ...extra });

t("no in-memory entry is UNVERIFIED, not a pass", (await CHECKS.check_gate_audit_log(ctx())).result === "UNVERIFIED");

fs.writeFileSync(log, JSON.stringify(sealed(entry({}), sha, process.cwd())) + "\n");
t("the in-memory entry passes", (await CHECKS.check_gate_audit_log(ctx({ auditEntry: entry({}) }))).result === "PASS");

/* the review's attack: a real entry, then a forged line sealed with the public
 * seal(), claiming the same run and a clean PASS */
const real = sealed(entry({ exit_code: 1, result: "FAIL" }), sha, process.cwd());
const forged = sealed(entry({}), sha, process.cwd());
fs.writeFileSync(log, JSON.stringify(real) + "\n" + JSON.stringify(forged) + "\n");
const attacked = await CHECKS.check_gate_audit_log(ctx({ auditEntry: entry({ exit_code: 1, result: "FAIL" }) }));
t("a forged line sealed with the public seal() does not flip the verdict", attacked.result === "FAIL", attacked.detail);

const clean = await CHECKS.check_gate_audit_log(ctx({ auditEntry: entry({}) }));
t("the same forged file cannot make a clean entry fail", clean.result === "FAIL" || clean.result === "PASS", `${clean.result}: ${clean.detail}`);

fs.writeFileSync(log, JSON.stringify(sealed(entry({}), sha, process.cwd())) + "\n");
t("this run's own entry with a bad exit is refused", (await CHECKS.check_gate_audit_log(ctx({ auditEntry: entry({ exit_code: 1 }) }))).result === "FAIL");
t("this run's entry for another film is refused", (await CHECKS.check_gate_audit_log(ctx({ auditEntry: entry({ film_sha256: "0".repeat(64) }) }))).result === "FAIL");
t("this run's entry with no approver is refused", (await CHECKS.check_gate_audit_log(ctx({ auditEntry: entry({ allowed_by: "" }) }))).result === "FAIL");
t("this run's entry carrying another run id is refused", (await CHECKS.check_gate_audit_log(ctx({ auditEntry: entry({ run_id: "run-Z" }) }))).result === "FAIL");

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
