/* No number governs titles (owner, 1 Jan 2027): no ceiling, no floor, no fixed
 * gap. The rule that used to compute a rate floor is driven here with a film so
 * quiet that a floor would fail it, and it must still PASS on sync alone. */
import { CHECKS, loadConstitution } from "./constitution.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SYSTEM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const doc = loadConstitution(path.join(SYSTEM, "config", "constitution.json"));
const rule = doc.rules.find((r) => r.id === "MOTION_PER_MINUTE");
let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name} — ${JSON.stringify(detail)}`); }
};
const run = async (ep) => CHECKS[rule.check]({ systemDir: SYSTEM, epDir: process.cwd(), outDir: path.join(process.cwd(), "out"), ep, rule });

const one = await run({ blocks: [{ id: "b01", titles: [{ id: "t1", text: "سنة 1588", anchor: { word: "سنة", at: 4.2 } }] }] });
ok("one title in a long quiet film passes — no rate floor", one.result === "PASS", one);
ok("the detail says the count is not judged", /no count, ceiling or gap is enforced/.test(one.detail), one.detail);

const many = await run({ blocks: [{ id: "b01", titles: Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, anchor: { word: "x", at: i } })) }] });
ok("forty titles also pass — no ceiling", many.result === "PASS", many);

const unanchored = await run({ blocks: [{ id: "b01", titles: [{ id: "t1", anchor: { word: "سنة", at: 1 } }, { id: "t2", text: "بلا مرساة" }] }] });
ok("a title on no spoken word fails", unanchored.result === "FAIL" && /name no word/.test(unanchored.detail), unanchored);

const untimed = await run({ blocks: [{ id: "b01", titles: [{ id: "t1", anchor: { word: "سنة" } }] }] });
ok("an anchor with no measured time fails", untimed.result === "FAIL" && /no measured time/.test(untimed.detail), untimed);

const none = await run({ blocks: [{ id: "b01", titles: [] }] });
ok("no titles is UNVERIFIED, not a pass and not a fail", none.result === "UNVERIFIED", none);

/* negative case for the old implementation: the check must no longer carry a
 * threshold at all, and must not read the render report's event count. */
ok("the rule carries no threshold", rule.threshold === null || rule.threshold === undefined, rule.threshold);
ok("the check never mentions a floor", !/floor|per minute|\/min/.test(JSON.stringify(one.detail) + JSON.stringify(many.detail)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
