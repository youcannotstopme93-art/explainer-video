/* gate_journal_tests — a verdict is not replayed against changed inputs.
 *
 *   node bin/gate_journal_tests.mjs
 *
 * The defect: the journal was named after the film sha only, so a gate run after
 * an episode change replayed the previous answers — 20 overlapping titles stayed
 * 20 after the elements were moved.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inputsDigest, journalName } from "../engine/gate_journal.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const here = path.dirname(fileURLToPath(import.meta.url));

const a = { ep: "aaa", cons: "bbb", settings: "ccc" };
check("the digest is stable for the same inputs", inputsDigest(a) === inputsDigest({ ...a }));
check("and changes when the episode changes", inputsDigest(a) !== inputsDigest({ ...a, ep: "zzz" }));
check("and when the constitution changes", inputsDigest(a) !== inputsDigest({ ...a, cons: "zzz" }));
check("and when the settings change", inputsDigest(a) !== inputsDigest({ ...a, settings: "zzz" }));
check("the order of the keys does not matter", inputsDigest({ ep: "1", cons: "2" }) === inputsDigest({ cons: "2", ep: "1" }));
check("the journal name carries the film's sha", journalName("0123456789abcdef", a).includes("0123456789ab"));
check("and the inputs digest", journalName("0123456789abcdef", a).endsWith(inputsDigest(a)));
check("two films with the same inputs get different journals", journalName("aaaaaaaaaaaa", a) !== journalName("bbbbbbbbbbbb", a));

const src = fs.readFileSync(path.join(here, "basira_v2.mjs"), "utf8");
const spec = (src.match(/import \{[^}]*\} from "(\.\.\/engine\/gate_journal\.mjs)"/) || [])[1] || "";
check("basira_v2.mjs imports the journal helper", Boolean(spec), spec || "no import");
check("and the import resolves", Boolean(spec) && fs.existsSync(path.resolve(here, spec)), spec);
check("and the journal is no longer named by the film sha alone", !/gate_pass1_\$\{filmSha\.slice\(0, 12\)\}\.jsonl/.test(src));
check("and it carries the inputs digest", /journalName\(filmSha/.test(src));
check("and pass 2 is keyed the same way", !/gate_pass2_\$\{filmSha\.slice\(0, 12\)\}/.test(src));

console.log(`\ngate_journal_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
