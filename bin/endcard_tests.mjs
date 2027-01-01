/* endcard_tests — an episode that declares its end card in either form keeps it.
 *
 *   node bin/endcard_tests.mjs
 *
 * The defect: assemble read only ep.endCard, so an episode declaring
 * endcards.used assembled without its card and came out 3.008s short.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveEndCard } from "../engine/endcard.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const here = path.dirname(fileURLToPath(import.meta.url));

check("endCard is used when present", resolveEndCard({ endCard: "public/endcard.mp4" }) === "public/endcard.mp4");
check("endcards.used is used when endCard is absent", resolveEndCard({ endcards: { used: "public/card.mp4" } }) === "public/card.mp4");
check("endcards.file is used as the last fallback", resolveEndCard({ endcards: { file: "public/card2.mp4" } }) === "public/card2.mp4");
check("endCard wins over endcards.used", resolveEndCard({ endCard: "a.mp4", endcards: { used: "b.mp4" } }) === "a.mp4");
check("no declaration means no card", resolveEndCard({}) === null);
check("an empty string is not a card", resolveEndCard({ endCard: "  " }) === null);
check("a non-string is not a card", resolveEndCard({ endcards: { used: { path: "x.mp4" } } }) === null);

const src = fs.readFileSync(path.join(here, "basira_v2.mjs"), "utf8");
const spec = (src.match(/import \{[^}]*\} from "(\.\.\/engine\/endcard\.mjs)"/) || [])[1] || "";
check("basira_v2.mjs imports the resolver", Boolean(spec), spec || "no import");
check("and the import resolves", Boolean(spec) && fs.existsSync(path.resolve(here, spec)), spec);
check("and the assemble stage no longer tests the bare ep.endCard", !/if \(EP\.endCard\) \{/.test(src));
check("and it appends the card the strict resolver returned", /resolveEndCardStrict\(EP, \{/.test(src) && /parts\.push\(norm\)/.test(src));

console.log(`\nendcard_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
