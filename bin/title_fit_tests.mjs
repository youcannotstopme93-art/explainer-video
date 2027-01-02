#!/usr/bin/env node
/* title_fit_tests — the rule that keeps a title inside the frame, both ways.
 * A check that has never refused anything has not been proven, so this carries a
 * positive case (a title that fits) and negative cases (a clipped title, a
 * document that grew, a title off the top). */
import { titleFitViolations } from './title_fit_check.mjs';
let pass = 0, fail = 0;
const rec = (name, ok, detail) => { if (ok) { pass++; console.log(`PASS  ${name}`); } else { fail++; console.log(`FAIL  ${name} — ${detail}`); } };

const inside = [{ block: 'b01', index: 0, docW: 1920, boxes: [{ l: 302, r: 1634, t: 587, b: 801 }] }];
rec('a title inside the frame PASSes', titleFitViolations(inside).length === 0, JSON.stringify(titleFitViolations(inside)));

const twoLines = [{ block: 'b20', index: 9, docW: 1920, boxes: [{ l: 296, r: 1670, t: 596, b: 700 }, { l: 320, r: 1640, t: 702, b: 810 }] }];
rec('two lines, both inside the frame, PASS', titleFitViolations(twoLines).length === 0, JSON.stringify(titleFitViolations(twoLines)));

const clippedLeft = [{ block: 'b27', index: 0, docW: 1920, boxes: [{ l: -91, r: 1920, t: 702, b: 842 }] }];
rec('a title that starts left of the frame FAILs', titleFitViolations(clippedLeft).length === 1, JSON.stringify(titleFitViolations(clippedLeft)));

const clippedRight = [{ block: 'b31', index: 2, docW: 1920, boxes: [{ l: 3, r: 1921, t: 596, b: 800 }] }];
rec('a title that ends right of the frame FAILs', titleFitViolations(clippedRight).length === 1, JSON.stringify(titleFitViolations(clippedRight)));

const grew = [{ block: 'b27', index: 0, docW: 2491, boxes: [{ l: 0, r: 1920, t: 702, b: 842 }] }];
rec('a document wider than the frame FAILs (the RTL stage shift)', titleFitViolations(grew).length === 1, JSON.stringify(titleFitViolations(grew)));

const high = [{ block: 'b02', index: 1, docW: 1920, boxes: [{ l: 400, r: 1520, t: -20, b: 80 }] }];
rec('a title above the frame FAILs', titleFitViolations(high).length === 1, JSON.stringify(titleFitViolations(high)));

const low = [{ block: 'b02', index: 1, docW: 1920, boxes: [{ l: 400, r: 1520, t: 1000, b: 1090 }] }];
rec('a title below the frame FAILs', titleFitViolations(low).length === 1, JSON.stringify(titleFitViolations(low)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
