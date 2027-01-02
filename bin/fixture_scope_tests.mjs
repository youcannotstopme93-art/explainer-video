/* fixture_scope_tests — the fixture exemption cannot be used to walk a real
 * episode past SHOT_LIST_APPROVED.
 *
 *   node bin/fixture_scope_tests.mjs
 *
 * The rule is a production rule: a film the owner produced needs his recorded
 * approval, and an agent may never write one on his behalf. A reference fixture
 * is not production, so the rule is scoped out for it — but only when the
 * project sits under projects/_fixtures/ AND its episode declares "fixture": true.
 *
 * Three cases, and the two refusals matter more than the exemption:
 *   a. marked + under projects/_fixtures/   → exempt
 *   b. marked + anywhere else               → FAIL
 *   c. unmarked, ordinary project           → FAIL without a recorded approval
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CHECKS } from "../bin/constitution_v2.mjs";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };

const ctxFor = (epDir, ep) => ({ systemDir: SYSTEM, epDir, ep });

/* a. the fixture path, marked */
const fxDir = path.join(SYSTEM, "projects", "_fixtures", "probe");
fs.mkdirSync(fxDir, { recursive: true });
let r = await CHECKS.check_shot_list(ctxFor(fxDir, { fixture: true, blocks: [] }));
check("marked fixture under projects/_fixtures/ is scoped out", r.result === "EXEMPT_OWNER_APPROVED", r.detail);
check("the exemption says why, in the report", /production rule/.test(r.detail), r.detail);

/* b. the same mark on a project outside the fixture path */
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "outside-fixtures-"));
r = await CHECKS.check_shot_list(ctxFor(outDir, { fixture: true, blocks: [] }));
check("the mark outside projects/_fixtures/ is refused", r.result === "FAIL", r.detail);
check("and the refusal names the mark and the path", /fixture/.test(r.detail) && /outside/.test(r.detail), r.detail);

/* c. an ordinary production project with no approval record */
const prodDir = path.join(SYSTEM, "projects", "roanoke_probe_production");
fs.mkdirSync(prodDir, { recursive: true });
r = await CHECKS.check_shot_list(ctxFor(prodDir, { blocks: [] }));
check("an ordinary project without a shot list fails", r.result === "FAIL", r.detail);

/* d. a production project whose approval names an agent is still refused */
fs.writeFileSync(path.join(prodDir, "shot_list.json"), JSON.stringify({
  approved_at: "2026-12-31T00:00:00+02:00", approved_by: "claude agent", approval_ref: "self", shots: [] }));
r = await CHECKS.check_shot_list(ctxFor(prodDir, { blocks: [] }));
check("an agent's own approval is not an approval", r.result === "FAIL" && /agent/i.test(r.detail), r.detail);

fs.rmSync(fxDir, { recursive: true, force: true });
fs.rmSync(prodDir, { recursive: true, force: true });
fs.rmSync(outDir, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
