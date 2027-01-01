/* Synced but useless. Positive and negative, through the gate's own check. */
import { CHECKS, loadConstitution } from "./constitution_v2.mjs";
import { redundantTitles } from "../engine/title_useful.js";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SYSTEM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const doc = loadConstitution(path.join(SYSTEM, "config", "constitution.json"));
const rule = doc.rules.find((r) => r.id === "TITLE_USEFUL");
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} — ${JSON.stringify(d)}`); } };
const run = (blocks) => CHECKS[rule.check]({ systemDir: SYSTEM, epDir: process.cwd(), outDir: path.join(process.cwd(), "out"), ep: { blocks }, rule });

ok("the rule exists and is mandatory", !!rule && rule.type === "mandatory", rule && rule.type);

const good = await run([{ id: "b01", titles: [{ text: "سنة 1588", in: 1, out: 3 }], elements: [{ id: "e1", label: "مستعمرة روانوك", in: 1, out: 4 }] }]);
ok("a title with its own words passes", good.result === "PASS", good);

const same = await run([{ id: "b01", titles: [{ text: "سنة 1588", in: 1, out: 3 }], elements: [{ id: "e1", label: "سنة 1588", in: 1, out: 4 }] }]);
ok("a title repeating an element's words fails", same.result === "FAIL", same);

const apart = await run([{ id: "b01", titles: [{ text: "سنة 1588", in: 1, out: 3 }], elements: [{ id: "e1", label: "سنة 1588", in: 10, out: 14 }] }]);
ok("the same words at a different time pass — repetition over time is not rejected", apart.result === "PASS", apart);

const none = await run([{ id: "b01", titles: [] }]);
ok("no titles is UNVERIFIED", none.result === "UNVERIFIED", none);

ok("digits are compared after normalisation", redundantTitles({ id: "b", titles: [{ text: "سنة ١٥٨٨", in: 0, out: 2 }], elements: [{ id: "e", label: "سنة 1588", in: 0, out: 2 }] }).length === 1);
ok("a single short word is not treated as a duplicate of a longer label",
  redundantTitles({ id: "b", titles: [{ text: "بيت", in: 0, out: 2 }], elements: [{ id: "e", label: "بيت الحاكم", in: 0, out: 2 }] }).length === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
