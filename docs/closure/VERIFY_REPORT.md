# تقرير تحقق — DEFECT_REGISTRY v4 (نهائي عند `86277e5`)

**HEAD:** `86277e5cc02e` — «the gap table is generated from the reviewer's registry, one row per defect»
**الملفات:** `docs/closure/DEFECT_REGISTRY.json` · `docs/closure/evidence/reviewer/runlog.json` · `docs/closure/tools/defect_registry_check.mjs` · التقرير ده
**كلها في الشجرة عندي — ماعملتش كوميت ولا دفعت.**

---

## ١) قرار CR-07 اتسجّل

**قرار صاحب المشروع:** القاعدة تقرا `epDir/sfx-cues.json`. شيت المؤثرات مادة مؤلَّفة من المشروع، مكانه جذر المشروع مش `out/` — و`out/` متجاهَل في git، فحط مادة مؤلَّفة جواه هو نفس العيب.

| | المسار |
|---|---|
| البوابة بتقرا الآن | `out/sfx-cues.json` — `bin/constitution_v2.mjs:1895` (SFX_SOURCED) و`:1757` (SFX_SEPARATE_TRACKS) |
| المكان الصح | `epDir/sfx-cues.json` — جذر المشروع (32 cue موجودة) |

**الإصلاح المطلوب:** السطرين يتحولوا من `ctx.outDir` لـ`ctx.epDir`، وبعدها قياس.
**CR-07 وRF-21 فضلوا OPEN** — القرار مسجّل جوه البندين، والبند مايتقفلش بالكود قبل ما يتقاس.

---

## ٢) القفل اتصلح — وأنا اللي كنت بكسره

| الـHEAD | `verify_versions` |
|---|---|
| `3da0dbc` | **REFUSED** — `bin/closure_pack.mjs` DIFFERS (القفل `17e94330…` / القرص `fe81a9ea…`). القفل كان بايت فعلًا |
| `86277e5` | **ACCEPTED — all 301 files match VERSIONS.lock** |

**تصحيح على كلامي:** في `86277e5` كان فيه ملف واحد UNLOCKED — وطلع **ملفي أنا** (`bin/defect_registry_check.mjs` اللي كتبته في `bin/`). نقلته لـ`docs/closure/tools/` فبقى الفحص ACCEPTED. يعني عيب القفل اللي عند `3da0dbc` كان حقيقي، واللي بعده كان بتاعي.

**ملاحظة لصاحب المشروع:** الريجستري المدموج بقى في الشجرة مكان الملف المتتبَّع (`docs/closure/DEFECT_REGISTRY.json`)، فهو دلوقتي بيختلف عن القفل. لازم `--write-lock` بعد ما تعتمده.

---

## ٣) الأرقام عند `86277e5`

```
$ node docs/closure/tools/defect_registry_check.mjs
registry 86277e5cc02e · defects 81 · verified 60 · NOT verified 21
(partial 6 · open 7 · doc-only 1 · code-only 3 · unverified 4) · decisions excluded 13 · closure CLOSED 0
no contradictions
rc=0
```

| | |
|---|---|
| صفوف العيوب | **81** (فيهم 26 صف `P` مربوط بـ`maps_to` = أسماء تانية لنفس العيب) |
| **عيوب متمايزة** | **55** |
| متحققة عند المراجع | **60** |
| **مش متحققة** | **21** = 6 PARTIAL · 7 OPEN · 1 DOC_ONLY · 3 CODE_ONLY · 4 UNVERIFIED |
| قرارات مالك مستبعدة | **13** |
| **إغلاق نهائي** | **0** (مقصود لحد اعتماد صاحب المشروع) |

**الجروبات:** C=17 · CR=9 · RF=21 · D=4 · P=30 · DEC=13 · X=0.

---

## ٤) سجل التشغيل عند `86277e5`

20 ملف تست. **19 rc=0**، و**`produce_tests` rc=1 — 20 passed / 1 failed**:

```
FAIL  the real episode gets through verify, selftest, episode and frames
      verify,selftest,episode,frames · "rule": "PLATE_COVERS_BLOCK", "exit": 1
```

يعني الفيكستشر بتاع التست نفسه بيقف عند مرحلة `frames` بقاعدة `PLATE_COVERS_BLOCK` — **مش متصفح ومش قفل**. ده مشروع/فيكستشر، ومسجّل كعيب مفتوح في الريجستري (`RF-16`-class: محتوى مش أداة).

---

## ٥) الشيك الآلي

`docs/closure/tools/defect_registry_check.mjs` (نقلته من `bin/` عشان ميبوّظش القفل). بيرفض: حقل ناقص · status/state خارج الليجند · `VERIFIED` مع `evidence_state` مش PROVEN أو العكس · `UNVERIFIED` مع state مش NONE · `closure CLOSED` من غير تلات تستات أو بسجل على HEAD تاني أو rc≠0 أو `remaining` مش فاضي · `run_log` مش متطابق · قرار متحسب عيب · id مكرر · عدّاد المستند مش مطابق.
اختبار عدائي: 3 حالات مزوّرة → 8 problems، وبعد الرجوع rc=0.

---

## ٦) اللي مستني قرارك

1. **RF-20**: الكود يرجع UNVERIFIED بدل FAIL عند غياب سجل الماستر (`bin/constitution_v2.mjs:2701`) — أعتمده إصلاح مطلوب؟
2. **CR-07 / RF-21**: السطرين 1757 و1895 يتحولوا لـ`ctx.epDir` — قرارك اتسجّل، مستني الباني ينفّذه.
3. التلاتة اللي في الليدجر وملهاش مقابل عندي: `CLEANROOM` · `P0_CLEANROOM` · `GATE_SELFTEST` — أفحصهم واحد واحد؟
