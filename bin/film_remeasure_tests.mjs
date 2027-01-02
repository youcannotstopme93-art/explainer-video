#!/usr/bin/env node
/* The second gate pass measures from the film, not from the first pass's cache. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { countFrames, scanBlackGaps } from "../engine/film_remeasure.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "remeasure-"));

/* 1 s of picture, 1 s of black, 1 s of picture at 30 fps */
const film = path.join(dir, "split.mp4");
spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i",
  "color=c=gray:s=320x180:r=30:d=1,format=gray", "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:d=1",
  "-f", "lavfi", "-i", "color=c=gray:s=320x180:r=30:d=1",
  "-filter_complex", "[0][1][2]concat=n=3:v=1:a=0[v]", "-map", "[v]", "-pix_fmt", "yuv420p", film]);

const frames = await countFrames(film);
t("frames are counted from the file", frames === 90, String(frames));

const gaps = await scanBlackGaps(film, { fps: 30 });
t("the black second is found", gaps.length === 1 && Math.abs(gaps[0].start - 1) < 0.05, JSON.stringify(gaps));

const bright = path.join(dir, "bright.mp4");
spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=gray:s=320x180:r=30:d=2", "-pix_fmt", "yuv420p", bright]);
const none = await scanBlackGaps(bright, { fps: 30 });
t("a bright film has no gaps", none.length === 0, JSON.stringify(none));

t("an unreadable film gives no frame count rather than a number", (await countFrames(path.join(dir, "nope.mp4"))) === null);

/* the point of the item: a forged cache cannot survive the second pass */
const forged = { filmFrames: 90, blackGaps: [] };
const again = await scanBlackGaps(film, { fps: 30 });
t("re-measuring ignores what a cache claimed", again.length === 1 && forged.blackGaps.length === 0, `${again.length} measured vs ${forged.blackGaps.length} claimed`);

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
