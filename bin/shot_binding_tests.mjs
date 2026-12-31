/* shot_binding_tests — no shot enters a film without a known asset.
 *
 *   node bin/shot_binding_tests.mjs
 *
 * Owner decision 2026-12-31: every shot carries the sha256 of the asset it came from,
 * and that asset must be in the central registry. Binding at the block is not enough.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CHECKS } from "../bin/constitution_v2.mjs";
import { saveRegistry } from "../engine/asset_registry.js";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const sys = fs.mkdtempSync(path.join(os.tmpdir(), "shotbind-"));
const A = "a".repeat(64), B = "b".repeat(64);
saveRegistry(path.join(sys, "data", "asset_registry.json"), {
  entries: { [A]: { sha256: A, bytes: 1, kind: "video", names: ["a.mp4"], paths: ["/x/a.mp4"], sources: ["s"], media: null } }, sources: [] });
const ctx = (blocks) => ({ systemDir: sys, epDir: sys, ep: { blocks } });

let r = await CHECKS.check_shot_material_bound(ctx([{ id: "b01", shots: [{ in: 0, out: 5, materialSha256: A }] }]));
check("a shot bound to an indexed asset passes", r.result === "PASS", r.detail);

r = await CHECKS.check_shot_material_bound(ctx([{ id: "b01", shots: [{ in: 0, out: 5 }, { in: 5, out: 9, materialSha256: A }] }]));
check("a shot with no asset sha fails", r.result === "FAIL" && /carry no asset sha/.test(r.detail), r.detail);
check("and it names the block", /b01/.test(r.detail), r.detail);

r = await CHECKS.check_shot_material_bound(ctx([{ id: "b02", shots: [{ in: 0, out: 5, materialSha256: B }] }]));
check("an asset outside the registry fails", r.result === "FAIL" && /not in the registry/.test(r.detail), r.detail);

r = await CHECKS.check_shot_material_bound(ctx([]));
check("an episode with no shots is UNVERIFIED, not a pass", r.result === "UNVERIFIED", r.detail);

fs.rmSync(sys, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
