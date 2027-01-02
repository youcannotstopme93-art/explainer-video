#!/usr/bin/env node
/* Reproduction of CR-07: the cue sheet is the episode's own file.
 *
 *   node bin/evidence/repro_CR-07.mjs [--tree=<dir>]
 *
 * Builds a project whose own sfx-cues.json carries one cue while out/sfx-cues.json
 * is empty, then asks check_sfx_tracks which sheet it read. It exits 1 when the
 * check reports "0 cues" — the defect, it read the output folder — and 0 when it
 * reports the cue it was given.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const tree = path.resolve((process.argv.find((a) => a.startsWith("--tree=")) || "").split("=")[1] || ROOT);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cr07-"));
fs.cpSync(path.join(ROOT, "projects", "second_test"), dir, { recursive: true });
fs.writeFileSync(path.join(dir, "sfx-cues.json"), JSON.stringify({ cues: [{ at: 1, id: "thunder", gain_db: -6 }] }, null, 1));
fs.writeFileSync(path.join(dir, "out", "sfx-cues.json"), JSON.stringify({ cues: [] }, null, 1));

const { CHECKS } = await import(path.join(tree, "bin", "constitution_v2.mjs"));
const r = await CHECKS.check_sfx_tracks({ systemDir: tree, epDir: dir, outDir: path.join(dir, "out"), rule: { threshold: null } });
const zero = /has 0 cues/.test(String(r.detail));
console.log(`tree ${tree}`);
console.log(`check_sfx_tracks → ${r.result} | ${String(r.detail).slice(0, 120)}`);
console.log(zero ? "DEFECT: the check read out/sfx-cues.json, not the episode's own sheet" : "the check read the episode's own cue sheet");
fs.rmSync(dir, { recursive: true, force: true });
process.exit(zero ? 1 : 0);
