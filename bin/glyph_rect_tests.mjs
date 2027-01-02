#!/usr/bin/env node
/* D-GLYPH-03: the title's ink is measured inside the title's own box, and the gap frame
 * carries no title. A counter that shares the band must not change the number. */
import { inkHeightFromDelta, titleBoxFromGray, gapMoment, cropGray } from "../engine/title_ink.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const W = 1920, H = 520;
const frame = (bars, bg = 20, gold = 210) => {
  const g = new Uint8Array(W * H).fill(bg);
  for (const b of bars) for (let y = b.top; y < b.top + b.height; y++) for (let x = b.x; x < b.x + b.width; x++) if (y < H && x < W) g[y * W + x] = gold;
  return g;
};
const plate = frame([]);

/* a title alone: its box is its own ink, and the height inside it is the title's height */
const titleOnly = frame([{ top: 120, height: 100, x: 700, width: 500 }]);
const box = titleBoxFromGray(titleOnly, W, H, 140);
t("the title's box is found on the expected layer", box && box.w === 500 && box.h === 100, JSON.stringify(box));
t("a title alone measures its own height", inkHeightFromDelta(titleOnly, plate, W, H).height === 100);

/* a counter in the same band, outside the title's box: the box is unchanged and so is
 * the height measured inside it */
const withCounter = frame([{ top: 120, height: 100, x: 700, width: 500 }, { top: 300, height: 180, x: 120, width: 300 }]);
/* the expected layer holds only the title; the film holds the title and the counter */
const c2 = cropGray(withCounter, W, H, box);
t("the band-wide measure is inflated by the counter", inkHeightFromDelta(withCounter, plate, W, H).height > 150, String(inkHeightFromDelta(withCounter, plate, W, H).height));
t("inside the title's box the counter does not count", inkHeightFromDelta(c2.g, cropGray(plate, W, H, box).g, c2.w, c2.h).height === 100, String(inkHeightFromDelta(c2.g, cropGray(plate, W, H, box).g, c2.w, c2.h).height));

/* the gap frame avoids every title */
const titles = [{ in: 0, out: 0.7 }, { in: 0.8, out: 2.0 }];
const gap = gapMoment(titles, titles[0], 8);
t("the gap frame for the first title is outside both titles", gap > 2.0 || gap < 0, String(gap));
const gap2 = gapMoment(titles, titles[1], 8);
t("and for the second too", !(gap2 >= 0.75 && gap2 <= 2.05), String(gap2));

process.exit(fails ? 1 : 0);
