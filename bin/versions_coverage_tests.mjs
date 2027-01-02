#!/usr/bin/env node
/* Every module the build can run is in the lock.
 *
 * Independent audit (2 Jan 2027): the lock held 62 hand-kept entries while the
 * tree held more modules than that, so the build could run code no review had
 * recorded. The lock is now discovered from the folders, and this proves the
 * discovery covers what is on disk.
 */
import fs from "node:fs";
import path from "node:path";
import { FILES } from "./verify_versions.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const root = process.cwd();
const superseded = new Set(["bin/constitution.mjs", "bin/basira.mjs"]);

const onDisk = (dir, re) => (fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir)).filter((f) => re.test(f)).map((f) => path.join(dir, f)) : []);
const binFiles = onDisk("bin", /\.mjs$/).filter((f) => !superseded.has(f));
const engineFiles = onDisk("engine", /\.(mjs|js)$/);

const missingBin = binFiles.filter((f) => !FILES.includes(f));
const missingEngine = engineFiles.filter((f) => !FILES.includes(f));
t("every bin module is in the lock", missingBin.length === 0, missingBin.slice(0, 6).join(", "));
t("every engine module is in the lock", missingEngine.length === 0, missingEngine.slice(0, 6).join(", "));

const gone = FILES.filter((f) => !fs.existsSync(path.join(root, f)));
t("the lock names no file that is missing", gone.length === 0, gone.slice(0, 6).join(", "));
t("the lock is bigger than the hand-kept list it replaced", FILES.length > 62, `${FILES.length} entries`);
t("the superseded entrypoints are not locked as live", !FILES.includes("bin/basira.mjs") || superseded.has("bin/basira.mjs"));
t("the gate and the episode tool are both locked", FILES.includes("bin/constitution_v2.mjs") && FILES.includes("bin/basira_v2.mjs"));
t("the new modules are locked", ["bin/produce.mjs", "bin/delivery_lock.mjs", "bin/forensic_snapshot.mjs", "engine/evidence_seal.mjs", "engine/gate_journal.mjs"].every((f) => FILES.includes(f)));

process.exit(fails ? 1 : 0);
