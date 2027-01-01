/* A title is coverage. The gap rule says no 20 s stretch with nothing on
 * screen; it used to look at elements only, so a block carried by titles failed
 * for having them. Both directions are driven here. */
import { uncoveredSpans } from "../engine/gate_limits.js";

let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} — ${JSON.stringify(d)}`); } };

ok("a block covered only by titles has no gap",
  JSON.stringify(uncoveredSpans([[0, 10], [10, 20]], 20)) === "[]", uncoveredSpans([[0, 10], [10, 20]], 20));
ok("a block with nothing on screen reports the whole stretch",
  JSON.stringify(uncoveredSpans([], 25)) === "[[0,25,25]]", uncoveredSpans([], 25));
ok("titles and elements together leave only the real hole",
  JSON.stringify(uncoveredSpans([[0, 5], [12, 20]], 20)) === "[[5,12,7]]", uncoveredSpans([[0, 5], [12, 20]], 20));
ok("a hole over the 20 s limit is reported with its length",
  uncoveredSpans([[0, 2], [25, 30]], 30)[0][2] === 23, uncoveredSpans([[0, 2], [25, 30]], 30));

/* the gate must actually use it for titles, not only elements */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const gate = fs.readFileSync(path.join(ROOT, "bin", "elements_gate.mjs"), "utf8");
ok("the gate feeds titles into the coverage spans", /\.\.\.\(b\.titles \|\| \[\]\)\.map\(\(t\) => \[t\.in, t\.out\]\)/.test(gate), gate.slice(0, 0));
ok("and no longer computes gaps from elements alone", !/const spans = els\.map\(/.test(gate));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
