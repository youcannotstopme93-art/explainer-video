/* build_report_tests — a build log must not accumulate blocks across runs.
 *
 *   node bin/build_report_tests.mjs
 *
 * The defect: the run seeded report.blocks from the previous build_log, then
 * pushed its own entries on top. The fixture's log held 10 entries for one block,
 * with stale declared lengths, and BLOCK_TIMING_LOG reported nine mismatched
 * blocks.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dedupeBlocks, carriedBlocksFrom } from "../engine/build_report.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const here = path.dirname(fileURLToPath(import.meta.url));

const stale = [{ id: "b01", seconds: 4, rendered_seconds: 40 }, { id: "b01", seconds: 4, rendered_seconds: 40 }, { id: "b01", seconds: 40, rendered_seconds: 40 }];
const d = dedupeBlocks(stale);
check("one entry per block id survives", d.length === 1, `${d.length} entries`);
check("and it is the newest entry for that id", d[0].seconds === 40);
check("a clean list is unchanged", dedupeBlocks([{ id: "a" }, { id: "b" }]).length === 2);
check("junk in the list is dropped", dedupeBlocks([null, { id: "" }, { id: "a" }]).length === 1);
check("an absent list is empty", dedupeBlocks().length === 0);
check("carried blocks come from a previous log", carriedBlocksFrom({ blocks: stale }).length === 1);
check("a log with no blocks carries nothing", carriedBlocksFrom({}).length === 0);
check("no previous log carries nothing", carriedBlocksFrom(null).length === 0);

const src = fs.readFileSync(path.join(here, "basira_v2.mjs"), "utf8");
const spec = (src.match(/import \{[^}]*\} from "(\.\.\/engine\/build_report\.mjs)"/) || [])[1] || "";
check("basira_v2.mjs imports the helper", Boolean(spec), spec || "no import");
check("and the import resolves", Boolean(spec) && fs.existsSync(path.resolve(here, spec)), spec);
check("and a run no longer seeds its own report from the previous log", !/report\.blocks = prev\.blocks/.test(src));
check("and carried blocks are deduplicated", /carriedBlocksFrom\(prev\)/.test(src));

console.log(`\nbuild_report_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
