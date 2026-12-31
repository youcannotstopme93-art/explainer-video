#!/usr/bin/env node
/* chunk_black_tests — the black check must tell a black chunk from a picture.
 *
 * A check that only ever says PASS is not a check. This builds two six-second
 * chunks, one black and one a moving test pattern, and requires the checker to
 * fail the black one and pass the clean one. A second run over only the clean
 * chunk must exit 0, so a checker that fails everything is caught too.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHECK = path.join(HERE, "chunk_black.mjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "blackchk-"));
let failures = 0;
const ok = (name) => console.log(`ok   ${name}`);
const bad = (name, why) => { failures++; console.log(`FAIL ${name}: ${why}`); };

const clip = (file, src) => spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", src,
  "-t", "6", "-r", "30", "-pix_fmt", "yuv420p", "-c:v", "libx264", file]);

const mixed = path.join(tmp, "mixed");
fs.mkdirSync(mixed);
if (clip(path.join(mixed, "b01_000000.mp4"), "color=c=black:s=320x180:r=30").status !== 0) bad("fixture", "could not encode the black clip");
if (clip(path.join(mixed, "b02_000000.mp4"), "testsrc=size=320x180:rate=30").status !== 0) bad("fixture", "could not encode the picture clip");

const r1 = spawnSync("node", [CHECK, mixed, "--json"], { encoding: "utf8" });
let doc = null;
try { doc = JSON.parse(r1.stdout); } catch { doc = null; }
if (!doc) bad("mixed", `no JSON from the checker: ${r1.stderr.slice(0, 200)}`);
else {
  const b01 = doc.rows.find((r) => r.block === "b01");
  const b02 = doc.rows.find((r) => r.block === "b02");
  if (r1.status !== 1) bad("mixed exit", `a black chunk did not fail the check (exit ${r1.status})`);
  else ok("mixed exit 1");
  if (!b01 || b01.pass) bad("black chunk", "the black chunk was not flagged");
  else if (b01.black_seconds < 5) bad("black measured", `black seconds measured ${b01.black_seconds}, expected about 6`);
  else ok(`black chunk flagged (${b01.black_seconds}s)`);
  if (!b02 || !b02.pass) bad("picture chunk", "a moving test pattern was called black");
  else ok("picture chunk passes");
}

const clean = path.join(tmp, "clean");
fs.mkdirSync(clean);
clip(path.join(clean, "b02_000000.mp4"), "testsrc=size=320x180:rate=30");
const r2 = spawnSync("node", [CHECK, clean], { encoding: "utf8" });
if (r2.status !== 0) bad("clean exit", `a clean set exited ${r2.status}`);
else ok("clean set exits 0");

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} FAILURE(S)` : "\n0 failures");
process.exit(failures ? 1 : 0);
