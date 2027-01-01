/* creative_rules_tests — rhythm and negative space are acceptance, not opinion.
 *
 *   node bin/creative_rules_tests.mjs
 *
 * Owner decision 2026-12-31: a technically clean but visually thin film is rejected.
 * The delivered episode measures 171 cuts in 920.8 s = 11.1/min against a reference
 * pace of about 16. The reference is not an approved threshold (owner via main,
 * 1 Jan 2027: "reference, not a gate"), so the gate signals it for the independent
 * creative review instead of rejecting the film - and this test asserts the signal,
 * not a refusal. The negative-space question is still a gate, asked block by block.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CHECKS } from "../bin/constitution_v2.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "creative-"));

/* --- rhythm ------------------------------------------------------------- */
const slow = { blocks: [{ id: "b01", seconds: 920.8, shots: Array.from({ length: 171 }, (_, i) => ({ in: i, out: i + 1 })) }] };
let r = await CHECKS.check_visual_rhythm({ ep: slow, duration: 920.8, epDir: dir });
check("the delivered episode's 11.1 cuts/min is signalled, not refused", r.result === "PASS" && /SIGNAL for CREATIVE_REVIEW_INDEPENDENT/.test(r.detail), r.detail);
check("and the number is in the verdict", /11\.1\/min/.test(r.detail), r.detail);

const fast = { blocks: [{ id: "b01", seconds: 60, shots: Array.from({ length: 30 }, (_, i) => ({ in: i, out: i + 2 })) },
  { id: "b02", seconds: 60, shots: Array.from({ length: 18 }, (_, i) => ({ in: i, out: i + 3 })) }] };
r = await CHECKS.check_visual_rhythm({ ep: fast, duration: 120, epDir: dir });
check("a film at 24/min with a 30/min opening passes", r.result === "PASS", r.detail);

const flatOpen = { blocks: [{ id: "b01", seconds: 60, shots: Array.from({ length: 17 }, (_, i) => ({ in: i, out: i + 3 })) },
  { id: "b02", seconds: 60, shots: Array.from({ length: 20 }, (_, i) => ({ in: i, out: i + 3 })) }] };
r = await CHECKS.check_visual_rhythm({ ep: flatOpen, duration: 120, epDir: dir });
check("an opening minute that cannot be measured says so instead of passing quietly", /first minute not measured/.test(r.detail), r.detail);

/* --- negative space ----------------------------------------------------- */
const ep = { blocks: [{ id: "b01", shots: [] }, { id: "b02", shots: [] }] };
r = await CHECKS.check_negative_space({ ep, epDir: dir });
check("no audit is a failure", r.result === "FAIL" && /negative_space_audit/.test(r.detail), r.detail);

const CATS = ["map", "illustration", "motion_variety", "transition", "rhythm", "still_period"];
const audit = (verdict = "present") => ({ blocks: ["b01", "b02"].map((b) => ({ block: b,
  checks: Object.fromEntries(CATS.map((c) => [c, { verdict: c === "map" ? verdict : "present" }])) })) });
fs.writeFileSync(path.join(dir, "negative_space_audit.json"), JSON.stringify(audit()));
r = await CHECKS.check_negative_space({ ep, epDir: dir });
check("a complete audit passes", r.result === "PASS", r.detail);

fs.writeFileSync(path.join(dir, "negative_space_audit.json"), JSON.stringify({ blocks: [{ block: "b01", checks: audit().blocks[0].checks }] }));
r = await CHECKS.check_negative_space({ ep, epDir: dir });
check("a block never audited fails", r.result === "FAIL" && /never audited/.test(r.detail), r.detail);

fs.writeFileSync(path.join(dir, "negative_space_audit.json"), JSON.stringify(audit("absent-needed")));
r = await CHECKS.check_negative_space({ ep, epDir: dir });
check("a needed thing that is absent fails", r.result === "FAIL" && /does not have/.test(r.detail), r.detail);

const partial = audit(); delete partial.blocks[0].checks.transition;
fs.writeFileSync(path.join(dir, "negative_space_audit.json"), JSON.stringify(partial));
r = await CHECKS.check_negative_space({ ep, epDir: dir });
check("a category with no verdict fails", r.result === "FAIL" && /no verdict/.test(r.detail), r.detail);

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
