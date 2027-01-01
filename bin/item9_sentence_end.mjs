#!/usr/bin/env node
// Item 9: no element disappears before the end of its sentence.
//
// The sentence is the speech unit that carries the element's anchor word — the
// unit map is built from the word alignment, so its end is a measured end, not
// an estimate. An element whose `out` falls before that end closes while its
// sentence is still being said.
//
//   node bin/item9_sentence_end.mjs <episode.json> <beat_map.json> [--json]
import fs from 'node:fs';

const epPath = process.argv[2] || '/tmp/v6f/episode.json';
const bmPath = process.argv[3] || 'content/beat_map.json';
const asJson = process.argv.includes('--json');
const FIX = process.argv.includes('--fix');
const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const bm = JSON.parse(fs.readFileSync(bmPath, 'utf8'));
const FRAME = 1 / 30;

const rows = [];
for (const b of ep.blocks) {
  const units = bm.rows.filter((u) => u.block === b.id);
  for (const el of b.elements || []) {
    const absOut = +(b.audioStart + el.out).toFixed(2);
    const at = el.anchor && typeof el.anchor.at === 'number' ? el.anchor.at : null;
    if (at == null) { rows.push({ id: el.id, block: b.id, out: absOut, sentence_end: null, verdict: 'UNVERIFIED', why: 'no anchor time' }); continue; }
    const unit = units.find((u) => at >= u.from - 0.01 && at <= u.to + 0.01)
      || units.filter((u) => u.from <= at).pop()
      || units.find((u) => u.from >= at) ;
    if (!unit) { rows.push({ id: el.id, block: b.id, out: absOut, sentence_end: null, verdict: 'UNVERIFIED', why: 'anchor not inside any unit' }); continue; }
    const end = +unit.to.toFixed(2);
    const ok = absOut >= end - FRAME;
    rows.push({ id: el.id, block: b.id, out: absOut, sentence_end: end, gap: +(end - absOut).toFixed(2), verdict: ok ? 'PASS' : 'FAIL', why: ok ? '' : `closes ${(end - absOut).toFixed(2)}s before the sentence ends` });
  }
  for (const t of b.titles || []) {
    const absOut = +(b.audioStart + t.out).toFixed(2);
    const absIn = b.audioStart + t.in;
    const unit = units.find((u) => absIn >= u.from - 0.01 && absIn <= u.to + 0.01)
      || units.filter((u) => u.from <= absIn).pop()
      || units.find((u) => u.from >= absIn);
    if (!unit) { rows.push({ id: `${b.id}.title:${t.text}`, block: b.id, out: absOut, sentence_end: null, verdict: 'UNVERIFIED', why: 'title start not on a unit' }); continue; }
    const end = +unit.to.toFixed(2);
    const ok = absOut >= end - FRAME;
    rows.push({ id: `${b.id}.title:${t.text}`, block: b.id, out: absOut, sentence_end: end, gap: +(end - absOut).toFixed(2), verdict: ok ? 'PASS' : 'FAIL', why: ok ? '' : `closes ${(end - absOut).toFixed(2)}s before the sentence ends` });
  }
}

if (FIX) {
  let fixed = 0;
  for (const r of rows) {
    if (r.verdict !== 'FAIL') continue;
    const b = ep.blocks.find((x) => x.id === r.block);
    const isTitle = r.id.includes('.title:');
    const end = r.sentence_end;
    if (isTitle) {
      const t = (b.titles || []).find((x) => `${b.id}.title:${x.text}` === r.id);
      if (!t) continue;
      const next = (b.titles || []).filter((x) => x.in > t.in + 0.01).sort((x, y) => x.in - y.in)[0];
      let out = +(end - b.audioStart).toFixed(2);
      if (next && out > next.in - 0.03) out = +(next.in - 0.03).toFixed(2);
      if (out <= b.seconds && out > t.out) { t.out = out; fixed++; }
    } else {
      const el = (b.elements || []).find((x) => x.id === r.id);
      if (!el) continue;
      let out = +(end - b.audioStart).toFixed(2);
      if (out <= b.seconds && out > el.out) { el.out = out; fixed++; }
    }
  }
  if (fixed) fs.writeFileSync(epPath, JSON.stringify(ep, null, 1));
  console.log(`fixed ${fixed} element/title end(s)`);
}
const fails = rows.filter((r) => r.verdict === 'FAIL');
const unv = rows.filter((r) => r.verdict === 'UNVERIFIED');
if (asJson) console.log(JSON.stringify({ rows, pass: rows.length - fails.length - unv.length, fail: fails.length, unverified: unv.length }, null, 1));
else {
  console.log(`elements+titles ${rows.length} · PASS ${rows.length - fails.length - unv.length} · FAIL ${fails.length} · UNVERIFIED ${unv.length}`);
  for (const r of fails) console.log(`FAIL ${r.id} out ${r.out} < sentence end ${r.sentence_end} (${r.gap}s)`);
  for (const r of unv) console.log(`UNVERIFIED ${r.id} — ${r.why}`);
}
