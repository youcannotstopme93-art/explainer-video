#!/usr/bin/env node
/* A first run on a new film can pass, and it has to show two separate measurements. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "firstrun-"));
const film = path.join(dir, "film.mp4");
spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=gray:s=320x180:r=30:d=1", "-pix_fmt", "yuv420p", film]);

const base = { film, outDir: dir, runId: "run-1", decision: "FAIL", decisionNow: "FAIL", rule: {} };
t("no gate_history.json is not a failure by itself", (await CHECKS.check_gate_rerun({ ...base, passMeasurements: [{ pass: 1, id: "a" }, { pass: 2, id: "b" }] })).result === "PASS",
  (await CHECKS.check_gate_rerun({ ...base, passMeasurements: [{ pass: 1, id: "a" }, { pass: 2, id: "b" }] })).detail);

let r = await CHECKS.check_gate_rerun({ ...base });
t("a run that records no measurement ids is refused", r.result === "FAIL" && /records 0 measurement id/.test(r.detail), r.detail);

r = await CHECKS.check_gate_rerun({ ...base, passMeasurements: [{ pass: 1, id: "a" }] });
t("one measurement id is not two", r.result === "FAIL" && /records 1 measurement id/.test(r.detail), r.detail);

for (const [name, pm] of [
  ["the same measurement recorded as 1 and as \"1\"", [{ pass: 1, id: 1 }, { pass: 2, id: "1" }]],
  ["the same measurement with stray whitespace", [{ pass: 1, id: "a" }, { pass: 2, id: " a " }]],
]) {
  const ra = await CHECKS.check_gate_rerun({ ...base, passMeasurements: pm });
  t(`adversarial: ${name} is refused`, ra.result === "FAIL" && /same measurement id/.test(ra.detail), ra.detail);
}

r = await CHECKS.check_gate_rerun({ ...base, passMeasurements: [{ pass: 1, id: "a" }, { pass: 2, id: "a" }] });
t("two passes with one measurement id are refused", r.result === "FAIL" && /same measurement id/.test(r.detail), r.detail);

r = await CHECKS.check_gate_rerun({ ...base, decision: "PASS", decisionNow: "FAIL", passMeasurements: [{ pass: 1, id: "a" }, { pass: 2, id: "b" }] });
t("passes that disagree are refused", r.result === "FAIL" && /disagree/.test(r.detail), r.detail);

fs.writeFileSync(path.join(dir, "gate_history.json"), JSON.stringify([
  { run_id: "old-1", film_sha256: "0".repeat(64), decision_without_proof: "PASS" },
  { run_id: "old-2", film_sha256: "0".repeat(64), decision_without_proof: "PASS" },
]));
r = await CHECKS.check_gate_rerun({ ...base, passMeasurements: [{ pass: 1, id: "a" }, { pass: 2, id: "b" }] });
t("a history of other films does not count as earlier runs", r.result === "PASS" && /first run/.test(r.detail), r.detail);

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
