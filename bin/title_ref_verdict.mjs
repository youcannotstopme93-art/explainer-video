#!/usr/bin/env node
// Item 3 verdict: does a frame's title sit inside the recorded DB Cooper shape?
//
// The shape, as written in docs/DELIVERY_CHECKS.md and unchanged here:
//   one line · rule 4-5 px · rule 170-204 px from the bottom of a 1080 frame ·
//   ink 93-112 px · shadow 4-6 px
//
// This tool does not measure; it takes the measurement from
// bin/title_ref_measure.mjs and answers ACCEPT or REJECT with the reason per
// criterion, so a frame can be judged without a human reading a table.
//
//   node bin/title_ref_verdict.mjs <frame> [--json]
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
const asJson = process.argv.includes('--json');
if (!file) { console.error('usage: title_ref_verdict.mjs <frame>'); process.exit(2); }

const r = spawnSync('node', [path.join(HERE, 'title_ref_measure.mjs'), file, '--json'], { encoding: 'utf8' });
let m = null;
try { m = JSON.parse(String(r.stdout).slice(String(r.stdout).indexOf('{'))); } catch {}
if (!m) { console.error('measurement failed: ' + String(r.stderr).slice(-200)); process.exit(1); }

const RULE = { lines: 1, thickness: [4, 5], from_bottom: [170, 204], ink: [93, 112], shadow: [4, 6] };
const checks = [];
const inRange = (v, [lo, hi]) => v != null && v >= lo && v <= hi;

checks.push({ c: 'سطر واحد', value: m.lines, ok: m.lines === RULE.lines });
checks.push({ c: 'سُمك الشرطة 4–5 px', value: m.rule ? m.rule.thickness : null, ok: m.rule ? inRange(m.rule.thickness, RULE.thickness) : false });
checks.push({ c: 'الشرطة على 170–204 من تحت', value: m.rule ? m.rule.from_bottom : null, ok: m.rule ? inRange(m.rule.from_bottom, RULE.from_bottom) : false });
checks.push({ c: 'ارتفاع الحبر 93–112 px', value: m.ink_height, ok: inRange(m.ink_height, RULE.ink) });
/* the shadow cannot be separated from a dark plate; that is UNVERIFIED, not a
 * rejection — the criterion is carried, not turned into a verdict */
checks.push({ c: 'الظل 4–6 px', value: m.shadow_px, ok: m.shadow_px == null ? null : inRange(m.shadow_px, RULE.shadow) });

const rejected = checks.filter((c) => c.ok === false);
const unverified = checks.filter((c) => c.ok === null);
const verdict = rejected.length ? 'REJECT' : (unverified.length ? 'UNVERIFIED' : 'ACCEPT');

if (asJson) console.log(JSON.stringify({ file, verdict, checks, measurement: m }, null, 1));
else {
  console.log(`${path.basename(file)}: ${verdict}`);
  for (const c of checks) console.log(`  ${c.ok === true ? 'ok  ' : c.ok === false ? 'FAIL' : 'unv '} ${c.c} = ${c.value}`);
}
process.exit(verdict === 'ACCEPT' ? 0 : 1);
