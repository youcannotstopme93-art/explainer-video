#!/usr/bin/env node
/* The audio lock, pinned by two named cases.
 *
 * The approved levels live in the constitution. A cue kind that has no approved
 * level (click, cinematic, transition) is not allowed to borrow another kind's
 * number: it must be backed by a line in docs/SFX_CUES_APPROVED.json, and with
 * no line the cue sheet must fail loudly instead of taking −22 in silence.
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

// one element with svg "ui": the approved map sends ui to the click files, and
// click has no approved level in the constitution
const ep = { blocks: [{ id: "b01", seconds: 10, titles: [], elements: [{ svg: "ui", in: 1.0 }] }] };

const cases = [];

// case 1 — a click cue with no approved sheet line must FAIL
{
  const sys = makeSystem([]);
  let out;
  try {
    generateCueSheet(ep, sys, null);
    out = { ok: false, why: "the sheet was generated — an unbacked click cue took a level in silence" };
  } catch (e) {
    out = { ok: /no approved level and no approved sheet line/.test(e.message), why: e.message.slice(0, 160) };
  }
  cases.push({ name: "negative: a click cue with no approved sheet line", want: "FAIL", got: out.ok ? "FAIL" : "PASS", why: out.why });
}

// case 2 — the same click cue, backed by a line in the approved sheet, must PASS
{
  const sys = makeSystem([{ block: "b01", at: 1.0, file: "click_01.mp3", level_db: -24 }]);
  let out;
  try {
    const cues = generateCueSheet(ep, sys, null);
    const c = cues[0];
    out = { ok: c && c.level_db === -24 && c.level_basis === "approved_sheet:b01@1", why: JSON.stringify({ level_db: c && c.level_db, basis: c && c.level_basis }) };
  } catch (e) {
    out = { ok: false, why: e.message.slice(0, 160) };
  }
  cases.push({ name: "positive: the same click cue backed by an approved sheet line", want: "PASS", got: out.ok ? "PASS" : "FAIL", why: out.why });
}

let bad = 0;
for (const c of cases) {
  const ok = c.got === c.want;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "BAD "} ${c.name.padEnd(58)} want ${c.want} got ${c.got} — ${c.why}`);
}
if (bad) {
  console.error(`\nSFX LEVEL TESTS FAILED: ${bad} of ${cases.length}`);
  process.exit(1);
}
console.log(`\nSFX LEVEL TESTS PASS: ${cases.length}/${cases.length} — an unbacked kind fails, a backed one takes the approved number`);
