#!/usr/bin/env node
/* frames_cover_tests — a plate shorter than its block must fill the block.
 *
 * The v6 render decoded each plate once at its own length: a ten-second stock
 * clip behind a thirty-second block left twenty seconds of empty canvas, and the
 * film went black behind every element and title past ten seconds. This test
 * builds a four-second plate for an eight-second block, runs the real frames
 * stage, and requires the decoded count to be the block's own length at the
 * plate's frame rate — not the plate's.
 *
 * It also requires the stage to refuse a block it cannot cover, so a future
 * decode that stops short fails loudly instead of rendering black.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILDER = path.join(HERE, "basira_v2.mjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "framescover-"));
let failures = 0;
const ok = (name) => console.log(`ok   ${name}`);
const bad = (name, why) => { failures++; console.log(`FAIL ${name}: ${why}`); };

const plate = path.join(tmp, "plate.mp4");
const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=25",
  "-t", "4", "-pix_fmt", "yuv420p", "-c:v", "libx264", plate]);
if (made.status !== 0) { bad("fixture", "could not encode the plate"); process.exit(1); }

/* the build runs on one pinned, complete alignment before it decodes a frame.
 * The fixture carries one, so this test measures the frames stage and not a
 * missing pin. */
const alignment = JSON.stringify({ tokens: [{ text: "نار", start: 0.5, end: 1.0, status: "exact", kind: "content" }] });
fs.writeFileSync(path.join(tmp, "words.json"), alignment);
const episode = {
  id: "frames_cover", fps: 30, width: 320, height: 180, approvedAudio: "none", endCardSeconds: 0,
  wordsAlignment: { file: "words.json", sha256: crypto.createHash("sha256").update(alignment).digest("hex") },
  blocks: [{ id: "b01", plate: "plate.mp4", seconds: 8, srcFps: 25, titles: [], elements: [] }],
};
fs.writeFileSync(path.join(tmp, "episode.json"), JSON.stringify(episode, null, 1));

const r = spawnSync("node", [BUILDER, tmp, "--only=frames"], { encoding: "utf8", timeout: 120000 });
const dir = path.join(tmp, "out", "frames", "b01");
const got = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith("f_")).length : 0;
const want = Math.ceil(8 * 25);   // the block's length at the plate's frame rate

if (r.status !== 0) bad("frames stage", `exited ${r.status}: ${(r.stderr || r.stdout || "").slice(-300)}`);
else if (got !== want) bad("plate covers the block", `${got} frames decoded, ${want} needed (a 4s plate behind an 8s block)`);
else ok(`plate loops to cover the block (${got} frames for 8s at 25 fps)`);

/* a plate that cannot be decoded at all must fail the stage, not render black */
fs.rmSync(plate, { force: true });
fs.rmSync(path.join(tmp, "out"), { recursive: true, force: true });
const r2 = spawnSync("node", [BUILDER, tmp, "--only=frames"], { encoding: "utf8", timeout: 60000 });
if (r2.status === 0) bad("missing plate", "a block with no plate on disk did not fail the stage");
else ok("missing plate fails the stage");

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} FAILURE(S)` : "\n0 failures");
process.exit(failures ? 1 : 0);
