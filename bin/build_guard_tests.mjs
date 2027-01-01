#!/usr/bin/env node
/* The build's own alignment guard, tested on real project dirs.
 *
 *   node bin/build_guard_tests.mjs
 *
 * Owner's law (1 Jan 2027 23:15): the 100% rule binds content words. A function
 * word may stay unverified — FUNCTION_UNRESOLVED — named and never anchoring.
 * The build used to stop on all of them; these two cases pin the behaviour.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const results = [];
const rec = (name, pass, detail) => { results.push(pass); console.log(`${pass ? "PASS" : "FAIL"}  ${name} — ${detail}`); };

const mk = (tokens) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "build-guard-"));
  const f = path.join(d, "words.json");
  fs.writeFileSync(f, JSON.stringify({ tokens }));
  const sha = crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
  fs.writeFileSync(path.join(d, "episode.json"), JSON.stringify({ id: "bg", fps: 30, wordsAlignment: { file: "words.json", sha256: sha }, blocks: [] }));
  return d;
};
const run = (d) => {
  const r = spawnSync(process.execPath, [path.join(HERE, "basira.mjs"), d, "--only=encode"], { encoding: "utf8" });
  return `${r.stdout || ""}${r.stderr || ""}`;
};
const exact = { text: "وايت", start: 1, end: 1.4, status: "exact", kind: "content" };

const a = run(mk([exact, { text: "في", status: "FUNCTION_UNRESOLVED", kind: "function" }]));
rec("a named function word does not stop the build", !/words alignment incomplete/.test(a) && /function word\(s\) unverified/.test(a),
  a.split("\n").find((l) => /alignment|incomplete/.test(l)) || a.slice(0, 120));

const b = run(mk([exact, { text: "إنجلترا", status: "unverified", kind: "content" }]));
rec("an unmeasured content word stops the build", /words alignment incomplete: 1 of 2/.test(b) && /إنجلترا/.test(b),
  b.split("\n").find((l) => /incomplete/.test(l)) || b.slice(0, 120));

console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
