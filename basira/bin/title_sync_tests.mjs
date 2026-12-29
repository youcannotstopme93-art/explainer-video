#!/usr/bin/env node
/* The ±3 s keyword rule for titles, pinned by positive and negative cases.
 *
 * The owner approved this rule on 2026-12-29: a title is a set of keywords, not
 * a sentence; every word must be spoken, in the title's order, inside ±3 s of
 * the moment the title appears; the words need not be contiguous. A missing
 * word, a wrong order, or a word outside the window is a FAIL.
 *
 * This test drives the real check in bin/constitution_v2.mjs with synthetic
 * alignments, so an edit that widens the rule turns these cases green and this
 * file fails.
 *
 *   node bin/title_sync_tests.mjs
 */
import { CHECKS } from "./constitution_v2.mjs";

const rule = { id: "TITLE_SYNC", threshold: 0.25, window_s: 3 };

// a spoken line: word, start
const line = (pairs) => pairs.map(([text, start], i) => ({ i, text, start, end: start + 0.4 }));

const spoken = line([
  ["في", 0.0], ["سنة", 1.0], ["1590", 2.0], ["جون", 5.0], ["وايت", 5.6],
  ["حاكم", 7.5], ["المستعمرة", 8.1], ["و", 12.0], ["جون", 20.0], ["تاني", 20.6],
]);

const ctx = (titles, words = spoken) => ({ titles, words, rule });

const cases = [
  { name: "positive: keywords in order inside the window", titles: [{ text: "جون وايت", blockStart: 0, in: 5.0 }], want: "PASS" },
  { name: "positive: keywords need not be contiguous", titles: [{ text: "جون حاكم", blockStart: 0, in: 5.2 }], want: "PASS" },
  { name: "negative: a word that is not spoken at all", titles: [{ text: "جون سميث", blockStart: 0, in: 5.0 }], want: "FAIL" },
  { name: "negative: the words spoken, order reversed", titles: [{ text: "وايت جون", blockStart: 0, in: 5.0 }], want: "FAIL" },
  { name: "negative: the title shifted out of the window", titles: [{ text: "جون وايت", blockStart: 0, in: 15.0 }], want: "FAIL" },
  { name: "negative: a repeated word, the far occurrence only", titles: [{ text: "جون تاني", blockStart: 0, in: 5.0 }], want: "FAIL" },
  { name: "positive: a repeated word, the near occurrence", titles: [{ text: "جون تاني", blockStart: 0, in: 20.0 }], want: "PASS" },
  { name: "negative: one keyword outside the window", titles: [{ text: "جون حاكم المستعمرة", blockStart: 0, in: 5.0 }], want: "FAIL" },
];

let bad = 0;
for (const c of cases) {
  const out = await CHECKS.check_title_sync(ctx(c.titles));
  const ok = out.result === c.want;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${c.name.padEnd(52)} want ${c.want} got ${out.result} — ${String(out.detail).slice(0, 90)}`);
}

if (bad) {
  console.error(`\nTITLE SYNC TESTS FAILED: ${bad} of ${cases.length} cases do not behave as the approved rule says`);
  process.exit(1);
}
console.log(`\nTITLE SYNC TESTS PASS: ${cases.length}/${cases.length} — a missing word, a reversed order, a shifted window and a repeated word all FAIL`);
