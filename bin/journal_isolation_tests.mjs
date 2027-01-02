#!/usr/bin/env node
/* A journalled verdict is only valid for the inputs that produced it.
 *
 * Independent audit (2 Jan 2027): the journal key covered the film, episode.json,
 * the constitution and the settings — not the code, not the sidecars, not the
 * mode. So a rule added after the journal was written, a check that had just been
 * fixed, or a sidecar that had just been deleted, all came back with the old
 * answer; and a fast run's half-block measurement could be replayed by a delivery
 * run. This proves the key now moves with the code and the mode, and that a
 * delivery run cannot resume from an earlier run's journal.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { codeDigest, journalName, inputsDigest } from "../engine/gate_journal.mjs";

let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "journal-iso-"));
fs.mkdirSync(path.join(dir, "bin"));
fs.mkdirSync(path.join(dir, "engine"));
fs.mkdirSync(path.join(dir, "config"));
fs.writeFileSync(path.join(dir, "bin", "a.mjs"), "export const a = 1;\n");
fs.writeFileSync(path.join(dir, "engine", "b.js"), "export const b = 1;\n");
fs.writeFileSync(path.join(dir, "config", "constitution.json"), '{"rules":[]}\n');

const first = codeDigest(dir);
check("the code digest is stable for the same files", codeDigest(dir) === first, first);

fs.writeFileSync(path.join(dir, "bin", "a.mjs"), "export const a = 2;\n");
const afterCode = codeDigest(dir);
check("a changed check file changes the code digest", afterCode !== first, `${first} -> ${afterCode}`);

fs.writeFileSync(path.join(dir, "config", "constitution.json"), '{"rules":[{"id":"X"}]}\n');
const afterCons = codeDigest(dir);
check("a changed constitution file changes the code digest", afterCons !== afterCode, `${afterCode} -> ${afterCons}`);

fs.writeFileSync(path.join(dir, "bin", "new_check.mjs"), "export const c = 1;\n");
const afterNew = codeDigest(dir);
check("a new check file changes the code digest", afterNew !== afterCons, `${afterCons} -> ${afterNew}`);

const parts = { ep: "e", cons: "c", settings: "s", code: afterNew };
const full = journalName("film123456789", { ...parts, mode: "full" });
const fast = journalName("film123456789", { ...parts, mode: "fast" });
check("a fast run and a delivery run never share a journal", full !== fast, `${full} vs ${fast}`);

const otherCode = journalName("film123456789", { ...parts, code: "0".repeat(12), mode: "full" });
check("a journal from different code is a different journal", full !== otherCode, `${full} vs ${otherCode}`);

const runA = journalName("film123456789", { ...parts, mode: "full", run: "1000" });
const runB = journalName("film123456789", { ...parts, mode: "full", run: "2000" });
check("two delivery runs never share a journal path", runA !== runB, `${runA} vs ${runB}`);

check("the same inputs give the same digest", inputsDigest(parts) === inputsDigest({ ...parts }), inputsDigest(parts));
check("a missing part is not the same as an empty one", inputsDigest({ ep: "e" }) !== inputsDigest({ ep: "e", cons: "c" }));

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
