#!/usr/bin/env node
/* The audit log proves a gate let this film through — only when the entry is this
 * run's entry. A hand-written line with the right fields is not a record.
 *
 * Independent audit (2 Jan 2027): GATE_AUDIT_LOG trusted a JSON file anyone could write.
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
const raw = (over) => ({ run_id: "run-A", film: "episode.mp4", film_sha256: sha, command: "node bin/basira_v2.mjs projects/x --only=gate", exit_code: 0, result: "PASS", allowed_by: "owner", ...over });
/* every real line the gate writes is sealed; a test that writes unsealed lines is
 * testing the forgery case, which is exactly what the new rule must refuse */
const row = (over) => JSON.stringify(sealed(raw(over), sha, process.cwd()));
const ctx = (extra) => ({ outDir: dir, film, runId: "run-A", ...extra });

fs.writeFileSync(log, "");
t("no audit log is a FAIL", (await CHECKS.check_gate_audit_log(ctx())).result === "FAIL");

fs.writeFileSync(log, row({}) + "\n");
t("this run's entry passes", (await CHECKS.check_gate_audit_log(ctx())).result === "PASS", (await CHECKS.check_gate_audit_log(ctx())).detail);

fs.writeFileSync(log, row({ run_id: "run-OTHER" }) + "\n");
const other = await CHECKS.check_gate_audit_log(ctx());
t("another run's entry does not pass", other.result === "FAIL", other.detail);

fs.writeFileSync(log, row({ exit_code: 1 }) + "\n");
const exit1 = await CHECKS.check_gate_audit_log(ctx());
t("an entry recording a non-zero exit does not pass", exit1.result === "FAIL", exit1.detail);

fs.writeFileSync(log, row({ allowed_by: "" }) + "\n");
t("an entry with no one named does not pass", (await CHECKS.check_gate_audit_log(ctx())).result === "FAIL");

fs.writeFileSync(log, row({ film_sha256: "0".repeat(64) }) + "\n");
t("an entry for another film does not pass", (await CHECKS.check_gate_audit_log(ctx())).result === "FAIL");

/* the review's attack: a real line recording a bad exit, then a forged line pasted
 * after it with the same run id and a PASS */
fs.writeFileSync(log, row({ exit_code: 1, result: "FAIL" }) + "\n" + JSON.stringify(raw({ exit_code: 0, result: "PASS" })) + "\n");
const appended = await CHECKS.check_gate_audit_log(ctx());
t("a forged line pasted after a real one does not flip the verdict", appended.result === "FAIL", appended.detail);

fs.writeFileSync(log, row({}) + "\n" + JSON.stringify(raw({ exit_code: 1 })) + "\n");
t("an unsealed line cannot make a good record bad either", (await CHECKS.check_gate_audit_log(ctx())).result === "PASS");

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
