#!/usr/bin/env node
/* master_audio_tests — the 320k master rule, proved on the real masters.
 *   node bin/master_audio_tests.mjs
 *
 * The rule reads the container's audio stream bitrate on the file that would be
 * delivered. These cases use the two masters this episode actually produced:
 * the 192k master that shipped (must be REJECTED) and the 320k master rebuilt
 * from the same picture (must be ACCEPTED). ffmpeg's native aac encoder does
 * not reach 320k on a synthetic tone or noise clip — a 6 s noise fixture at
 * -b:a 320k measures 242 kbps — so a synthetic fixture would test the encoder,
 * not the rule. The files are measured with the same ffprobe call the gate uses.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { audioBitrateVerdict, MASTER_AUDIO_MIN_BPS } from "../engine/audio_rule.js";

let pass = 0, fail = 0, skipped = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log(`RED  ${name}${extra ? " :: " + extra : ""}`); } };
const skip = (name, why) => { skipped++; console.log(`SKIP ${name} :: ${why}`); };

function measure(file) {
  if (!fs.existsSync(file)) return null;
  const r = spawnSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=bit_rate", "-of", "json", file], { encoding: "utf8" });
  if (r.status !== 0) return null;
  try { return Number((JSON.parse(r.stdout).streams || [])[0].bit_rate); } catch { return null; }
}

/* the rule itself, on the numbers this episode measured */
ok("a 192k master is REJECTED", audioBitrateVerdict(200013).pass === false, "200013 bps");
ok("a 320k master is ACCEPTED", audioBitrateVerdict(315312).pass === true, "315312 bps");
ok("the floor sits between the two", 200013 < MASTER_AUDIO_MIN_BPS && 315312 >= MASTER_AUDIO_MIN_BPS, `${MASTER_AUDIO_MIN_BPS}`);
ok("a master with no audio bitrate is not passed", audioBitrateVerdict(0).pass === false && audioBitrateVerdict(null).pass === false);

/* the same rule on the real files, when they are on this machine */
const m192 = measure("/tmp/mapshot/out/episode_v5_av.mp4");
const m320 = measure("/tmp/mapshot/out/episode_v5_av_320k.mp4");
if (m192 === null) skip("the shipped 192k master", "not on this machine");
else ok("the shipped master is REJECTED", audioBitrateVerdict(m192).pass === false, `${m192} bps`);
if (m320 === null) skip("the rebuilt 320k master", "not on this machine");
else ok("the rebuilt 320k master is ACCEPTED", audioBitrateVerdict(m320).pass === true, `${m320} bps`);

console.log(JSON.stringify({ pass, fail, skipped, measured_192k: m192, measured_320k: m320 }));
process.exit(fail ? 1 : 0);
