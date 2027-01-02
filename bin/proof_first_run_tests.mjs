#!/usr/bin/env node
/* A first run can succeed on fresh evidence; two earlier runs are not the only proof. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "proof-"));
const film = path.join(dir, "episode.mp4");
fs.writeFileSync(film, "the film");
const filmSha = crypto.createHash("sha256").update(fs.readFileSync(film)).digest("hex");

const ctx = (extra) => ({ film, outDir: dir, runId: "run-1", decisionNow: "PASS", decision: "PASS",
  passMeasurements: [{ pass: 1, id: "m1" }, { pass: 2, id: "m2" }], ...extra });

t("no film is a FAIL", (await CHECKS.check_gate_rerun({ film: path.join(dir, "nope.mp4"), outDir: dir, decisionNow: "PASS" })).result === "FAIL");

fs.writeFileSync(path.join(dir, "gate_history.json"), "[]");
let r = await CHECKS.check_gate_rerun(ctx({ decision: "PASS" }));
t("a first run passes when its two passes agree", r.result === "PASS", r.detail);
r = await CHECKS.check_gate_rerun(ctx({ decision: "FAIL" }));
t("a first run whose passes disagree fails", r.result === "FAIL", r.detail);
r = await CHECKS.check_gate_rerun({ film, outDir: dir, runId: "run-1", decisionNow: "PASS" });
t("a first run with no first-pass decision fails", r.result === "FAIL", r.detail);

const hist = [
  { run_id: "run-a", film_sha256: filmSha, gate_mode: "delivery", decision_without_proof: "PASS" },
  { run_id: "run-b", film_sha256: filmSha, gate_mode: "delivery", decision_without_proof: "FAIL" },
];
fs.writeFileSync(path.join(dir, "gate_history.json"), JSON.stringify(hist));
r = await CHECKS.check_gate_rerun(ctx({ decision: "PASS" }));
t("two earlier runs that disagree still fail", r.result === "FAIL", r.detail);


fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
