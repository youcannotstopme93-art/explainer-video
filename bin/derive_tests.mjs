#!/usr/bin/env node
/* Shots come from the plate, elements from the narration. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { deriveShots, deriveElements } from "../engine/derive.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "derive-"));

/* two different pictures back to back: one cut at 2s */
const plate = path.join(dir, "plate.mp4");
spawnSync("ffmpeg", ["-v", "error", "-y",
  "-f", "lavfi", "-i", "color=c=black:s=320x180:r=25:d=2",
  "-f", "lavfi", "-i", "color=c=white:s=320x180:r=25:d=2",
  "-filter_complex", "[0][1]concat=n=2:v=1:a=0[v]", "-map", "[v]", "-pix_fmt", "yuv420p", plate]);

const shots = await deriveShots(plate, { seconds: 4 });
t("a hard cut is found", shots.length === 2, JSON.stringify(shots.map((s) => [s.start, s.end])));
t("the cut lands at 2s", shots[1] && Math.abs(shots[1].start - 2) < 0.2, String(shots[1] && shots[1].start));
t("shots cover the plate", shots.length && Math.abs(shots[shots.length - 1].end - 4) < 0.2);

const els = deriveElements({
  block: "b01",
  titles: [{ text: "1590", in: 0.3, out: 2.8 }, { text: "راجل نزل من مركب", in: 3, out: 5 }],
  words: [{ text: "في", start: 0.1 }, { text: "سنة", start: 0.4 }, { text: "1590", start: 0.9 }],
});
t("a number in the narration becomes an element", els.length === 1 && els[0].text === "1590", JSON.stringify(els.map((e) => e.text)));
t("it is a proposal, not approved content", els[0].status === "proposal");
t("it is anchored to the spoken word", els[0].anchor && els[0].anchor.word === "1590" && Math.abs(els[0].anchor.at - 0.9) < 0.01, JSON.stringify(els[0].anchor));
t("a title with no number yields nothing", deriveElements({ titles: [{ text: "راجل نزل من مركب", in: 0, out: 2 }], words: [] }).length === 0);

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
