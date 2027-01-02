#!/usr/bin/env node
/* The master audio rule measures the stream that ships.
 *
 * Independent review (2 Jan 2027): a film whose audio really measured 128 kbps
 * passed because build_settings.json claimed 448k — the rule had started judging a
 * file anyone can edit instead of the master.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mast-"));

/* a film with a real audio bitrate, and a settings file that may claim anything */
const film = (kbps, name, codec = "aac") => {
  const f = path.join(dir, name);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "anoisesrc=d=3:c=pink:r=48000", "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:d=3",
    "-map", "1:v", "-map", "0:a", "-c:v", "libx264", "-ac", "2", "-c:a", codec,
    ...(codec === "pcm_s16le" ? [] : ["-b:a", `${kbps}k`]), "-shortest", f]);
  return f;
};
const settings = (kbps) => fs.writeFileSync(path.join(dir, "build_settings.json"), JSON.stringify({ audio: { bitrate_k: kbps } }));
const ctx = (f) => ({ film: f, outDir: dir });

/* the native ffmpeg AAC encoder tops out near 287k, so a lossless master is the
   honest way to build a film that genuinely carries the floor */
const good = film(448, "good.mov", "pcm_s16le");
settings(448);
let r = await CHECKS.check_master_audio_320k(ctx(good));
t("a 448k master with a 448k request passes", r.result === "PASS", r.detail);

const low = film(128, "low.mp4");
settings(448);
r = await CHECKS.check_master_audio_320k(ctx(low));
t("a 128k file claiming 448k fails", r.result === "FAIL", r.detail);
t("the refusal names both numbers", /128|1[0-9][0-9] kbps/.test(r.detail) && /448k/.test(r.detail), r.detail);

settings(192);
r = await CHECKS.check_master_audio_320k(ctx(low));
t("a 192k request fails on its own", r.result === "FAIL" && /asked for 192k/.test(r.detail), r.detail);

settings(null);
r = await CHECKS.check_master_audio_320k(ctx(good));
/* RF-20 (owner, 2 Jan 2027): a missing record is not a measurement that failed —
 * the rule cannot answer, so it says UNVERIFIED. UNVERIFIED still blocks delivery:
 * a mandatory rule that is not PASS is not approved. */
t("an unrecorded request is UNVERIFIED, not FAIL", r.result === "UNVERIFIED", r.detail);
t("and the UNVERIFIED names what is missing", /no requested audio bitrate|unproven/i.test(r.detail), r.detail);

fs.writeFileSync(path.join(dir, "empty.mp4"), "");
r = await CHECKS.check_master_audio_320k({ film: path.join(dir, "empty.mp4"), outDir: dir });
t("an unreadable film is UNVERIFIED, not a pass", r.result === "UNVERIFIED", r.detail);

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
