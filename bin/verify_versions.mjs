#!/usr/bin/env node
/* Refuse to build on a version nobody recorded.
 *
 * Every file the gate depends on is fingerprinted in VERSIONS.lock. This script
 * compares what is on disk with what the lock says, prints one row per file,
 * and exits non-zero if any file is missing or differs. A build that runs on a
 * different constitution than the one that was reviewed is exactly the defect
 * this exists to stop.
 *
 *   node bin/verify_versions.mjs [--root DIR] [--write-lock]
 *
 * --write-lock records the current shas; it is how the lock is created, and it
 * is never used by the build.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const args = process.argv.slice(2);
const rootArg = (args.find((a) => a.startsWith("--root=")) || "").split("=")[1];
const ROOT = path.resolve(rootArg || path.join(path.dirname(new URL(import.meta.url).pathname), ".."));
const LOCK = path.join(ROOT, "VERSIONS.lock");

// The files the build actually runs. bin/constitution.mjs and bin/basira.mjs are
// the first generation of the same two programs; they are kept on disk and
// recorded as superseded below, and they are not part of the live build.
export const FILES = [
  "config/constitution.json",
  "bin/constitution_v2.mjs",
  "bin/basira_v2.mjs",
  "bin/mix.mjs",
  "bin/settings_v2.mjs",
  "bin/film_evidence.mjs",
  "bin/titlecheck.mjs",
  "bin/asset_chain.mjs",
  "bin/edit_copy.mjs",
  "bin/gate_selftest.mjs",
  "bin/subbutton.mjs",
  "engine/block.html",
  "registry/ASSET_REGISTRY.json",
  "basira-gfx/mk.py",
  "basira-gfx/mk_head.py",
  "bin/title_sync_tests.mjs",
  "bin/title_regression.mjs",
  "bin/sfx_level_tests.mjs",
  "docs/SFX_CUES_APPROVED.json",
  "bin/subscribe_rule.mjs",
  "bin/subscribe_rule_tests.mjs",
  "bin/audio_bus.mjs",
  "bin/dup_selftest.mjs",
  "bin/dupscan.mjs",
  "bin/mix_gate_tests.mjs",
  "bin/mix_gate.mjs",
  "real_test.sh",
  "bin/make_episode.mjs",
  "bin/make_episode_tests.mjs",
  "bin/quality_rules_tests.mjs",
  "bin/audio_bus_tests.mjs",
  "bin/check_button_only.mjs",
  "engine/browser.mjs",
  "docs/OLD_EPISODE_SPECS.json",
  "docs/OLD_EPISODE_SPECS.md",
  "config/constitution.approvals.json",
  "config/map_zoom.json",
  "gov/reference_standards.json",
  "bin/rule_parity.mjs",

  "engine/elements.js",
  "engine/map.js",
  "engine/shapes.js",
  "engine/templates.js",
  "engine/motion.js",
  "engine/title_rules.js",
  "engine/server.mjs",
  "bin/elements_gate.mjs",
  "bin/elements_align.mjs",
  "bin/elements_import.mjs",
  "bin/elements_proof.mjs",
  "bin/elements_tests.mjs",
  "bin/measure_build.mjs",
  "bin/graphic_motion.mjs",
  "engine/motion_rule.js",
  "data/roanoke_elements/MANIFEST.json",
  "data/roanoke_elements/el_batch1.json",
  "data/roanoke_elements/el_batch2.json",
  "data/roanoke_elements/el_batch3.json",
  "data/roanoke_elements/el_batch4.json",
  "data/roanoke_elements/el_batch5.json",
  "data/roanoke_elements/el_batch6.json",
  "data/roanoke_elements/episode_with_elements.json",];

// Kept on disk, not used by the build, recorded so nothing goes unaccounted for.
const SUPERSEDED = ["bin/constitution.mjs", "bin/basira.mjs"];

/* The hand-kept list went stale: modules were added and never locked, so the
 * build could run code no review had recorded (the independent audit counted 22
 * of 32). Every source file under these folders is locked, discovered rather than
 * remembered — a new module is locked by existing, and an unlocked one refuses. */
const SCAN = ["bin", "engine", "config", "registry", "gov", "data"];
{
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return [];
    const out = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { out.push(...walk(p)); continue; }
      if (!/\.(mjs|js|json|py|html)$/.test(e.name)) continue;
      out.push(path.relative(ROOT, p));
    }
    return out;
  };
  for (const d of SCAN) for (const f of walk(path.join(ROOT, d))) if (!FILES.includes(f) && !SUPERSEDED.includes(f)) FILES.push(f);
  FILES.sort();
}

const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

if (args.includes("--write-lock")) {
  const out = { written_at: new Date().toISOString(), root: ROOT, files: {}, superseded: {} };
  for (const f of FILES) {
    const p = path.join(ROOT, f);
    out.files[f] = fs.existsSync(p) ? { sha256: sha(p), bytes: fs.statSync(p).size } : null;
  }
  for (const f of SUPERSEDED) {
    const p = path.join(ROOT, f);
    out.superseded[f] = fs.existsSync(p)
      ? { sha256: sha(p), bytes: fs.statSync(p).size, why: "first generation of the same program — kept on disk, not part of the live build" }
      : null;
  }
  fs.writeFileSync(LOCK, JSON.stringify(out, null, 2));
  console.log(`VERSIONS.lock written with ${FILES.length} entries → ${LOCK}`);
  process.exit(0);
}

if (!fs.existsSync(LOCK)) {
  console.error(`REFUSED: no VERSIONS.lock in ${ROOT} — nothing to check the build against`);
  process.exit(2);
}
let lock;
try { lock = JSON.parse(fs.readFileSync(LOCK, "utf8")); }
catch (e) { console.error(`REFUSED: VERSIONS.lock unreadable: ${e.message}`); process.exit(2); }

const pad = (s, n) => String(s).padEnd(n).slice(0, n);
console.log(`VERSION CHECK — ${ROOT}`);
console.log(`lock written ${lock.written_at || "(no date)"}\n`);
console.log(`${pad("FILE", 26)} ${pad("STATE", 9)} ${pad("LOCKED", 16)} ${pad("ON DISK", 16)} BYTES`);

let bad = 0;
for (const f of FILES) {
  const rec = (lock.files || {})[f];
  const p = path.join(ROOT, f);
  const exists = fs.existsSync(p);
  const got = exists ? sha(p) : null;
  const want = rec ? rec.sha256 : null;
  let state;
  if (!rec) state = "UNLOCKED";
  else if (!exists) state = "MISSING";
  else if (got !== want) state = "DIFFERS";
  else state = "OK";
  if (state !== "OK") bad++;
  console.log(`${pad(f, 26)} ${pad(state, 9)} ${pad(want ? want.slice(0, 16) : "—", 16)} ${pad(got ? got.slice(0, 16) : "—", 16)} ${exists ? fs.statSync(p).size : "—"}`);
  if (state === "DIFFERS") console.log(`   the build would run ${f} = ${got}\n   the reviewed and locked file is ${want}`);
  if (state === "MISSING") console.log(`   ${f} is not on disk — the build cannot run on a file that is not there`);
  if (state === "UNLOCKED") console.log(`   ${f} is not in the lock — an unrecorded file is not a verified file`);
}

if (bad) {
  console.error(`  a file changed since the lock was written. If the change is intended, record it: node bin/verify_versions.mjs --write-lock`);
  console.error(`  then run this check again before building. Nothing is built on an unrecorded change.`);
  /* the refusal is the last line: a caller that keeps only the last line of a stage
   * must still be keeping the refusal, not the advice that follows it */
  console.error(`REFUSED: ${bad} of ${FILES.length} files do not match VERSIONS.lock — this build is not the reviewed build`);
  process.exit(1);
}
const sup = Object.entries(lock.superseded || {});
if (sup.length) {
  console.log("");
  for (const [f, rec] of sup) {
    const q = path.join(ROOT, f);
    const got = fs.existsSync(q) ? sha(q) : null;
    console.log(`${pad(f, 26)} ${pad(got && rec && got === rec.sha256 ? "SUPERSEDED" : got ? "SUPERSEDED?" : "GONE", 12)} ${pad(rec ? rec.sha256.slice(0, 16) : "—", 16)} ${pad(got ? got.slice(0, 16) : "—", 16)}`);
  }
}
console.log(`\nACCEPTED: all ${FILES.length} files match VERSIONS.lock`);
