#!/usr/bin/env node
// Master limiter: true peak <= -1.5 dBTP without moving the loudness off -16.00.
//
// The loudnorm pass lands the mix on -16.00 LUFS but leaves the true peak at
// -1.21 dBTP, which fails item 12. A limiter fixes the peak and takes a little
// loudness with it, and the AAC encode shifts the reading again by a few
// hundredths. So the gain is not guessed: the file is encoded, measured with the
// same instrument the gate uses (loudnorm's own input_i / input_tp), and the
// gain is corrected until the encoded file itself reads -16.00 with a peak at or
// under -1.5.
//
//   node bin/master_limit.mjs <premaster.wav> <out.m4a> [--limit=0.82] [--target=-16] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const src = args.find((a) => !a.startsWith('--'));
const out = args[args.indexOf(src) + 1];
const LIMIT = Number(opt('limit', 0.82));
const TARGET = Number(opt('target', -16));
const asJson = args.includes('--json');
if (!src || !out) { console.error('usage: master_limit.mjs <premaster.wav> <out.m4a>'); process.exit(2); }

const ff = (a) => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...a], { encoding: 'utf8', maxBuffer: 1 << 28 });

function measure(file) {
  const r = ff(['-vn', '-i', file, '-af', 'loudnorm=I=-16:TP=-1.5:print_format=json', '-f', 'null', '-']);
  const s = String(r.stderr || '');
  const grab = (k) => { const m = s.match(new RegExp(`"${k}"\\s*:\\s*"?(-?[0-9.]+)"?`)); return m ? Number(m[1]) : null; };
  return { i: grab('input_i'), tp: grab('input_tp'), lra: grab('input_lra'), thresh: grab('input_thresh'), offset: grab('target_offset') };
}

const first = measure(src);
const ln = `I=${TARGET}:TP=-1.5:LRA=11`;
const pass2 = first.i == null
  ? `loudnorm=${ln}`
  : `loudnorm=${ln}:measured_I=${first.i}:measured_TP=${first.tp}:measured_LRA=${first.lra}:measured_thresh=${first.thresh}:offset=${first.offset}:linear=true`;

const tries = [];
let gainDb = 0;
let best = null;
for (let k = 0; k < 4; k++) {
  const chain = `${pass2},volume=${gainDb.toFixed(2)}dB,alimiter=limit=${LIMIT}:level=false:attack=5:release=50`;
  const tmp = out.replace(/\.m4a$/, `.try${k}.m4a`);
  const enc = ff(['-y', '-i', src, '-af', chain, '-c:a', 'aac', '-b:a', '192k', '-aac_coder', 'twoloop',
    '-aac_is', '0', '-aac_pns', '0', '-aac_ms', '0', '-cutoff', '20000', tmp]);
  if (enc.status !== 0) { console.error(String(enc.stderr).slice(-400)); process.exit(1); }
  const m = measure(tmp);
  tries.push({ attempt: k, gain_db: +gainDb.toFixed(2), limit: LIMIT, integrated: m.i, true_peak: m.tp });
  const ok = m.i != null && m.tp != null && Math.abs(m.i - TARGET) < 0.005 && m.tp <= -1.5;
  if (ok) { fs.renameSync(tmp, out); best = { attempt: k, ...m }; break; }
  fs.rmSync(tmp, { force: true });
  /* the gain moves the loudness one for one; the peak is set by the limiter */
  if (m.i != null) gainDb += TARGET - m.i;
  if (m.tp != null && m.tp > -1.5) gainDb -= 0.1;
}

const report = {
  source: src, output: best ? out : null, target_lufs: TARGET, limit: LIMIT,
  source_measure: first, attempts: tries, final: best,
  verdict: best ? 'PASS' : 'FAIL',
};
if (asJson) console.log(JSON.stringify(report, null, 1));
else {
  console.log(`source ${first.i} LUFS · ${first.tp} dBTP`);
  for (const t of tries) console.log(`try ${t.attempt}: gain ${t.gain_db} dB -> ${t.integrated} LUFS · ${t.true_peak} dBTP`);
  console.log(`verdict ${report.verdict}${best ? ` · ${out}` : ''}`);
}
process.exit(best ? 0 : 1);
