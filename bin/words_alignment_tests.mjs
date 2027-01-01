#!/usr/bin/env node
/* words_alignment_tests — the build runs on one pinned, complete, measured alignment.
 *
 *   node bin/words_alignment_tests.mjs
 *
 * Owner's rules (1 Jan 2027): no estimated times, no word counted as timed just
 * because it has a start and an end, no build without the file the episode pins,
 * and no build on a file that is not the pinned one.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS } from "./constitution_v2.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const rec = (n, pass, d) => { results.push(pass); console.log(`${pass ? "PASS" : "FAIL"}  ${n} — ${d}`); };
const rule = { threshold: { max_untimed_words: 0 } };

const complete = [
  { text: "أ", start: 0.1, end: 0.4, status: "exact" },
  { text: "ب", start: 0.5, end: 0.9, status: "exact" },
  { text: "ج", start: 1.0, end: 1.4, status: "exact" },
];
const mk = (toks, { pin = true, name = "words_aligned_test.json" } = {}) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "align-"));
  const file = path.join(d, name);
  if (toks) fs.writeFileSync(file, JSON.stringify({ tokens: toks }));
  const sha = toks ? crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex") : "0".repeat(64);
  const ep = pin ? { wordsAlignment: { file: name, sha256: sha } } : {};
  return { epDir: d, ep };
};
const run = (ctx) => CHECKS.check_words_alignment({ ...ctx, rule, systemDir: ROOT });

const r1 = await run(mk(complete));
rec("a complete, pinned alignment PASSes", r1.result === "PASS", `${r1.result} · ${r1.detail}`);

const r2 = await run(mk([...complete, { text: "د", status: "unverified" }]));
rec("one word with no time FAILs", r2.result === "FAIL" && /1 of 4/.test(r2.detail), `${r2.result} · ${r2.detail}`);

const r3 = await run(mk(null));
rec("a missing file FAILs", r3.result === "FAIL" && /not there/.test(r3.detail), `${r3.result} · ${r3.detail}`);

const stale = mk(complete);
stale.ep.wordsAlignment.sha256 = "1".repeat(64);
const r4 = await run(stale);
rec("a file that is not the pinned one FAILs", r4.result === "FAIL" && /not the pinned file/.test(r4.detail), `${r4.result} · ${r4.detail}`);

const r5 = await run(mk([...complete, { text: "ه", start: 1.5, end: 1.8, status: "exact", estimated: true }]));
rec("an estimated time FAILs", r5.result === "FAIL" && /estimated/.test(r5.detail), `${r5.result} · ${r5.detail}`);

const r6 = await run(mk(complete, { pin: false }));
rec("no pin FAILs", r6.result === "FAIL" && /pins no wordsAlignment/.test(r6.detail), `${r6.result} · ${r6.detail}`);

/* the real episode, on the file it pins */
const realEp = JSON.parse(fs.readFileSync(path.join(ROOT, "projects", "roanoke_v6", "episode.json"), "utf8"));
const r7 = await run({ epDir: path.join(ROOT, "projects", "roanoke_v6"), ep: realEp });
rec("Roanoke's own pinned alignment is complete", r7.result === "PASS", `${r7.result} · ${r7.detail}`);


/* the content/function distinction (owner, 1 Jan 2027 23:15): the law binds
 * content words at 100%; a function word may stay unverified only when it is
 * named, and it may never carry a title. */
const law = { threshold: { max_untimed_content_words: 0, max_untimed_function_words: null } };
const runLaw = (ctx) => CHECKS.check_words_alignment({ ...ctx, rule: law, systemDir: ROOT });

const fnTok = { text: "في", status: "unverified", kind: "function" };
const r8 = await runLaw(mk([...complete, fnTok]));
rec("a named function word with no time may stay unverified", r8.result === "PASS" && /function word/.test(r8.detail) && r8.detail.includes("في"), `${r8.result} · ${r8.detail}`);

const r9 = await runLaw(mk([...complete, { text: "وايت", status: "unverified", kind: "content" }]));
rec("an unmeasured content word FAILs", r9.result === "FAIL" && /no measured time/.test(r9.detail) && r9.detail.includes("وايت"), `${r9.result} · ${r9.detail}`);

const r10 = await runLaw(mk([...complete, { text: "في", status: "unverified" }]));
rec("a word with no kind is treated as content and FAILs", r10.result === "FAIL", `${r10.result} · ${r10.detail}`);


const r11 = await runLaw(mk([...complete, { text: "من", status: "FUNCTION_UNRESOLVED", kind: "function" }]));
rec("a FUNCTION_UNRESOLVED word is allowed and named", r11.result === "PASS" && r11.detail.includes("من") && /function word/.test(r11.detail), `${r11.result} · ${r11.detail}`);

const r12 = await runLaw(mk([...complete, { text: "من", status: "FUNCTION_UNRESOLVED" }]));
rec("FUNCTION_UNRESOLVED without kind=function still FAILs", r12.result === "FAIL", `${r12.result} · ${r12.detail}`);

console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
