#!/usr/bin/env node
/* The audio lock, pinned by named cases.
 *
 * The owner's rule (R1–R5): a cue's level belongs to the EVENT on screen, not
 * to the file's kind — opening_hit −14, impact −10, riser −18, whoosh −22,
 * ui −24, all read from config/constitution.json at run time. A cue whose event
 * is not one of those keys, and whose kind has no approved level, must fail
 * loudly rather than borrow another kind's number in silence.
 *
 *   node bin/sfx_level_tests.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateCueSheet } from "./mix.mjs";

const SYSTEM = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function makeSystem(sheet) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "basira-sfx-"));
  for (const d of ["config", "engine", "assets"]) fs.symlinkSync(path.join(SYSTEM, d), path.join(dir, d));
  fs.mkdirSync(path.join(dir, "docs"));
  fs.writeFileSync(path.join(dir, "docs", "SFX_CUES_APPROVED.json"), JSON.stringify(sheet));
  return dir;
}

const one = (svg) => ({ blocks: [{ id: "b01", seconds: 10, titles: [], elements: [{ svg, in: 1.0 }] }] });

const cases = [];

// 1 — an opening_hit cue takes −14 from the event, even though its file is cinematic
{
  let out;
  try {
    const cues = generateCueSheet(one("opening_hit"), makeSystem([]), null);
    const c = cues[0];
    out = { ok: c.level_db === -14 && c.level_basis === "event:opening_hit", why: JSON.stringify({ level_db: c.level_db, basis: c.level_basis }) };
  } catch (e) { out = { ok: false, why: e.message.slice(0, 140) }; }
  cases.push({ name: "positive: an opening_hit cue takes −14 from the event", want: "PASS", got: out.ok ? "PASS" : "FAIL", why: out.why });
}

// 2 — a ui cue takes −24 from the event, not −22 from its click file
{
  let out;
  try {
    const cues = generateCueSheet(one("ui"), makeSystem([]), null);
    const c = cues[0];
    out = { ok: c.level_db === -24 && c.level_basis === "event:ui", why: JSON.stringify({ level_db: c.level_db, basis: c.level_basis }) };
  } catch (e) { out = { ok: false, why: e.message.slice(0, 140) }; }
  cases.push({ name: "positive: a ui cue takes −24 from the event, not −22 from its click file", want: "PASS", got: out.ok ? "PASS" : "FAIL", why: out.why });
}

// 3 — an event that is not an approved key, on a kind with no level, must FAIL
{
  let out;
  try {
    generateCueSheet(one("house"), makeSystem([]), null);
    out = { ok: false, why: "the sheet was generated — an unbacked click cue took a level in silence" };
  } catch (e) {
    out = { ok: /no approved level and no approved sheet line/.test(e.message), why: e.message.slice(0, 150) };
  }
  cases.push({ name: "negative: a click cue whose event has no approved level", want: "FAIL", got: out.ok ? "FAIL" : "PASS", why: out.why });
}

let bad = 0;
for (const c of cases) {
  const ok = c.got === c.want;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${c.name.padEnd(66)} want ${c.want} got ${c.got} — ${c.why}`);
}
if (bad) {
  console.error(`\nSFX LEVEL TESTS FAILED: ${bad} of ${cases.length}`);
  process.exit(1);
}
console.log(`\nSFX LEVEL TESTS PASS: ${cases.length}/${cases.length} — the event sets the level, an unbacked cue fails`);
