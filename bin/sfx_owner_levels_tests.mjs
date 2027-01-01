/* sfx_owner_levels_tests — the owner's SFX numbers are the numbers, and nothing
 * in the code lifts them (owner, 2027-01-01: no default may change an approved
 * cue level).
 */
import fs from "node:fs"; import path from "node:path";
import { LEVELS, REVERSE_IMPACT_EXTRA_DB, levelFor } from "./mix.mjs";
const here = path.dirname(new URL(import.meta.url).pathname);
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}${d ? " — " + d : ""}`); } };
ok("main impact is -10", LEVELS.impact === -10, String(LEVELS.impact));
ok("opening hit is -14", LEVELS.opening_hit === -14, String(LEVELS.opening_hit));
ok("riser is -18", LEVELS.riser === -18, String(LEVELS.riser));
ok("whoosh is -22", LEVELS.whoosh === -22, String(LEVELS.whoosh));
ok("a reverse impact is an extra -6 on the impact", REVERSE_IMPACT_EXTRA_DB === -6 && levelFor("reverse_impact", 1) === -16, String(levelFor("reverse_impact", 1)));
ok("a whoosh still resolves to -22, unlifted", levelFor("document", 1) === -22, String(levelFor("document", 1)));
ok("a riser still resolves to -18, unlifted", levelFor("map_draw", 1) === -18, String(levelFor("map_draw", 1)));
const mix = fs.readFileSync(path.join(here, "mix.mjs"), "utf8");
ok("no spread cap lifts a cue", !/cue_spread_cap_lu/.test(mix));
ok("the lift block is gone", !/cueLevel < floor/.test(mix));
console.log(`\nsfx_owner_levels_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
