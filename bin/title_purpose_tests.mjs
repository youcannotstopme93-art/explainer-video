/* Every title has a purpose, and sync alone is not one.
 * Positive and negative, both driven through the gate's own check. */
import { CHECKS, loadConstitution } from "./constitution_v2.mjs";
import { purposeOf, PURPOSES } from "../engine/title_purpose.js";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SYSTEM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const doc = loadConstitution(path.join(SYSTEM, "config", "constitution.json"));
const rule = doc.rules.find((r) => r.id === "TITLE_PURPOSE");
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} — ${JSON.stringify(d)}`); } };

ok("the rule exists and is mandatory", !!rule && rule.type === "mandatory", rule && rule.type);
const run = (blocks) => CHECKS[rule.check]({ systemDir: SYSTEM, epDir: process.cwd(), outDir: path.join(process.cwd(), "out"), ep: { blocks }, rule });

const good = await run([{ id: "b01", titles: [
  { id: "t1", text: "سنة 1588", purpose: "name_or_date", anchor: { word: "سنة", at: 1 } },
  { id: "t2", text: "قراصنة", purpose: "توضيح", anchor: { word: "قراصنة", at: 4 } },
] }]);
ok("declared purposes pass", good.result === "PASS", good);

const inferred = await run([{ id: "b01", titles: [{ id: "t1", text: "سنة 1588", anchor: { word: "سنة", at: 1 } }] }]);
ok("a year carries its own purpose", inferred.result === "PASS" && /inferred/.test(inferred.detail), inferred);

const none = await run([{ id: "b01", titles: [{ id: "t1", text: "بس الأكل", anchor: { word: "بس", at: 1 } }] }]);
ok("a title with no purpose fails", none.result === "FAIL", none);

const bogus = await run([{ id: "b01", titles: [{ id: "t1", text: "قراصنة", purpose: "عشان يبان شيك", anchor: { word: "قراصنة", at: 1 } }] }]);
ok("a declared purpose outside the four fails", bogus.result === "FAIL", bogus);

const empty = await run([{ id: "b01", titles: [] }]);
ok("no titles is UNVERIFIED, not a pass", empty.result === "UNVERIFIED", empty);

ok("the four purposes are the owner's four", PURPOSES.join(",") === "clarify,name_or_date,transition,confirm", PURPOSES);
ok("a declared purpose is never overwritten by inference",
  purposeOf({ text: "سنة 1588", purpose: "transition" }).purpose === "transition", purposeOf({ text: "سنة 1588", purpose: "transition" }));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
