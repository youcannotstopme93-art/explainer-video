#!/usr/bin/env node
/* dup_word_tests — the same word twice in one frame must fail the gate.
 *
 * A map label and a title's small line can end up saying the same thing at the
 * same moment, and two identical words in one frame read as a mistake. This
 * builds the smallest episode that shows the defect, requires the gate to reject
 * it with DUP_WORD, then removes the second copy and requires the same episode
 * to pass — so a gate that fails everything is caught too.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GATE = path.join(HERE, "elements_gate.mjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dupword-"));
let failures = 0;
const ok = (name) => console.log(`ok   ${name}`);
const bad = (name, why) => { failures++; console.log(`FAIL ${name}: ${why}`); };

const block = (withCaption) => ({
  id: "b01", seconds: 10, audioStart: 0, audioEnd: 10,
  plate: "plate.mp4", srcFps: 25,
  /* the gate refuses a plate nobody has looked at (PLATE_REVIEW): this fixture is
   * about a duplicated word, so its plate carries the review a real one carries */
  plateReview: { verdict: "clean", note: "fixture plate: reviewed, no modern element in frame", reviewed: "2027-01-01", by: "test fixture" },
  titles: [{ text: "نار", gold: "", in: 1, out: 3 }],
  elements: [{
    id: "b01.il", type: "illustration", in: 1, out: 5,
    source: { line: "the words spoken", text: "نار لهب" },
    anchor: { word: "نار", at: 1 },
    data: Object.assign({ viewBox: [400, 300], shapes: [{ kind: "text", x: 200, y: 150, text: "لهب", size: 64 }] },
      withCaption ? { caption: "نار" } : {}),
  }],
});

const write = (dir, withCaption) => {
  fs.mkdirSync(dir, { recursive: true });
  /* the recording the gate holds the title to: the word is spoken at 1.00s, and
   * it is a measured token, so the title sits on it. A fixture whose alignment
   * is unpinned or carries no status is refused by ALIGNMENT_PIN before the
   * duplicated word is ever looked at, which is a different defect than the one
   * this file is about. */
  const alignment = JSON.stringify({
    tokens: [
      { text: "نار", start: 1.0, end: 1.4, status: "exact", kind: "content" },
      { text: "قال", start: 2.0, end: 2.4, status: "exact", kind: "content" },
    ],
  });
  fs.writeFileSync(path.join(dir, "words_aligned_forced_seq2.json"), alignment);
  const sha256 = crypto.createHash("sha256").update(alignment).digest("hex");
  fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify({
    id: "dup_word", fps: 30, width: 1920, height: 1080, blocks: [block(withCaption)],
    wordsAlignment: { file: "words_aligned_forced_seq2.json", sha256 },
  }, null, 1));
  return dir;
};

const bad1 = write(path.join(tmp, "with-caption"), true);
const r1 = spawnSync("node", [GATE, bad1, "--json"], { encoding: "utf8" });
let doc = null;
try { doc = JSON.parse(r1.stdout); } catch { doc = null; }
if (r1.status !== 1) bad("duplicate", `the gate did not reject a word shown twice (exit ${r1.status})`);
else ok("duplicate rejected");
const rep = doc && (doc.report || doc);
const dup = rep && rep.by_rule ? rep.by_rule.DUP_WORD : null;
if (!dup) bad("DUP_WORD named", `the reject is not reported as DUP_WORD: ${(r1.stdout || "").slice(0, 200)}`);
else ok(`DUP_WORD reported ${dup} time(s)`);

const good = write(path.join(tmp, "once"), false);
const r2 = spawnSync("node", [GATE, good, "--json"], { encoding: "utf8" });
let doc2 = null;
try { doc2 = JSON.parse(r2.stdout); } catch { doc2 = null; }
if (!doc2) bad("clean episode", `no JSON from the gate: ${r2.stderr.slice(0, 200)}`);
else if (((doc2.report || doc2).failures) !== 0) bad("clean episode", `${(doc2.report || doc2).failures} failure(s) on an episode with the word once: ${JSON.stringify((doc2.report || doc2).by_rule)}`);
else ok("the same episode with the word once passes");

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} FAILURE(S)` : "\n0 failures");
process.exit(failures ? 1 : 0);
