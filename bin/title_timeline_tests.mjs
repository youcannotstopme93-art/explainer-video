#!/usr/bin/env node
/* title_timeline_tests — a title's window has to be inside its block, after its own
 * start, and not on screen at the same time as the next title.
 *
 * Three real defects were found by these checks on projects/roanoke_v6:
 *  - six titles with a negative `in` (their first word is spoken before the block
 *    cut), which made the episode fail preflight and refused every render;
 *  - eighteen pairs of overlapping titles, two titles on screen at once;
 *  - one title whose window ran past its block's end and was cut.
 *
 * Each check is proven to refuse a planted case before it is trusted on the real
 * episode: a check that has never failed proves nothing.
 *
 * Usage: node bin/title_timeline_tests.mjs [--episode path/to/episode.json]
 * Exit 0 when every check holds, 1 otherwise.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const epArg = argv.indexOf("--episode");
const EPISODE = epArg >= 0 ? path.resolve(argv[epArg + 1]) : path.join(ROOT, "projects", "roanoke_v6", "episode.json");

const results = [];
const rec = (name, pass, detail) => {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name} — ${detail}`);
};

/* the three checks, as pure functions over an episode object, so the planted
 * negatives run the very same code as the real episode */
const blockSeconds = (b) => Number(b.seconds) || 30;

function negativeIn(ep) {
  const bad = [];
  for (const b of ep.blocks || []) {
    for (const t of b.titles || []) {
      if (Number(t.in) < 0) bad.push(`${b.id} «${t.text}» in ${t.in}`);
      const at = t.anchor && t.anchor.at;
      if (at != null && (Number(at) < 0 || Number(at) > blockSeconds(b))) bad.push(`${b.id} «${t.text}» anchor.at ${at}`);
    }
  }
  return bad;
}

function outAfterIn(ep) {
  const bad = [];
  for (const b of ep.blocks || []) for (const t of b.titles || [])
    if (!(Number(t.out) > Number(t.in))) bad.push(`${b.id} «${t.text}» out ${t.out} <= in ${t.in}`);
  return bad;
}

function pastBlockEnd(ep) {
  const bad = [];
  for (const b of ep.blocks || []) for (const t of b.titles || [])
    if (Number(t.out) > blockSeconds(b) + 1e-9) bad.push(`${b.id} «${t.text}» out ${t.out} > block ${blockSeconds(b)}`);
  return bad;
}

function overlaps(ep) {
  const rows = [];
  for (const b of ep.blocks || []) {
    const a0 = Number(b.audioStart) || 0;
    for (const t of b.titles || []) rows.push({ block: b.id, text: t.text, a: a0 + Number(t.in), o: a0 + Number(t.out) });
  }
  rows.sort((x, y) => x.a - y.a);
  const bad = [];
  for (let i = 0; i + 1 < rows.length; i++) {
    const p = rows[i], c = rows[i + 1];
    if (c.a < p.o - 1e-9)
      bad.push(`${p.block} «${p.text}» ${p.o.toFixed(2)} overlaps ${c.block} «${c.text}» ${c.a.toFixed(2)} by ${(p.o - c.a).toFixed(2)}s`);
  }
  return bad;
}

const clone = (ep) => JSON.parse(JSON.stringify(ep));
const ep = JSON.parse(fs.readFileSync(EPISODE, "utf8"));
const titles = (ep.blocks || []).reduce((n, b) => n + (b.titles || []).length, 0);

/* ---- the real episode ---------------------------------------------------- */
const rNeg = negativeIn(ep), rOrd = outAfterIn(ep), rEnd = pastBlockEnd(ep), rOvl = overlaps(ep);
rec("every title starts inside its block", rNeg.length === 0, `${titles} titles · ${rNeg.length} bad${rNeg.length ? ": " + rNeg.slice(0, 4).join(" | ") : ""}`);
rec("every title ends after it starts", rOrd.length === 0, `${rOrd.length} bad${rOrd.length ? ": " + rOrd.slice(0, 3).join(" | ") : ""}`);
rec("no title runs past its block's end", rEnd.length === 0, `${rEnd.length} bad${rEnd.length ? ": " + rEnd.slice(0, 3).join(" | ") : ""}`);
rec("no two titles are on screen at once", rOvl.length === 0, `${rOvl.length} overlap(s)${rOvl.length ? ": " + rOvl.slice(0, 4).join(" | ") : ""}`);

/* ---- planted negatives ---------------------------------------------------
 * Each check runs against a tiny synthetic episode with exactly one planted fault,
 * so a refusal is exactly one problem and the count itself is the proof. */
const FIXTURE = {
  blocks: [
    { id: "t01", seconds: 30, audioStart: 0, titles: [
      { text: "a", in: 1, out: 3 },
      { text: "b", in: 5, out: 7 },
    ] },
    { id: "t02", seconds: 30, audioStart: 30, titles: [
      { text: "c", in: 1, out: 3 },
    ] },
  ],
};
const plant = (mutate) => { const e = JSON.parse(JSON.stringify(FIXTURE)); mutate(e); return e; };

{
  const clean = negativeIn(FIXTURE);
  rec("the synthetic fixture itself is clean", clean.length === 0, `${clean.length} problem(s)`);
  const hit = negativeIn(plant((e) => { e.blocks[0].titles[0].in = -0.5; e.blocks[0].titles[0].anchor = { at: -0.5 }; }));
  rec("a title starting before its block is refused", hit.length === 2, hit.join(" | ") || "(not refused)");
}
{
  const hit = outAfterIn(plant((e) => { e.blocks[0].titles[0].out = 1; }));
  rec("a title that does not advance in time is refused", hit.length === 1, hit.join(" | ") || "(not refused)");
}
{
  const hit = pastBlockEnd(plant((e) => { e.blocks[0].titles[1].out = 30.4; }));
  rec("a title running past the block end is refused", hit.length === 1, hit.join(" | ") || "(not refused)");
}
{
  const hit = overlaps(plant((e) => { e.blocks[0].titles[1].in = 2.7; e.blocks[0].titles[1].out = 5; }));
  rec("two titles on screen at once are refused", hit.length === 1, hit.join(" | ") || "(not refused)");
}

console.log(`\n${results.filter((r) => r.pass).length}/${results.length} passed  (episode: ${path.relative(ROOT, EPISODE) || EPISODE})`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
