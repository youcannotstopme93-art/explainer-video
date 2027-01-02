#!/usr/bin/env node
/* The gate is tested on good and bad — and the record of that testing is sealed
 * and bound to this code.
 *
 *   node bin/gate_tested_record_tests.mjs
 *
 * Independent review (2 Jan 2027): the seal was optional. A record written by hand —
 * twelve plausible cases, no seal, no code digest — passed the rule, so the gate
 * could claim it had been tested without ever being run.
 *
 *   1. no record at all fails;
 *   2. a hand-written record with no seal is not a pass;
 *   3. a record sealed for this film and this code passes — the control;
 *   4. a sealed record from other code is not a pass;
 *   5. a record edited after it was sealed is not a pass.
 * A tree where the seal is optional fails 2 and 4.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { CHECKS } from "./constitution_v2.mjs";
import { codeDigest } from "../engine/gate_journal.mjs";
import { sealed } from "../engine/evidence_seal.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const root = process.cwd();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gate-tested-"));
const film = path.join(dir, "episode.mp4");
fs.writeFileSync(film, "the film being graded\n");
const sha = crypto.createHash("sha256").update(fs.readFileSync(film)).digest("hex");
const file = path.join(dir, "gate_selftest.json");
const cases = [
  ...Array.from({ length: 8 }, (_, i) => ({ id: `R${i}`, name: "a healthy input", expect: "PASS", got: "PASS" })),
  ...Array.from({ length: 4 }, (_, i) => ({ id: `B${i}`, name: "a broken input", expect: "FAIL", got: "FAIL" })),
];
const record = (over = {}) => ({ film_sha256: sha, code_digest: codeDigest(root), failed: 0, summary: "all cases as expected", cases, ...over });
const ctx = () => ({ outDir: dir, film, systemDir: root });
const write = (obj) => fs.writeFileSync(file, JSON.stringify(obj));

write(record());
let r = await CHECKS.check_gate_selftest({ outDir: path.join(dir, "none"), film, systemDir: root });
t("no record at all fails", r.result === "FAIL", `${r.result}: ${r.detail}`);

write(record());
r = await CHECKS.check_gate_selftest(ctx());
t("a hand-written record with no seal is not a pass", r.result !== "PASS", `${r.result}: ${r.detail}`);

write(sealed(record(), sha, root));
r = await CHECKS.check_gate_selftest(ctx());
t("a sealed record for this film and this code passes", r.result === "PASS", `${r.result}: ${r.detail}`);

write(sealed(record({ code_digest: "0".repeat(12) }), sha, root));
r = await CHECKS.check_gate_selftest(ctx());
t("a sealed record from other code is not a pass", r.result !== "PASS", `${r.result}: ${r.detail}`);

const edited = sealed(record(), sha, root);
edited.cases = edited.cases.slice(0, 11);
write(edited);
r = await CHECKS.check_gate_selftest(ctx());
t("a record edited after it was sealed is not a pass", r.result !== "PASS", `${r.result}: ${r.detail}`);

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${fails === 0 ? "all cases pass" : fails + " case(s) failed"}`);
process.exit(fails ? 1 : 0);
