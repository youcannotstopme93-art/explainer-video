#!/usr/bin/env node
// Apply the 48-unit plan to episode.json: 15 extensions of existing elements
// and 14 new elements (13 titles + 1 counter).
//
// Idempotent: running it twice changes nothing the second time.
// Every new on-screen text is taken from the spoken unit it sits on; nothing
// is invented, no number that is not in the script.
//
//   node bin/units48_apply.mjs <episode.json> [--dry]
import fs from 'node:fs';

const epPath = process.argv[2] || '/tmp/v6f/episode.json';
const dry = process.argv.includes('--dry');
const ep = JSON.parse(fs.readFileSync(epPath, 'utf8'));
const byId = new Map(ep.blocks.map((b) => [b.id, b]));

// --- 15 extensions: element id -> the unit (absolute seconds) it must cover
const EXTEND = [
  ['b01.mp', 2.97, 7.11], ['b01.mp', 9.77, 10.97], ['b03.il', 83.15, 84.89],
  ['b06.il', 169.8, 179.65], ['b08.il', 236.62, 238.87], ['b10.il', 296.92, 299.44],
  ['b11.mp', 325.4, 329.71], ['b15.il', 443.3, 447.28], ['b19.il', 563.55, 565.92],
  ['b20.il', 595.03, 599.75], ['b24.mp', 690.6, 696.47], ['b24.mp', 709.91, 717],
  ['b24.mp', 718.11, 719.61], ['b27.il', 804.62, 809.65],
];

// --- 13 new titles + 1 counter: block, absolute window, words, gold word, source sentence
const NEW = [
  ['b07', 197.0, 200.59, 'زيارة', 'رونوك', 'الصغيرة يزور رونوك وبعدين يكمل شمال بس'],
  ['b07', 207.51, 209.94, 'المعسكر', 'القديم', 'المعسكر القديم سابه وصلّحوا البيوت'],
  ['b09', 240.45, 246.05, 'خسارة', 'أول راجل', 'المستعمرة خسرت واحد من ناسها وخسرت ثقة الناس اللي حواليها والناس خافت وطلبت من'],
  ['b09', 260.95, 264.36, 'أول مولودة', 'إنجليزية', 'طفلة إنجليزية تتولد في أمريكا وقبل ما يمشي'],
  ['b09', 266.6, 269.81, 'علامة على', 'شجرة', 'اللي هيروحوه يتكتب على شجرة أو على باب ولو كانوا'],
  ['b14', 417.75, 419.28, 'أدوات', 'تقيلة', 'وأدوات تقيلة مرمية في'],
  ['b17', 497.91, 508.32, 'حملة', 'جيلبرت', 'وجيلبرت ومعاه أربعة من رجاله اتقتلوا والباقي رجع إنجلترا ووايت ما رجعش أمريكا بس الحكاية خلصتش كرواتوان دي إيه أصلاً كرواتوان'],
  ['b18', 533.39, 537.76, 'عدّاد', 'نورمبرج', 'مقبض سيف زناد بندقية عدّاد نورمبرج زي اللي اتلقى في رونوك'],
  ['b23', 683.51, 689.35, 'برج', 'المراقبة', 'البرج ولا إمتى بالظبط مش عارفين مين مش استنتاج'],
  ['b25', 720.11, 724.37, 'نسخة أصغر', 'باهتة', 'وتحت البقعة الكبيرة فيه نسخة أصغر باهتة من نفس الشكل وفيه'],
  ['b25', 741.89, 749.98, 'فخار', 'إنجليزي', 'فخار تقول إن فيه ناس عاشت هناك مش عدّوا عدّي والمؤسسة اللي بتحفر هناك بتقدّر إن المجموعة اللي ممكن تكون عاشت في الموقع'],
  ['b29', 840.11, 842.45, 'بلا', 'سجل', 'هناك مفيش سجل بيقول هي لقيت'],
  ['b29', 860.17, 869.7, 'نظرية', 'الجوع', 'كلها بالموت من الجوع الإسبان مفيش دليل على هجوم إسباني على المستعمرة تشيسابيك ده لكن لحد دلوقتي'],
];

let changed = 0;
for (const [id, a, z] of EXTEND) {
  for (const b of ep.blocks) {
    for (const el of b.elements || []) {
      if (el.id !== id) continue;
      const relIn = Math.max(0, +(a - b.audioStart - 0.2).toFixed(2));
      const relOut = Math.min(b.seconds, +(z - b.audioStart + 0.3).toFixed(2));
      if (relIn < el.in) { if (!dry) el.in = relIn; changed++; }
      if (relOut > el.out) { if (!dry) el.out = relOut; changed++; }
    }
  }
}

for (const [block, a, z, text, gold, sentence] of NEW) {
  const b = byId.get(block);
  if (!b) throw new Error('no block ' + block);
  const inRel = +(a - b.audioStart).toFixed(2);
  const outRel = +(z - b.audioStart).toFixed(2);
  if (inRel < 0 || outRel > b.seconds) throw new Error(`${block} ${a}-${z} outside the block (${b.seconds}s)`);
  b.titles = b.titles || [];
  const exists = b.titles.some((t) => t.text === text && Math.abs(t.in - inRel) < 0.05);
  if (!exists) {
    b.titles.push({ text, gold, in: inRel, out: outRel, source: 'units48_plan' });
    changed++;
  }
}

// the counter on the spoken year 2021
{
  {
    const block = 'b22';
    const sentence = 'وحملة ٢٠٢١ كانت آخرها وكانت بتدور على حاجة تانية خالص';
    const a = 630.11, z = 634.58;
    const b = byId.get(block);
    const inRel = +(a - b.audioStart).toFixed(2);
    const outRel = +(z - b.audioStart).toFixed(2);
    b.elements = b.elements || [];
    const has = b.elements.some((el) => el.id === 'b22.cnt2021');
    if (!has) {
      b.elements.push({
        id: 'b22.cnt2021', type: 'counter', in: inRel, out: outRel, hold: 4,
        rect: { x: 360, y: 100, w: 1200, h: 520 },
        source: { line: 'the words spoken in this block', text: sentence },
        data: { value: 2021, label: 'آخر حملة', unit: '' },
        anchor: { word: 'حملة', at: a },
      });
      changed++;
    }
  }
}

// sort titles by in so the order matches the film
for (const b of ep.blocks) if (b.titles) b.titles.sort((x, y) => x.in - y.in);

if (!dry) fs.writeFileSync(epPath, JSON.stringify(ep, null, 1));
console.log(`${dry ? 'would change' : 'changed'} ${changed} field(s) in ${epPath}`);
