#!/usr/bin/env node
/* A journal belongs to the inputs and the code that produced it.
 *
 *   node bin/journal_key_tests.mjs [--project projects/second_test]
 *
 * Driven end to end through the real gate in its resume mode (--gate-fast, the
 * only mode that may reuse a journal), on a copy of a real project:
 *   1. two runs with the same inputs reuse one journal name — the resume is real,
 *      so case 2 is not passing merely because reuse was switched off;
 *   2. the same episode written with different bytes produces a different journal
 *      name — a changed input does not inherit the old answers;
 *   3. the code digest changes when the code changes — a verdict computed by other
 *      code cannot be replayed.
 * A tree that names the journal after the film alone fails 2: the same name comes
 * back after the input has changed. A tree without a code digest fails 3.
 *
 * The gate verdict on this project is FAIL and the runs exit 1; the subject here is
 * the journal key, not the verdict, so exit codes are recorded and not asserted.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const argv = process.argv.slice(2);
const pi = argv.indexOf("--project");
const PROJECT = path.resolve(process.cwd(), pi > -1 ? argv[pi + 1] : "projects/second_test");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "journal-key-"));
const work = path.join(dir, "p");
fs.cpSync(PROJECT, work, { recursive: true });
const out = path.join(work, "out");
/* start from no journal at all, so every name counted here was written by this test */
for (const f of fs.readdirSync(out)) if (/^gate_pass1_.*\.(jsonl|state\.json)$/.test(f)) fs.rmSync(path.join(out, f));
const names = () => [...new Set(fs.readdirSync(out)
  .filter((f) => /^gate_pass1_.*\.jsonl$/.test(f))
  .map((f) => f.replace(/_pass2\.jsonl$/, ".jsonl")))].sort();
/* the entry that owns the journal: basira_v2 is the gate build in this tree */
const ENTRY = ["bin/basira_v2.mjs", "bin/basira.mjs"].find((f) => fs.existsSync(f));
console.log(`entry ${ENTRY} · project ${path.relative(process.cwd(), PROJECT)}`);
const runFast = () => {
  const r = spawnSync("node", [ENTRY, work, "--only=gate", "--gate-fast"], { encoding: "utf8", timeout: 300000 });
  const tail = `${r.stdout || ""}${r.stderr || ""}`.trim().split("\n").slice(-1)[0] || "";
  console.log(`  run exit ${r.status}: ${tail}`);
  return r.status;
};

/* 1 — same inputs, same journal */
runFast();
const first = names();
runFast();
const second = names();
t("two runs with the same inputs reuse one journal name",
  first.length === 1 && second.length === 1 && first[0] === second[0],
  `run 1 ${JSON.stringify(first)}, run 2 ${JSON.stringify(second)}`);

/* 2 — a changed input must not reuse that journal, and must not touch it */
const oldJournal = path.join(out, first[0]);
const oldSize = fs.existsSync(oldJournal) ? fs.statSync(oldJournal).size : -1;
const ep = path.join(work, "episode.json");
if (fs.existsSync(ep)) fs.writeFileSync(ep, JSON.stringify(JSON.parse(fs.readFileSync(ep, "utf8")), null, 2) + "\n");
runFast();
const third = names().filter((n) => n !== first[0]);
t("a changed input writes a different journal name", third.length >= 1,
  `after rewriting episode.json with the same content in different bytes the run wrote ${JSON.stringify(third)} (the earlier name was ${JSON.stringify(first[0])})`);
const oldSizeNow = fs.existsSync(oldJournal) ? fs.statSync(oldJournal).size : -1;
t("the old journal is left alone, not extended with the new run's answers",
  oldSizeNow === oldSize && oldSize > 0, `${oldJournal} was ${oldSize} bytes and is ${oldSizeNow}`);

/* 3 — a changed code digest must not replay an old verdict */
let codeCase = { ok: false, detail: "this tree has no codeDigest in its journal key" };
try {
  const mod = await import("../engine/gate_journal.mjs");
  if (typeof mod.codeDigest === "function") {
    const root = path.join(dir, "code");
    for (const d of ["bin", "engine", "config"]) {
      const src = path.join(process.cwd(), d);
      if (fs.existsSync(src)) fs.cpSync(src, path.join(root, d), { recursive: true });
    }
    const a = mod.codeDigest(root);
    fs.writeFileSync(path.join(root, "engine", "journal_probe.mjs"), "export const probe = 1;\n");
    const b = mod.codeDigest(root);
    codeCase = { ok: a !== b, detail: `codeDigest ${a} before, ${b} after one engine file is added` };
    /* the composition the gate uses: the digest is part of the journal name */
    const n1 = mod.journalName("f5778bd43c9649be", { ep: "e", code: a, mode: "fast" });
    const n2 = mod.journalName("f5778bd43c9649be", { ep: "e", code: b, mode: "fast" });
    codeCase.detail += ` · journal names ${n1} and ${n2}`;
    codeCase.ok = codeCase.ok && n1 !== n2;
  }
} catch (e) { codeCase = { ok: false, detail: `no code digest: ${e.message}` }; }
t("a changed code digest is a different key", codeCase.ok, codeCase.detail);

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${fails === 0 ? "all cases pass" : fails + " case(s) failed"}`);
process.exit(fails ? 1 : 0);
