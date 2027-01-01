#!/usr/bin/env node
// The 48 speech units with no element of their own: what is on screen while
// each is said, and the lightest existing-vocabulary element that covers it.
//
// Vocabulary is closed (owner): title · map · illustration · counter.
// Order of preference: nothing (already covered) > extend the illustration or
// map already in this block > counter for a lone spoken year > title.
// On-screen text comes from the script only.
import fs from 'node:fs';

const epPath = process.argv[2] || '/tmp/v6f/episode.json';
const bmPath = process.argv[3] || 'content/beat_map.json';
const outPath = process.argv[4] || '/tmp/units48_plan.json';

const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const bm = JSON.parse(fs.readFileSync(bmPath, 'utf8'));
const byId = new Map(ep.blocks.map((b) => [b.id, b]));

const NAMES = ['جرينفيل', 'دريك', 'هورتون', 'وايت', 'مانتيو', 'رالي', 'سميث', 'جيلبرت', 'ستراتشي', 'فيرنانديز', 'هاريوت', 'جانز'];
const PLACES = ['كرواتوان', 'رونوك', 'جيمستاون', 'تشيسابيك', 'إنجلترا', 'إسبانيا', 'سايت إكس'];
const AR = '٠١٢٣٤٥٦٧٨٩';
const toAscii = (s) => s.replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));

const rows = [];
for (const u of bm.rows) {
  if (u.has_element) continue;
  const b = byId.get(u.block);
  const drawn = [];
  for (const t of b.titles || []) {
    drawn.push({ id: `${b.id}.title`, kind: 'title', a: +(b.audioStart + t.in).toFixed(2), z: +(b.audioStart + t.out).toFixed(2), text: `${t.text} ${t.gold || ''}`.trim() });
  }
  for (const el of b.elements || []) {
    drawn.push({ id: el.id, kind: el.type, a: +(b.audioStart + el.in).toFixed(2), z: +(b.audioStart + el.out).toFixed(2), text: '' });
  }
  const from = +u.from.toFixed(2), to = +u.to.toFixed(2);
  const covers = drawn.filter((d) => d.a <= from + 0.15 && d.z >= to - 0.15);
  const partial = drawn.filter((d) => !covers.includes(d) && Math.min(d.z, to) - Math.max(d.a, from) > 0.15);
  const text = u.text;
  const ascii = toAscii(text);
  const visuals = (b.elements || []).filter((el) => el.type === 'illustration' || el.type === 'map');

  let plan, why;
  if (covers.length) {
    plan = 'مفيش — مغطى';
    why = 'عنصر على الشاشة من أول الوحدة لآخرها: ' + covers.map((c) => c.id).join(' + ');
  } else if (visuals.length) {
    const host = visuals
      .map((el) => ({ id: el.id, d: Math.min(Math.abs(b.audioStart + el.out - from), Math.abs(b.audioStart + el.in - to)) }))
      .sort((x, y) => x.d - y.d)[0];
    plan = 'تمديد ' + host.id;
    why = 'مشهد وصفي — نفس الرسم/الخريطة الموجودة فى نفس البلوك تفضل على الشاشة؛ مفيش عنصر جديد';
  } else if (/\b(1[5-9]\d\d|20\d\d)\b/.test(ascii)) {
    plan = 'counter';
    why = 'سنة واحدة منطوقة بلا رسم فى البلوك — عدّاد، مش جدول ومش خط زمنى';
  } else if (to - from <= 1.5 && (b.titles || []).length) {
    const near = (b.titles || [])
      .map((t) => ({ id: `${b.id}.title`, d: Math.min(Math.abs(b.audioStart + t.out - from), Math.abs(b.audioStart + t.in - to)) }))
      .sort((x, y) => x.d - y.d)[0];
    plan = 'تمديد ' + near.id;
    why = 'جزء قصير من جملة عنوانها موجود — مد حافة العنوان بدل عنوان جديد';
  } else if (NAMES.some((n) => text.includes(n))) {
    plan = 'title';
    why = 'اسم شخص منطوق — العنوان أخف عنصر بيخدم الاسم';
  } else if (PLACES.some((p) => text.includes(p))) {
    plan = 'title';
    why = 'مكان منطوق بلا رسم فى البلوك — عنوان';
  } else {
    plan = 'title';
    why = 'جملة وصفية بلا أى رسم فى البلوك — عنوان قصير من كلمات السكريبت';
  }
  rows.push({
    block: u.block, from, to, seconds: +(to - from).toFixed(2), text,
    on_screen: covers.length ? covers.map((c) => c.id).join(' + ') : (partial.map((p) => p.id).join(' + ') || 'مفيش'),
    plan, why, anchor: { word: text.split(/\s+/)[0], at: from },
  });
}

const res = {
  units: rows.length,
  covered: rows.filter((r) => r.plan.startsWith('مفيش')).length,
  extensions: rows.filter((r) => r.plan.startsWith('تمديد')).length,
  counters: rows.filter((r) => r.plan === 'counter').length,
  titles: rows.filter((r) => r.plan === 'title').length,
  rows,
};
res.new_elements = res.counters + res.titles;
fs.writeFileSync(outPath, JSON.stringify(res, null, 1));
console.log(`units ${res.units} | covered ${res.covered} | extensions ${res.extensions} | counters ${res.counters} | titles ${res.titles} | new elements ${res.new_elements}`);
for (const r of rows) console.log(`${r.block} ${r.from}-${r.to} (${r.seconds}s) ${r.plan.padEnd(18)} | ${r.text.slice(0, 60)}`);
