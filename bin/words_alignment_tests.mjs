#!/usr/bin/env node
/* words_alignment_tests — an alignment with an untimed word stops the build.
 *
 *   node bin/words_alignment_tests.mjs
 *
 * The owner's rule (1 Jan 2027): a title or an element placed on a file with
 * estimated times lands in the wrong place, and that reaches the film. So the
 * file itself has to be complete before anything is placed on it.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS } from "./constitution_v2.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const rec = (n, pass, d) => { results.push(pass); console.log(`${pass ? "PASS" : "FAIL"}  ${n} — ${d}`); };
const rule = { threshold: { max_untimed_words: 0 } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "align-"));
const write = (name, toks) => { const d2 = fs.mkdtempSync(path.join(dir, "ep-")); fs.writeFileSync(path.join(d2, name), JSON.stringify({ tokens: toks })); return d2; };
const run = (epDir) => CHECKS.check_words_alignment({ epDir, rule, systemDir: ROOT });

const complete = [
  { text: "أ", start: 0.1, end: 0.4, status: "exact" },
  { text: "ب", start: 0.5, end: 0.9, status: "exact" },
  { text: "ج", start: 1.0, end: 1.4, status: "exact" },
];
const threeUntimed = [
  ...complete,
  { text: "د", status: "unverified", reason: "no_match_in_window" },
  { text: "ه", status: "unverified", reason: "no_match_in_window" },
  { text: "و", status: "unverified", reason: "no_match_in_window" },
];

const r1 = await run(write("words_aligned_test.json", complete));
rec("a file where every word has a time PASSes", r1.result === "PASS", `${r1.result} · ${r1.detail}`);

const r2 = await run(write("words_aligned_test.json", threeUntimed));
rec("a file with three untimed words FAILs", r2.result === "FAIL" && /3 of 6/.test(r2.detail), `${r2.result} · ${r2.detail}`);

const r3 = await run(fs.mkdtempSync(path.join(dir, "empty-")));
rec("an episode with no alignment is UNVERIFIED, never PASS", r3.result === "UNVERIFIED", `${r3.result} · ${r3.detail}`);

/* the real episode, on the file it actually uses */
const r4 = await run(path.join(ROOT, "projects", "roanoke_v6"));
rec("Roanoke's own alignment is complete", r4.result === "PASS", `${r4.result} · ${r4.detail}`);

console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
