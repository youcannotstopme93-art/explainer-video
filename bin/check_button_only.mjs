#!/usr/bin/env node
/* Run ONLY the subscribe-button rule against a real episode and film.
 *   node bin/check_button_only.mjs <episode-dir> [--film PATH] [--duration SECONDS]
 * The film defaults to <episode-dir>/out/episode.mp4. Nothing is written.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { CHECKS, loadConstitution } from "./constitution_v2.mjs";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
const epDir = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const film = path.resolve(opt("film", path.join(epDir, "out", "episode.mp4")));
const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
let duration = Number(opt("duration", NaN));
if (!Number.isFinite(duration)) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", film], { encoding: "utf8" });
  duration = Number(String(r.stdout).trim());
}
if (!fs.existsSync(film)) {
  // say the film is missing instead of reporting a verdict computed from a
  // duration of zero, which reads like a defect in the episode
  console.log(`\nSUBSCRIBE_BUTTON: UNVERIFIED — no film at ${film} — the button cannot be checked without the picture`);
  process.exit(1);
}
const doc = loadConstitution(path.join(SYSTEM, "config", "constitution.json"));
const rule = doc.rules.find((r) => r.id === "SUBSCRIBE_BUTTON");
console.log(`episode  ${path.join(epDir, "episode.json")}`);
console.log(`film     ${film} ${fs.existsSync(film) ? `(${fs.statSync(film).size} bytes)` : "(NOT FOUND)"}`);
console.log(`duration ${duration}s · declared subscribe ${JSON.stringify(ep.subscribe)}`);
const out = await CHECKS["check_subscribe"]({ rule, epDir, ep, film, duration, outDir: path.join(epDir, "out") });
console.log(`\nSUBSCRIBE_BUTTON: ${out.result} — ${out.detail}`);
// a verdict that is not PASS is not a successful run
if (out.result !== "PASS") process.exitCode = 1;
