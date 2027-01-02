#!/usr/bin/env node
/* runsh_order_test — the version lock runs before anything is built, and a
 * refused lock stops the build dead.
 *   node bin/runsh_order_test.mjs
 *
 * Copies the tree to a temp dir, corrupts one locked file, runs scripts/run.sh
 * there, and asserts the run stopped at the lock: non-zero exit, REFUSED in the
 * output, and no measure_build output at all.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log(`RED  ${n}${e ? " :: " + e : ""}`); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "runsh-order-"));
const tree = path.join(dir, "tree");
fs.mkdirSync(tree);
/* only what run.sh reads. The whole tree is hundreds of megabytes of tracked
 * media under projects/, and exporting it for every case is what made this test
 * run past its own limit; the code, the config, the engine and the registry are
 * all the lock and the measure/gate steps touch. */
const PATHS = ["scripts", "bin", "config", "engine", "registry", "package.json", "VERSIONS.lock"];
const ar = spawnSync("git", ["archive", "HEAD", ...PATHS], { cwd: ROOT, maxBuffer: 1 << 28 });
ok("the tree was exported", ar.status === 0, String(ar.status));
const un = spawnSync("tar", ["-x", "-C", tree], { input: ar.stdout, maxBuffer: 1 << 28 });
ok("the tree was extracted", un.status === 0, String(un.status));

/* one locked file changed: the lock must refuse before any build step */
const target = path.join(tree, "config", "constitution.json");
fs.appendFileSync(target, "\n");
const epDir = path.join(dir, "ep");
fs.mkdirSync(epDir);

const run = spawnSync("sh", [path.join(tree, "scripts", "run.sh"), epDir, "--only=measure"], { encoding: "utf8", cwd: tree, timeout: 120000 });
const out = (run.stdout || "") + (run.stderr || "");
ok("the run exits non-zero when the lock refuses", run.status !== 0, `exit ${run.status}`);
ok("the lock says REFUSED", /REFUSED/.test(out), out.slice(0, 200));
/* the lock table itself lists bin/measure_build.mjs, so the marker has to be
 * measure_build's own output line, not the word "measure" anywhere. */
ok("the build never started (no measure_build output)", !/\[measure\]|MEASURED\b|blocks measured/i.test(out), out.slice(0, 200));
ok("the refusal names the changed file", /config\/constitution\.json/.test(out), out.slice(0, 300));
console.log(JSON.stringify({ pass, fail, dir }));
process.exit(fail ? 1 : 0);
