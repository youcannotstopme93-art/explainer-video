#!/usr/bin/env node
/* Is this package complete? A missing file the code reads is not a small thing:
 * it turns every later run into a crash, and a crash looks like a bad film.
 *   node bin/preflight.mjs
 * Exits non-zero and names every missing file. Reads only; writes nothing.
 */
import fs from "node:fs";
import path from "node:path";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const required = [
  "config/constitution.json",
  "config.json",
  "engine/block.html",
  "engine/browser.mjs",
  "engine/glyphcheck.html",
  "engine/map.js",
  "engine/maptest.html",
  "engine/motion.js",
  "engine/scene.html",
  "engine/server.mjs",
  "engine/sfx-map.json",
  "engine/templates.js",
  "assets/logo130.png",
  "assets/sfx/manifest.json",
  "bin/constitution.mjs",
  "bin/basira.mjs",
  "bin/gate_selftest.mjs",
];
/* A package is the system, not an episode: requiring a project inside it made the
 * system depend on Roanoke's folder and broke the clean-room claim (owner rule,
 * 2 Jan 2027). Episodes are checked by the episode's own preflight. */
const missing = required.filter((rel) => !fs.existsSync(path.join(SYSTEM, rel)));
console.log(`PREFLIGHT — ${SYSTEM}`);
console.log(`${required.length} required files, ${required.length - missing.length} present, ${missing.length} missing`);
for (const rel of required) console.log(`${fs.existsSync(path.join(SYSTEM, rel)) ? "ok  " : "MISSING"} ${rel}`);
if (missing.length) {
  console.log(`\nINCOMPLETE: ${missing.length} file(s) the code reads are not in the package — ${missing.join(", ")}`);
  process.exitCode = 1;
} else {
  console.log("\nCOMPLETE: every file the code reads is present");
}
