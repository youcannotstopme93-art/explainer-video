#!/usr/bin/env node
/* codeDigest names the code that ran — not the tests of it.
 *
 *   node bin/code_digest_tests.mjs
 *
 * Independent review (2 Jan 2027): the digest covered every file in bin, engine and
 * config, tests included, so adding one test invalidated every stored measurement
 * and every seal — and a digest that changes when nothing that runs has changed
 * teaches people to ignore it.
 *
 *   1. adding a test file does not change the digest;
 *   2. changing a runtime file does change it — the control;
 *   3. a tree missing one of the directories still yields a digest.
 * A tree that digests its tests fails 1.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { codeDigest } from "../engine/gate_journal.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "code-digest-"));
const root = path.join(dir, "code");
for (const d of ["bin", "engine", "config"]) {
  const src = path.join(process.cwd(), d);
  if (fs.existsSync(src)) fs.cpSync(src, path.join(root, d), { recursive: true });
}

const a = codeDigest(root);
fs.writeFileSync(path.join(root, "bin", "probe_tests.mjs"), "// a test, not the code\n");
const b = codeDigest(root);
t("adding a test file does not change the digest", a === b, `${a} → ${b}`);

const runtime = path.join(root, "engine", "title_ink.mjs");
const target = fs.existsSync(runtime) ? runtime : path.join(root, "engine", "probe.mjs");
const before = codeDigest(root);
fs.appendFileSync(target, "\n// a comment in a runtime file is still a change to the code that runs\n");
const after = codeDigest(root);
t("changing a runtime file changes the digest", before !== after, `${path.basename(target)}: ${before} → ${after}`);

const bare = path.join(dir, "bare");
fs.mkdirSync(path.join(bare, "bin"), { recursive: true });
fs.writeFileSync(path.join(bare, "bin", "one.mjs"), "export const one = 1;\n");
let bareOk = false, bareDetail = "";
try { bareOk = typeof codeDigest(bare) === "string" && codeDigest(bare).length === 12; bareDetail = codeDigest(bare); }
catch (e) { bareDetail = e.message; }
t("a tree missing two of the three directories still yields a digest", bareOk, bareDetail);

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${fails === 0 ? "all cases pass" : fails + " case(s) failed"}`);
process.exit(fails ? 1 : 0);
