#!/usr/bin/env node
// Which spoken years have nothing on screen while they are said?
//
// "Not covered by a timeline" is not the same as "needs a new element" (owner,
// 2027-01-01): a year spoken under a title is covered visually. Only the
// intersection of (not covered by a timeline) x (nothing at all on screen)
// needs a new element.
//
// Reads episode.json + the number_positions.json produced by number_positions.mjs.
import fs from 'node:fs';

const epPath = process.argv[2] || '/tmp/v6f/episode.json';
const posPath = process.argv[3] || '/tmp/number_positions.json';
const outPath = process.argv[4] || '/tmp/coverage_intersect.json';

const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const pos = JSON.parse(fs.readFileSync(posPath, 'utf8'));

// every drawn thing with its absolute window
const drawn = [];
for (const b of ep.blocks) {
  for (const t of b.titles || []) {
    drawn.push({ kind: 'title', id: `${b.id}.title`, block: b.id, a: +(b.audioStart + t.in).toFixed(2), z: +(b.audioStart + t.out).toFixed(2), text: `${t.text} ${t.gold || ''}`.trim() });
  }
  for (const el of b.elements || []) {
    drawn.push({ kind: el.type, id: el.id, block: b.id, a: +(b.audioStart + el.in).toFixed(2), z: +(b.audioStart + el.out).toFixed(2), text: '' });
  }
}

const rows = [];
for (const r of pos.rows) {
  if (r.kind === 'رقم مش سنة') continue;
  const onScreen = drawn.filter((d) => Math.min(d.z, r.to) - Math.max(d.a, r.from) > 0.15);
  const byTitle = onScreen.filter((d) => d.kind === 'title');
  const byVisual = onScreen.filter((d) => d.kind !== 'title');
  const coveredByTimeline = r.verdict.startsWith('مغطى');
  let verdict;
  if (coveredByTimeline) verdict = 'مغطى بخط زمنى';
  else if (byTitle.length) verdict = 'مغطى بعنوان';
  else if (byVisual.length) verdict = `مغطى بـ${[...new Set(byVisual.map((v) => v.kind))].join('+')}`;
  else verdict = 'بلا أى عنصر';
  rows.push({
    n: r.n, block: r.block, from: r.from, to: r.to, values: r.values, text: r.text,
    timeline_verdict: r.verdict,
    on_screen: onScreen.map((d) => `${d.id}(${d.kind})`),
    verdict,
    needs_element: verdict === 'بلا أى عنصر',
  });
}

const by = (v) => rows.filter((r) => r.verdict === v).length;
const need = rows.filter((r) => r.needs_element);
const res = {
  rule: 'السنة اللى عليها عنوان أو رسم على الشاشة وقت نطقها = مغطاة بصريًا. العنصر الجديد لللى مفيش عليه أى حاجة خالص.',
  positions: rows.length,
  covered_by_timeline: by('مغطى بخط زمنى'),
  covered_by_title: by('مغطى بعنوان'),
  covered_by_other_visual: rows.filter((r) => r.verdict.startsWith('مغطى بـ') && r.verdict !== 'مغطى بخط زمنى' && r.verdict !== 'مغطى بعنوان').length,
  needs_element: need.length,
  rows,
};
fs.writeFileSync(outPath, JSON.stringify(res, null, 1));

console.log(`positions ${rows.length} | خط زمنى ${res.covered_by_timeline} | عنوان ${res.covered_by_title} | رسم تانى ${res.covered_by_other_visual} | بلا أى عنصر ${res.needs_element}`);
for (const r of need) console.log(`NEEDS ${r.n} ${r.block} ${r.from}-${r.to} ${r.values} | ${r.text.slice(0, 80)}`);
