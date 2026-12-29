// NO_SUCCESS_WITHOUT_PROOF: three completed runs in a row on the same film.
// The rule compares the decision of every OTHER rule, because a rule that
// compares its own verdict can never be satisfied: run 1 fails for lack of
// history, and from then on the history holds that FAIL.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { loadConstitution, CHECKS, summarize } from "./constitution.mjs";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const doc = loadConstitution(path.join(SYSTEM, "config", "constitution.json"));
const rule = doc.rules.find((r) => r.id === "NO_SUCCESS_WITHOUT_PROOF");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "proof-demo-"));
const film = path.join(dir, "episode.mp4");
fs.writeFileSync(film, "a clean film, byte for byte the same in all three runs");
const sha = crypto.createHash("sha256").update(fs.readFileSync(film)).digest("hex");

// a film whose every other rule passes: this is the run the rule has to let through
const otherItems = doc.rules
  .filter((r) => r.type !== "human" && r.id !== "NO_SUCCESS_WITHOUT_PROOF")
  .map((r) => ({ id: r.id, type: r.type, result: "PASS", detail: "clean" }));

const histFile = path.join(dir, "gate_history.json");
let hist = [];
for (let n = 1; n <= 3; n++) {
  const runId = `run-000${n}`;
  const decisionNow = summarize(otherItems).decision;   // what bin/basira.mjs passes
  const out = await CHECKS[rule.check]({ rule, outDir: dir, film, runId, decisionNow });
  console.log(`run ${n} (${runId}) · history before this run: ${hist.length} completed · decision without proof: ${decisionNow}`);
  console.log(`   → ${out.result} — ${out.detail}`);
  // bin/basira.mjs writes the run into the history after the gate decides
  hist.push({ at: new Date().toISOString(), run_id: runId, film: path.basename(film), film_sha256: sha,
    decision: "FAIL", decision_without_proof: decisionNow, gate_mode: "delivery" });
  fs.writeFileSync(histFile, JSON.stringify(hist, null, 1));
}
console.log("\nfilm sha256:", sha);
console.log("history file:", histFile);
