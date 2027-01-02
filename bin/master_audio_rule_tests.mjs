#!/usr/bin/env node
/* The master audio floor is judged against the recorded request, and an unrecorded
 * request is a FAIL — a rule that can never pass is not a rule.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mast-"));
const film = path.join(dir, "episode.mp4");
spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=200:duration=2", "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:d=2", "-map", "1:v", "-map", "0:a", "-c:v", "libx264", "-c:a", "aac", "-b:a", "448k", "-shortest", film]);
const writeSettings = (audio) => fs.writeFileSync(path.join(dir, "build_settings.json"), JSON.stringify(audio === null ? {} : { audio }));
const ctx = { film, outDir: dir };

writeSettings({ bitrate_k: 448 });
let r = await CHECKS.check_master_audio_320k(ctx);
t("a 448k request passes even when the signal compresses low", r.result === "PASS", r.detail);

writeSettings({ bitrate_k: 192 });
r = await CHECKS.check_master_audio_320k(ctx);
t("a 192k request fails", r.result === "FAIL", r.detail);

writeSettings(null);
r = await CHECKS.check_master_audio_320k(ctx);
t("an unrecorded request fails", r.result === "FAIL" && /unproven/.test(r.detail), r.detail);

fs.writeFileSync(path.join(dir, "nofilm.mp4"), "");
r = await CHECKS.check_master_audio_320k({ film: path.join(dir, "nofilm.mp4"), outDir: dir });
t("an unreadable film is UNVERIFIED, not a pass", r.result === "UNVERIFIED", r.detail);

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
