#!/usr/bin/env node
// Every spoken position that carries a number, judged by ONE rule.
//
// Rule (owner, 2027-01-01):
//   1. A spoken year or date -> it belongs to the timeline of its period.
//      The verdict is not "deserves / does not deserve"; it is
//      "covered by <timeline element>" or "not covered".
//      Covered means: a timeline element that lists that year as an event is
//      on screen while the year is spoken. A timeline that lists the year but
//      is not on screen at that moment does not cover it.
//   2. A number that is not a year -> a table only when the sentence splits a
//      total into parts, or compares numbers on one axis. Otherwise the
//      position gets a title or a graphic, not a table.
//
// Nothing here invents a number: every value in the output is copied from the
// spoken unit it came from.
import fs from 'node:fs';

const epPath = process.argv[2] || '/tmp/v6f/episode.json';
const bmPath = process.argv[3] || 'content/beat_map.json';
const outPath = process.argv[4] || '/tmp/number_positions.json';

const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const bm = JSON.parse(fs.readFileSync(bmPath, 'utf8'));

const AR = '٠١٢٣٤٥٦٧٨٩';
const toAscii = (s) => s.replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));
const norm = (s) => toAscii(s).replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي');

// timeline elements that are on screen, with their absolute window and events
const timelines = [];
for (const b of ep.blocks) {
  for (const el of b.elements || []) {
    if (el.type !== 'timeline') continue;
    timelines.push({
      id: el.id,
      block: b.id,
      absIn: +(b.audioStart + el.in).toFixed(2),
      absOut: +(b.audioStart + el.out).toFixed(2),
      events: ((el.data && el.data.events) || el.events || []).map((e) => norm(String(e.label ?? e.at ?? e))),
      years: ((el.data && el.data.events) || el.events || [])
        .map((e) => String(e.at ?? '').match(/^(1[5-9]\d\d|20\d\d)$/)?.[1])
        .filter(Boolean),
    });
  }
}

const YEAR = /\b(1[5-9]\d\d|20\d\d)\b/;
const rows = [];
let n = 0;
for (const u of bm.rows) {
  const text = norm(u.text || '');
  const years = [...text.matchAll(new RegExp(YEAR.source, 'g'))].map((m) => m[1]);
  const allNums = [...text.matchAll(/\d+/g)].map((m) => m[0]);
  if (!allNums.length) continue;
  n += 1;
  const from = +u.from.toFixed(2);
  const to = +u.to.toFixed(2);
  const mid = +((from + to) / 2).toFixed(2);

  if (years.length) {
    const covers = timelines.filter(
      (t) => mid >= t.absIn && mid <= t.absOut && years.some((y) => t.years.includes(y))
    );
    rows.push({
      n, block: u.block, from, to, text: u.text, title: u.title,
      kind: 'سنة/تاريخ',
      values: years.join(' · '),
      verdict: covers.length ? `مغطى بـ ${covers.map((c) => c.id).join(' + ')}` : 'مش مغطى',
      reason: covers.length
        ? 'الخط الزمنى اللى فيه السنة دى معروض وقت نطقها'
        : 'السنة منطوقة ومفيش خط زمنى لفترتها على الشاشة وقتها',
      timeline_merit: true,
      table_merit: false,
    });
    continue;
  }

  // not a year: split-a-total or compare-on-one-axis?
  const nums = allNums.map(Number);
  const splitWord = /من\s*أصل|منهم|بس\s*\d|واحد\s*من/.test(text);
  const MONTH = /أغسطس|يوليو|أكتوبر|يناير|فبراير|مارس|أبريل|مايو|يونيو|سبتمبر|نوفمبر|ديسمبر/;
  if (!years.length && MONTH.test(text)) {
    rows.push({
      n, block: u.block, from, to, text: u.text, title: u.title,
      kind: 'تاريخ بلا سنة', values: allNums.join(' · '),
      verdict: 'مش مغطى',
      reason: 'تاريخ منطوق من غير سنة — مالوش خط زمنى على الشاشة وقتها',
      timeline_merit: true, table_merit: false,
    });
    continue;
  }
  const compare = nums.length >= 2 && new Set(nums).size >= 2 && /(\d\s*و\s*\d)|(\d\s*لـ\s*\d)/.test(text);
  const tableMerit = (splitWord && nums.length >= 2) || compare;
  rows.push({
    n, block: u.block, from, to, text: u.text, title: u.title,
    kind: 'رقم مش سنة',
    values: allNums.join(' · '),
    verdict: tableMerit ? 'يستحق جدول' : 'مش جدول',
    reason: tableMerit
      ? (splitWord ? 'الجملة بتقسّم إجمالى على أجزاء' : 'الجملة بتقارن أرقام على نفس المحور')
      : 'رقم مفرد أو مدة مش متقسّمة ولا متقارنة — عنوان أو رسم',
    timeline_merit: false,
    table_merit: tableMerit,
  });
}

const res = {
  rule: 'سنة/تاريخ منطوق → الخط الزمنى لفترته (مغطى/مش مغطى). رقم مش سنة → جدول بس لما يتقسّم إجمالى أو يتقارن على محور واحد.',
  positions: rows.length,
  timelines_on_screen: timelines,
  rows,
};
fs.writeFileSync(outPath, JSON.stringify(res, null, 1));

const count = (f) => rows.filter(f).length;
console.log(`positions ${rows.length}`);
console.log(`  سنة/تاريخ: ${count((r) => r.kind === 'سنة/تاريخ')} — مغطى ${count((r) => r.verdict.startsWith('مغطى'))} · مش مغطى ${count((r) => r.verdict === 'مش مغطى')}`);
console.log(`  رقم مش سنة: ${count((r) => r.kind === 'رقم مش سنة')} — يستحق جدول ${count((r) => r.table_merit)} · مش جدول ${count((r) => r.verdict === 'مش جدول')}`);
for (const r of rows) console.log(`${String(r.n).padStart(2)} ${r.block} ${r.from}-${r.to} [${r.kind}] ${r.values} -> ${r.verdict} | ${r.text.slice(0, 70)}`);
