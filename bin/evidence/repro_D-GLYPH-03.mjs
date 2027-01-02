#!/usr/bin/env node
/* Reproduction of D-GLYPH-03 on the parent commit's own code.
 *
 *   node bin/evidence/repro_D-GLYPH-03.mjs [--parent=66d0459]
 *
 * The suite that covers this defect (bin/glyph_rect_tests.mjs) imports functions
 * the fix itself added, so on the parent it fails at import — which proves the
 * tool was missing, not that the defect was there. This script loads the parent
 * commit's engine/title_ink.mjs as it shipped and runs its own measurement on a
 * frame built by its own grayWithBars: a 60 px title and a 120 px counter in the
 * same band, both appearing at the same moment.
 *
 * exit 1 — the parent's instrument reports the counter as title ink (the defect).
 * exit 0 — the measurement inside the title's own box reports the title alone.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const parent = (process.argv.find((a) => a.startsWith("--parent=")) || "").split("=")[1] || "66d0459";
const src = spawnSync("git", ["show", `${parent}:engine/title_ink.mjs`], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
if (src.status !== 0) { console.error(`no engine/title_ink.mjs at ${parent}`); process.exit(2); }
const tmp = path.join(os.tmpdir(), `title_ink_${parent.replace(/[^a-z0-9]/gi, "")}.mjs`);
fs.writeFileSync(tmp, src.stdout);
const OLD = await import(`file://${tmp}`);
const NOW = await import(path.join(ROOT, "engine", "title_ink.mjs"));

const W = 1920, H = 1080;
const TITLE = { top: 700, height: 60, x: 600, width: 700 };
const COUNTER = { top: 600, height: 120, x: 1200, width: 300 };
const gap = OLD.grayWithBars(W, H, []);
const now = OLD.grayWithBars(W, H, [TITLE, COUNTER]);

/* the parent's measurement: the band, no box */
const oldH = OLD.inkHeightFromDelta(now, gap, W, H);
/* the fixed measurement: inside the title's own rectangle */
const box = { x: TITLE.x, y: TITLE.top, w: TITLE.width, h: TITLE.height };
const crop = NOW.cropGray(now, W, H, box);
const cropGap = NOW.cropGray(gap, W, H, box);
const newH = NOW.inkHeightFromDelta(crop.g, cropGap.g, crop.w, crop.h);

console.log(`parent ${parent}: the band measures ${oldH.height} px for a ${TITLE.height} px title with a ${COUNTER.height} px counter beside it`);
console.log(`inside the title's own box: ${newH.height} px`);
const defect = oldH.height !== TITLE.height;
const fixed = newH.height === TITLE.height;
console.log(defect ? "DEFECT REPRODUCED on the parent: the counter counts as title ink" : "the parent measured the title alone");
console.log(fixed ? "the fixed measurement returns the title's own height" : "the fixed measurement is still wrong");
process.exit(defect && fixed ? 1 : 0);
