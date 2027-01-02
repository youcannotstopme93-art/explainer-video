# تقرير تحقق — DEFECT_REGISTRY v5 (نهائي عند `86277e5`)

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
registry 86277e5cc02e · defects 81 · verified 61 · NOT verified 20
(partial 7 · open 7 · doc-only 1 · code-only 3 · unverified 2) · decisions excluded 13 · closure CLOSED 0
no contradictions
rc=0
```

| | |
|---|---|
| صفوف العيوب | **81** (فيهم 26 صف `P` مربوط بـ`maps_to` = أسماء تانية لنفس العيب) |
| **عيوب متمايزة** | **55** |
| متحققة عند المراجع | **61** |
| **مش متحققة** | **20** = 7 PARTIAL · 7 OPEN · 1 DOC_ONLY · 3 CODE_ONLY · 2 UNVERIFIED |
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

## ٦) التلاتة اللي في الليدجر — افحصوا واحد واحد

| البند | الحالة | الدليل اللي شفته |
|---|---|---|
| **GATE_SELFTEST** | **VERIFIED** | `node bin/gate_selftest.mjs` عند `86277e5` → **`GATE SELFTEST PASS: 134/134`**، rc=0، والسجل مكتوب ومربوط بفيلم `b2ac982916c6` |
| **CLEANROOM** («البناء بيمشي») | **PARTIAL** | `node bin/smoke_stages_tests.mjs` → **7 PASS** (measure · mix · encode · assemble …) وبعدها **rc=124** (timeout 100s) بدون أي FAIL — بيتعلّق على المتصفح مش على كود |
| **P0_CLEANROOM** («البوابة من كلون نضيف») | **UNVERIFIED** | المشروع **موجود في الشجرة** (episode.json + المواد + الفيلم + render_report) ✔. بس الرن عند `86277e5` بيموت على `[gate] glyph check failed: Cannot find module 'playwright-core'`. عند `d0bb2b5` نفس الأمر خلص في 40.5s وطلع 101 بند — يعني الفرق في اعتماد المتصفح عند الـHEAD ده |

## ٧) RF-20 — إصلاح معتمد

قرارك اتسجّل جوه البند: **إصلاح معتمد ومطلوب** — غياب السجل = UNVERIFIED، والـUNVERIFIED بيوقف التسليم زي FAIL. البند فضل **OPEN** لحد ما يتصلح (`bin/constitution_v2.mjs:2701`) **ويتقاس**.

## ٨) اللي مستني منك

1. **للباني:** بعد ما الريجستري يستقر، لازم `node bin/verify_versions.mjs --write-lock` — الريجستري بقى في مكان الملف المتتبَّع (`docs/closure/DEFECT_REGISTRY.json`) فهو بيختلف عن القفل، والبوابة هترفض لحد ما يتثبّت.
2. **CR-07 / RF-21**: السطرين 1757 و1895 يتحولوا لـ`ctx.epDir` — القرار متسجل، مستني التنفيذ والقياس.
