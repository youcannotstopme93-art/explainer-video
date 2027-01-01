#!/usr/bin/env node
/* title_gap_rule_tests — the owner's law of 1 Jan 2027: at most 5 seconds between
 * one title's end and the next title's start on the episode's real timeline, and
 * zero overlap between any two titles. The law is in config/constitution.json
 * (rule TITLE_GAP) and is measured by engine/title_timeline.js.
 *
 *   node bin/title_gap_rule_tests.mjs
 *
 * The positive and negative cases run the constitution's own check, so what is
 * proven here is the rule the gate applies, not a copy of it.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS } from "./constitution_v2.mjs";
import { MAX_TITLE_GAP_SECONDS, MAX_TITLE_OVERLAP_SECONDS, titleTimeline } from "../engine/title_timeline.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const rec = (name, pass, detail) => {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name} — ${detail}`);
};

const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "constitution.json"), "utf8"));
const rule = doc.rules.find((r) => r.id === "TITLE_GAP");
const th = (rule && rule.threshold) || {};

rec("the constitution carries the rule", Boolean(rule) && rule.type === "mandatory", rule ? `${rule.id} · ${rule.type} · ${rule.check}` : "(missing)");
rec("the law says 5 s and zero overlap", Number(th.max_gap_seconds) === 5 && Number(th.max_overlap_seconds) === 0, JSON.stringify(th));
rec("the module's numbers are the law's numbers",
  MAX_TITLE_GAP_SECONDS === Number(th.max_gap_seconds) && MAX_TITLE_OVERLAP_SECONDS === Number(th.max_overlap_seconds),
  `module ${MAX_TITLE_GAP_SECONDS}/${MAX_TITLE_OVERLAP_SECONDS} vs law ${th.max_gap_seconds}/${th.max_overlap_seconds}`);
rec("the rule is wired to a check that exists", Boolean(rule) && typeof CHECKS[rule.check] === "function", rule && rule.check);

/* a two-block synthetic episode: block t02 starts at 30 s */
const ep = (t1out, t2in, extra = {}) => ({
  blocks: [
    { id: "t01", seconds: 30, audioStart: 0, titles: [{ text: "a", in: 1, out: t1out }] },
    { id: "t02", seconds: 30, audioStart: 30, titles: [{ text: "b", in: t2in, out: t2in + 2 }] },
    ...(extra.blocks || []),
  ],
});
const run = (episode, threshold, epDir = null) => CHECKS.check_title_gap({ ep: episode, rule: { threshold }, systemDir: ROOT, epDir });

{
  const r = await run(ep(20, 5), th);                    // 35 - 20 = 15 s gap
  rec("a 15 s gap FAILs", r.result === "FAIL", `${r.result} · ${r.detail}`);
}
{
  const r = await run(ep(25, 0.5), th);                  // 30.5 - 25 = 5.5 s gap
  rec("a 5.5 s gap FAILs", r.result === "FAIL", `${r.result} · ${r.detail}`);
}
{
  const r = await run(ep(24.9, 0), th);                  // 30 - 24.9 = 5.1 s gap
  rec("a 5.1 s gap FAILs", r.result === "FAIL", `${r.result} · ${r.detail}`);
}
{
  const r = await run(ep(25, 0), th);                    // 30 - 25 = 5.0 s gap, exactly on the limit
  rec("a gap of exactly 5 s passes", r.result === "PASS", `${r.result} · ${r.detail}`);
}
{
  const r = await run(ep(25.1, 0), th);                  // 30 - 25.1 = 4.9 s
  rec("a 4.9 s gap passes", r.result === "PASS", `${r.result} · ${r.detail}`);
}
{
  const r = await run(ep(31, 0.5), th);                  // b starts at 30.5 while a runs to 31
  rec("an overlap FAILs", r.result === "FAIL" && /overlap/.test(r.detail), `${r.result} · ${r.detail}`);
}
{
  /* the number is read from the rule, not baked into the check */
  const r6 = await run(ep(25, 0.5), { max_gap_seconds: 6, max_overlap_seconds: 0 });
  const r5 = await run(ep(25, 0.5), { max_gap_seconds: 5, max_overlap_seconds: 0 });
  rec("the same 5.5 s gap passes under a 6 s rule and fails under the 5 s rule",
    r6.result === "PASS" && r5.result === "FAIL", `6 s: ${r6.result} · 5 s: ${r5.result}`);
}
{
  const r = await run({ blocks: [] }, th);
  rec("an episode with no titles is UNVERIFIED, never PASS", r.result === "UNVERIFIED", `${r.result} · ${r.detail}`);
}

/* the real episode, measured by the same timeline */
{
  const real = JSON.parse(fs.readFileSync(path.join(ROOT, "projects", "roanoke_v6", "episode.json"), "utf8"));
  const tl = titleTimeline(real);
  const over = tl.gaps.filter((g) => g.gap > MAX_TITLE_GAP_SECONDS);
  const r = await run(real, th, path.join(ROOT, "projects", "roanoke_v6"));
  rec("Roanoke itself passes the law",
    r.result === "PASS",
    `${tl.titles.length} titles · longest gap ${tl.max_gap.toFixed(2)}s · ${over.length} gap(s) over ${MAX_TITLE_GAP_SECONDS}s · ${tl.overlaps.length} overlap(s)`);
}


/* silence is not an excuse: the law is measured on the episode's clock, and a
 * stretch with no words at all is still a stretch with no title on screen.
 * narratedSeconds is reported beside every gap as a diagnostic and never
 * relaxes the limit (owner, 1 Jan 2027: 5 s max, zero overlap, no softening). */
{
  const epSilent = { blocks: [
    { id: "s01", seconds: 30, audioStart: 0, titles: [{ text: "a", in: 1, out: 2 }] },
    { id: "s02", seconds: 30, audioStart: 30, titles: [{ text: "b", in: 0.5, out: 2.5 }] },
  ] };
  // a gap of 28.5 s with no spoken words inside it at all
  const tlSilent = titleTimeline(epSilent, []);
  const rSilent = await run(epSilent, th);
  rec("a silent stretch is still a gap and FAILs",
    tlSilent.max_gap > MAX_TITLE_GAP_SECONDS && rSilent.result === "FAIL",
    `max_gap ${tlSilent.max_gap.toFixed(2)}s · narrated ${tlSilent.gaps[0].narrated} · ${rSilent.result}`);

  // the same stretch with a few spoken words in the middle: the clock gap is the
  // same, so it still FAILs — a short speech break never splits or excuses it
  const toks = [{ text: "x", start: 10, end: 10.4 }, { text: "y", start: 11, end: 11.3 }];
  const tlWords = titleTimeline(epSilent, toks);
  const rWords = await run(epSilent, th);
  rec("a short speech break inside the gap does not excuse it",
    tlWords.max_gap > MAX_TITLE_GAP_SECONDS && rWords.result === "FAIL",
    `max_gap ${tlWords.max_gap.toFixed(2)}s · narrated ${tlWords.gaps[0].narrated} · ${rWords.result}`);
}

console.log(`\n${results.filter((r) => r.pass).length}/${results.length} passed`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
