#!/usr/bin/env node
/* element_dwell_tests — the timing rule, proved on real cases.
 *   node bin/element_dwell_tests.mjs
 */
import { dwellVerdict, readingSeconds } from "../engine/dwell_rule.js";

let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log(`RED  ${n}${e ? " :: " + e : ""}`); } };

const tokens = [
  { text: "والكلمة", start: 10.0, end: 10.4 },
  { text: "اللي", start: 10.4, end: 10.7 },
  { text: "سابوها", start: 10.7, end: 11.6 },
  { text: "كانت", start: 11.7, end: 12.0 },
  { text: "إجابة", start: 12.0, end: 13.0 },
];
const src = { line: "s:1", text: "والكلمة اللي سابوها كانت إجابة" };

/* 1: too short for its own text */
const short = { id: "e.short", type: "table", in: 0.5, out: 1.2, source: src, data: { columns: ["سابوها"], rows: [["كلمة واحدة"]] } };
const v1 = dwellVerdict(short, 10.0, tokens);
ok("an element shorter than its reading time is rejected", v1.problems.some((p) => p.kind === "TOO_SHORT"), JSON.stringify(v1.problems).slice(0, 160));

/* 2: long enough to read, but leaves before the sentence ends */
const cut = { id: "e.cut", type: "counter", in: 0.5, out: 2.0, source: src, data: { value: "115" } };
const v2 = dwellVerdict(cut, 10.0, tokens);
ok("an element that leaves before its sentence ends is rejected", v2.problems.some((p) => p.kind === "CUT_BEFORE_SENTENCE"), JSON.stringify(v2.problems).slice(0, 160));

/* 3: compliant */
const good = { id: "e.good", type: "counter", in: 0.5, out: 3.5, source: src, data: { value: "115" } };
const v3 = dwellVerdict(good, 10.0, tokens);
ok("a compliant element passes", v3.problems.length === 0, JSON.stringify(v3.problems));

/* 4: a sentence that is not in the alignment is unmapped, never a pass on that count */
const unknown = { id: "e.unmapped", type: "counter", in: 0.5, out: 3.5, source: { line: "s:2", text: "كلام مش موجود" }, data: { value: "5" } };
const v4 = dwellVerdict(unknown, 10.0, tokens);
ok("an unmapped sentence is reported as unmapped", v4.sentence === "unmapped");

/* 5: the reading rule scales with the text and has hard bounds */
ok("reading time grows with the text", readingSeconds("كلمة ".repeat(5)) < readingSeconds("كلمة ".repeat(12)), `${readingSeconds("كلمة ".repeat(5))} vs ${readingSeconds("كلمة ".repeat(12))}`);
/* Owner decision 2026-12-31 (320654791): no fixed minimum and no fixed maximum.
 * The reading time is a rate — 0.09 s per glyph plus a 0.5 s settling beat — and an
 * element must cover its own reading time and the whole of the sentence it
 * explains. These two replace the old floor and ceiling checks, which the owner
 * removed: they are the same property measured without a house number. */
ok("the reading time is the rate itself, with no floor", Math.abs(readingSeconds("أ") - (0.09 + 0.5)) < 1e-9);
ok("and no ceiling: a long text reads long", readingSeconds("x".repeat(400)) > 6.0);
ok("and it scales with the text", readingSeconds("x".repeat(40)) > readingSeconds("x".repeat(4)));

console.log(JSON.stringify({ pass, fail }));
process.exit(fail ? 1 : 0);
