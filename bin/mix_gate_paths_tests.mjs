#!/usr/bin/env node
/* A path on the command line resolves where the caller can see it, and a missing
 * file is a clean refusal, never a stack trace inside Promise.all.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const root = process.cwd();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mixpaths-"));
const film = path.join(dir, "episode.mp4");
spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=220:duration=2", "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:d=2", "-map", "1:v", "-map", "0:a", "-c:v", "libx264", "-c:a", "aac", "-shortest", film]);

const run = (...args) => spawnSync("node", ["bin/mix_gate.mjs", ...args], { cwd: root, encoding: "utf8" });
let r = run(dir, `--film=${film}`);
t("an absolute film path is used as given", !/No such file or directory/.test(`${r.stdout}${r.stderr}`), (r.stdout || r.stderr).trim().split("\n").slice(-1)[0].slice(0, 90));

const rel = path.relative(root, film);
r = run(dir, `--film=${rel}`);
t("a path relative to the command's directory is found", !/No such file/.test(`${r.stdout}${r.stderr}`), (r.stdout || r.stderr).trim().split("\n").slice(-1)[0].slice(0, 90));

r = run(dir, "--film=does_not_exist.mp4");
const out = `${r.stdout}${r.stderr}`;
t("a missing file is a clean refusal", r.status === 2 && /no film at/.test(out), out.trim().split("\n")[0].slice(0, 90));
t("a missing file does not throw a stack trace", !/at async Promise\.all/.test(out));

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
