/* The approved title ink is 105 px (owner, 1 Jan 2027). The window is corrected
 * to the active v1 reference band around it — 93-112 px — not the other way
 * round. Both directions are driven here: the approved number passes, a number
 * outside the band fails, and the window itself is read from the constitution
 * so a quiet edit of the threshold fails this test too. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS, loadConstitution } from "./constitution_v2.mjs";

const SYSTEM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const doc = loadConstitution(path.join(SYSTEM, "config", "constitution.json"));
const rule = doc.rules.find((r) => r.id === "VISIBLE_GLYPH_HEIGHT");
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} — ${JSON.stringify(d)}`); } };
const run = (heights) => CHECKS[rule.check]({
  systemDir: SYSTEM, epDir: process.cwd(), outDir: path.join(process.cwd(), "out"), rule,
  renderReport: { in_film: { titles: heights.map((h) => ({ ink_height_px: h, ink_measure: "plate_delta" })) } },
});

const th = rule.threshold || {};
ok("the window is the active v1 band 93-112", th.min_px === 93 && th.max_px === 112, th);

const approved = await run([105, 105, 104, 106]);
ok("the approved 105 px ink passes", approved.result === "MEASURED", approved);
ok("and the detail prints the measurement", /median visible glyph height 105px/.test(approved.detail), approved.detail);

const low = await run([60, 62, 61]);
ok("60 px ink fails — the window still refuses", low.result === "FAIL", low);
const high = await run([130, 132, 131]);
ok("131 px ink fails — the ceiling still refuses", high.result === "FAIL", high);

const none = await run([]);
ok("no measured title fails instead of passing silently", none.result === "FAIL", none);

/* the negative case that matters: if the window were quietly reverted to the
 * old 70-96 band, the approved frame would fail — this asserts it does not. */
const atEdge = await run([95, 96, 97]);
ok("96 px is inside the band and 70-96 is not the window any more", atEdge.result === "MEASURED", atEdge);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
