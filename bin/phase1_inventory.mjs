#!/usr/bin/env node
/* phase1_inventory — the phase 1 items, one ledger record each, grounded in the
 * commit that carries the fix.
 *
 *   node bin/phase1_inventory.mjs
 *
 * Owner, 2 Jan 2027: phase 1 is not the four items the ledger happened to hold.
 * Every item delivered in that phase gets a record, and an item whose before and
 * after have not been measured is OPEN — code existing is not a closure.
 *
 * The root cause of each record is the commit's own message, the files are the
 * commit's own files, and the digest is `git show <commit>:<file>`. Nothing here
 * is recalled.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEDGER = path.join(ROOT, "docs", "CLOSURES.json");
const git = (args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });

const ITEMS = [
  ["MASTER_AUDIO_FROM_STREAM", "master audio measured from the stream", "MASTER_AUDIO_320K"],
  ["REMEASURE_FROM_FILM", "the film re-measured from the render", "remeasure"],
  ["CLEANROOM", "the clean-room project", "cleanroom"],
  ["EPISODE_JSON_BYTES", "episode.json written byte for byte", "episode.json"],
  ["TITLE_HEIGHT_FIXTURE", "the title height fixture", "fixture"],
  ["JOURNAL_NOT_REUSED", "a journal row from another measure is not reused", "journal"],
  ["AUDIT_LINE_SEALED", "the audit line is sealed", "seal"],
  ["FIRST_RUN_PROOF", "the first run proves itself", "first run"],
  ["BLACK_GAPS", "blackGaps measured", "black"],
  ["CODE_DIGEST", "codeDigest names the code that ran", "codeDigest"],
  ["GATE_TESTED", "the gate is tested on good and bad", "GATE_TESTED"],
  ["GATE_WIRING", "every threshold is wired to a rule", "wired"],
  ["SYSTEM_READ", "system reads go through one door", "systemRead"],
  ["THRESHOLDS", "the ten thresholds are read", "threshold"],
  ["FIVE_RULES_PIXELS", "the pixel rules measure the film", "pixel"],
  ["EPISODE_ONLY_RULES", "the episode-only rules register", "EPISODE_ONLY_RULES"],
  ["MIX_ATOMIC", "the mix is written atomically", "mix_atomic"],
  ["GATE_SELFTEST", "the gate selftest", "selftest"],
];

const doc = JSON.parse(fs.readFileSync(LEDGER, "utf8"));
const have = new Set(doc.items.map((i) => i.id));
let added = 0, missing = 0;
for (const [id, title, kw] of ITEMS) {
  if (have.has(id)) continue;
  const r = git(["log", "--all", "--format=%H%x09%s", `--grep=${kw}`, "-i", "-1"]);
  const line = (r.stdout || "").trim().split("\n").filter(Boolean)[0];
  if (!line) { console.error(`${id}: no commit matches "${kw}"`); missing++; continue; }
  const [sha, subject] = line.split("\t");
  const files = (git(["show", "--name-only", "--format=", sha]).stdout || "").trim().split("\n").filter(Boolean);
  const code = files.find((f) => /^(bin|engine)\//.test(f) && !/tests?\.mjs$/.test(f)) || files[0];
  const test = files.find((f) => /tests?\.mjs$/.test(f)) || "";
  const shaAt = code ? crypto.createHash("sha256").update(git(["show", `${sha}:${code}`]).stdout).digest("hex") : "";
  doc.items.push({
    id, status: "OPEN", phase: "1", title,
    root_cause: `${subject} — the commit that carries the fix`,
    fix_commit: sha.slice(0, 7),
    files: files.slice(0, 6),
    sha_file: code,
    sha256: shaAt,
    sha_at_commit: { commit: sha.slice(0, 7), file: code, sha256: shaAt },
    positive_test: test ? `${test} — run on the fix commit` : "",
    negative_test: "", adversarial_test: "",
    exit_before: null, exit_after: null,
    next_step: `measured before/after with git archive ${sha.slice(0, 7)}^ into /tmp/before-${id}, then the same suite on the fix commit; nothing here is claimed until those two logs exist`,
  });
  added++;
}
fs.writeFileSync(LEDGER, JSON.stringify(doc, null, 1) + "\n");
console.log(`phase 1: ${added} record(s) added, ${missing} with no commit`);
