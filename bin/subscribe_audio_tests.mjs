#!/usr/bin/env node
/* subscribe_audio_tests — the subscribe click has to be audible on the film.
 *   node bin/subscribe_audio_tests.mjs
 * Builds two short fixtures with ffmpeg: one carries a click 1 s in, the other is
 * flat. The same check the gate runs is called on both.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CHECKS } from "./constitution_v2.mjs";

let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log(`RED  ${n}${e ? " :: " + e : ""}`); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sub-audio-"));

function build(file, withClick) {
  /* a quiet bed, and on the click fixture a loud short burst one second in */
  const args = ["-y", "-v", "error",
    "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:duration=4",
    "-f", "lavfi", "-i", "sine=frequency=220:duration=4:sample_rate=48000"];
  if (withClick) args.push("-f", "lavfi", "-i", "sine=frequency=900:duration=0.12:sample_rate=48000");
  args.push("-map", "0:v");
  if (withClick) {
    args.push("-filter_complex", "[1:a]volume=0.05[bed];[2:a]volume=0.9,adelay=1000|1000[click];[bed][click]amix=inputs=2:duration=first:normalize=0[a]",
      "-map", "[a]");
  } else {
    args.push("-filter_complex", "[1:a]volume=0.05[a]", "-map", "[a]");
  }
  args.push("-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "320k", "-t", "4", file);
  return spawnSync("ffmpeg", args, { encoding: "utf8" }).status === 0;
}

const withClick = path.join(dir, "with_click.mp4");
const flat = path.join(dir, "flat.mp4");
ok("the click fixture was built", build(withClick, true));
ok("the flat fixture was built", build(flat, false));

const r1 = await CHECKS.check_subscribe_audio({ film: withClick, duration: 4, subscribeMoments: [1.0] });
ok("a film with the click PASSes", r1.result === "PASS", r1.detail);
const r2 = await CHECKS.check_subscribe_audio({ film: flat, duration: 4, subscribeMoments: [1.0] });
ok("a film with no click FAILs", r2.result === "FAIL", r2.detail);
const r3 = await CHECKS.check_subscribe_audio({ film: path.join(dir, "nope.mp4"), duration: 4, subscribeMoments: [1] });
ok("a missing film is UNVERIFIED, never a pass", r3.result === "UNVERIFIED", r3.detail);

console.log(JSON.stringify({ pass, fail }));
process.exit(fail ? 1 : 0);
