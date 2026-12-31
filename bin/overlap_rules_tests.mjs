/* overlap_rules_tests — the picture under the type is not an element on it.
 *
 *   node bin/overlap_rules_tests.mjs
 *
 * Owner decision 2026-12-31: a declared background layer (a full-bleed map) is
 * the picture, and a title over it is the normal case; the rule keeps working on
 * everything that sits on top of the picture. And two things can only collide
 * while both are on screen.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS, onScreenTogether } from "./constitution_v2.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const here = path.dirname(fileURLToPath(import.meta.url));

/* --- when two things are on screen together ------------------------------- */
check("no timing on either side stays geometric", onScreenTogether({}, {}) === true);
check("a title inside the element's window collides", onScreenTogether({ in: 2, out: 5 }, { at: 1, until: 6 }) === true);
check("windows that never meet do not collide", onScreenTogether({ in: 2, out: 5 }, { at: 6, until: 9 }) === false);
check("touching at the edge is not an overlap", onScreenTogether({ in: 2, out: 5 }, { at: 5, until: 9 }) === false);
check("one side missing its window stays geometric", onScreenTogether({ in: 2, out: 5 }, {}) === true);

const ep = (elements, titles) => ({ blocks: [{ id: "b01", seconds: 10, elements, titles }] });
const title = { text: "سنة 1588", in: 1, out: 3, rect: { x: 700, y: 767, w: 400, h: 200 }, lines: [{ x: 700, y: 767, w: 200, h: 100 }] };
const over = { type: "illustration", rect: { x: 300, y: 700, w: 900, h: 400 } };

/* --- the background layer is exempt --------------------------------------- */
{
  const bg = { type: "map", svg: "map", layer: "background", rect: { x: 0, y: 0, w: 1920, h: 1080 } };
  const r1 = await CHECKS.check_title_element_no_overlap({ ep: ep([bg], [title]), rule: {} });
  check("a background layer under the type is not an overlap", r1.result === "PASS", r1.detail);
  const r2 = await CHECKS.check_no_line_crosses_speech({ ep: ep([bg], [title]), rule: {} });
  check("and no line crosses it either", r2.result === "PASS", r2.detail);
}

/* --- the rule still catches a foreground element -------------------------- */
{
  const r = await CHECKS.check_title_element_no_overlap({ ep: ep([over], [title]), rule: {} });
  check("a foreground element under the type is still an overlap", r.result === "FAIL", r.detail);
  check("and the detail names the pair", /«سنة 1588» × illustration/.test(r.detail));
  const r2 = await CHECKS.check_no_line_crosses_speech({ ep: ep([over], [title]), rule: {} });
  check("a foreground element under a line is still an overlap", r2.result === "FAIL", r2.detail);
}

/* --- an element that is not on screen cannot collide ---------------------- */
{
  const later = { ...over, at: 6, until: 9 };
  const r = await CHECKS.check_title_element_no_overlap({ ep: ep([later], [title]), rule: {} });
  check("an element that appears after the title is gone does not overlap", r.result === "PASS", r.detail);
  const r2 = await CHECKS.check_no_line_crosses_speech({ ep: ep([later], [title]), rule: {} });
  check("and no line crosses it", r2.result === "PASS", r2.detail);
}

/* --- the map rules declare both states ------------------------------------ */
const src = fs.readFileSync(path.join(here, "constitution_v2.mjs"), "utf8");
check("MAP_FULL_BLEED reads a declared full-bleed", /e\.fullBleed === true/.test(src));
check("and passes an overlay map inside the frame", /overlay map \(the default\)/.test(src));

console.log(`\noverlap_rules_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
