#!/usr/bin/env node
/* A title whose glyph height is known, walked through the measure.
 *
 * The reviewer's median for the real titles was 125 px against an approved window of
 * 93–112. Before the titles could be blamed, the instrument had to be asked what it
 * reads for a glyph of a declared height. This file is that answer, kept as the
 * reference: a 100 px bar reads 100. It reads 140 when the measure trusts absolute
 * brightness over a bright plate — which is how a real title's cluster grew — and 100
 * when it is measured against the same frame with no title.
 */
import fs from "node:fs";
import path from "node:path";
import { inkHeightFromGray, inkHeightFromDelta } from "../engine/title_ink.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

const W = 1920, H = 520;
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const bar = (top, h, x = 200, w = 600) => ({ top, height: h, x, width: w });

/* the fixture: a 100 px glyph on a plain plate */
const plain = inkHeightFromGray(inkFrame([bar(100, 100)]), W, H);
t("a 100 px glyph reads 100", plain.height === 100, String(plain.height));

/* a thin gold rule 38 px above the glyph is a separate run, not part of it */
t("a 2 px rule 38 px above is not counted", inkHeightFromGray(inkFrame([bar(60, 2, 0, 1920), bar(100, 100)]), W, H).height === 100);

/* two title lines: the measure reports the tallest line, not the cluster */
t("two lines 100 and 70 read 100", inkHeightFromGray(inkFrame([bar(100, 100), bar(220, 70)]), W, H).height === 100);

/* the defect the absolute measure carries: a bright plate band joins the glyph */
const plateBand = [bar(29, 65, 0, 1920)]; /* rows 29-93: 6 px above the glyph at 100 */
const absolute = inkHeightFromGray(inkFrame([...plateBand, bar(100, 100)], { gold: 210 }), W, H);
t("absolute brightness over a bright plate inflates the glyph (the 125 px shape)", absolute.height > 100, String(absolute.height));
const delta = inkHeightFromDelta(inkFrame([...plateBand, bar(100, 100)], { gold: 210 }), inkFrame(plateBand, { gold: 210 }), W, H);
t("measured against the same plate, the same glyph reads 100", delta.height === 100, String(delta.height));

/* Owner, 2 Jan 2027: a case that describes the defect is not a guard against it.
 * The absolute measure returning 171 is the defect happening; the suite has to
 * fail when the build measures that way. Two guards: the production path in
 * bin/titlecheck.mjs must call the plate-cancelling measure, and the number the
 * absolute path produces must not be the number the production path accepts. */
{
  const src = fs.readFileSync(path.join(ROOT, "bin", "titlecheck.mjs"), "utf8");
  t("the build measures with the plate-cancelling delta, not the absolute threshold",
    /inkHeightFromDelta/.test(src) && !/inkHeightFromGray/.test(src),
    /inkHeightFromGray/.test(src) ? "titlecheck calls inkHeightFromGray" : "titlecheck does not call inkHeightFromDelta");
  t("the absolute path's number is not the number the build accepts",
    absolute.height !== delta.height && delta.height === 100,
    `absolute ${absolute.height} · delta ${delta.height}`);
}

/* a frame with no title reads nothing */
t("an empty band reads no height", inkHeightFromDelta(inkFrame(plateBand, { gold: 210 }), inkFrame(plateBand, { gold: 210 }), W, H).height === null);

function inkFrame(bars, { bg = 20, gold = 210 } = {}) {
  const g = new Uint8Array(W * H).fill(bg);
  for (const b of bars) for (let y = b.top; y < b.top + b.height && y < H; y++) for (let x = b.x; x < b.x + b.width && x < W; x++) g[y * W + x] = gold;
  return g;
}

process.exit(fails ? 1 : 0);
