# تقرير التوليد — DEFECT_REGISTRY v6 عند `b12ae8d`

**HEAD اللي اتولّد عليه:** `b12ae8d62eb9` (رأس `fix/runner-and-records` الآن)
**الملفات:** `docs/closure/DEFECT_REGISTRY.json` · `docs/closure/evidence/reviewer/runlog.json` · `docs/closure/tools/defect_registry_check.mjs`
**مفيش إعلان إغلاق. `closure CLOSED = 0` زي ما هو.**

---

## ١) ليه تقريري كان بيشاور على `86277e5` والريجستري مدفوع في `b12ae8d`

الترتيب الزمني الفعلي (من `git log`):

| الوقت | الكوميت | اللي حصل |
|---|---|---|
| 09:56:24 | **`86277e5`** | الباني دخل ريجستري جيلي الأول (v1) + «gap table» مولّدة منه. **ده الـHEAD اللي ولّدت عليه v5** |
| 10:03:13 | **`46eb462`** | إصلاح RF-20: السجل الغايب بقى UNVERIFIED |
| 10:03:16 | **`e78b5a4`** | RF-20 اتسجل في الليدجر ومربوط بـ`46eb462` |
| ~10:04 | `c1b15f6` | ريجستري v2 بتاعي (81 صف) + تقرير التحقق، **بدون تعديل** |
| ~10:06 | `d2be474` | ريجستري v5 بتاعي + تقرير التحقق، **بدون تعديل** |
| ~10:08 | `74178b5` | إصلاح CR-07: شيكات المؤثرات بتقرا شيت الحلقة |
| ~10:08 | `e951458` | CR-07 اتسجل في الليدجر ومربوط بـ`74178b5` |
| ~10:09 | `0dbbcb2` | البوابة بتقيس العناوين بدون متصفح |
| ~10:10 | `21212b5` | RENDER_REPORT_COVERAGE |
| 10:10:36 | **`b12ae8d`** | سجل تشغيل المراجع في المسار اللي الريجستري بيسمّيه |

**الخلاصة:** `86277e5` كان **آخر HEAD قرأته وولّدت عليه**، والملف المدفوع في `d2be474` هو نفس التوليد **بدون تعديل**. الكوميتات اللي بعده (`46eb462` · `e78b5a4` · `74178b5` · `e951458` · `0dbbcb2` · `21212b5` · `b12ae8d`) **ملحقتش أقراها**، فالتقرير كان تاريخي مش حالي.

**التاريخي والحالي بقى مكتوب جوه الريجستري:**

```json
"generated_at_head": "b12ae8d62eb9...",
"committed_at": {"commit": "d2be474", "carries": "registry v5 generated at 86277e5",
                 "note": "historical generation: the commit that carries these exact bytes is recorded in docs/closure/GENERATION_BINDING.json"},
"reviewed_heads": [
  {"head": "3da0dbc...", "date": "2027-01-02T09:58+02:00", "superseded": true},
  {"head": "86277e5...", "date": "2027-01-02T10:02+02:00", "superseded": true},
  {"head": "b12ae8d...", "date": "2027-01-02T10:17+02:00", "superseded": false}
]
```

**والكوميتات اللي اتعملت عليها التوليدات:**
| التوليد | الـHEAD | الكوميت اللي دفعه |
|---|---|---|
| v1 | `3da0dbc` | `86277e5` |
| v2 (81 صف) | `3da0dbc` | `c1b15f6` |
| v5 | `86277e5` | `d2be474` |
| **v6 (ده)** | **`b12ae8d`** | **لسه مش مدفوع** |

---

## ٢) اللي اتولد على `e78b5a4` و`46eb462`

| الكوميت | اللي فيه | أثر على الريجستري |
|---|---|---|
| **`46eb462`** | إصلاح RF-20: `bin/constitution_v2.mjs:2706` بقى `return UNVERIFIED` لما `build_settings.json` مفيهوش bitrate مطلوب (كان `FAIL`)، مع النص «the rule cannot say whether the master meets the 320k floor» | **RF-20 وCR-04 اتحققوا**: `master_audio_rule_tests` رجع «an unrecorded request is UNVERIFIED, not FAIL» PASS |
| **`e78b5a4`** | RF-20 اتسجل في الليدجر، `sha_at_commit` مربوط بـ`46eb462` | الليدجر بقى فيه صف RF-20 — **اتشال من جروب `P` عشان مايتكررش** (بقى في جروب `RF`) |
| `74178b5` + `e951458` | CR-07: `1758` و`1898` بقوا `ctx.epDir \|\| ctx.outDir`؛ الليدجر مربوط بـ`74178b5` | **CR-07 وRF-21 اتحققوا**: `sfx_sheet_source_tests` 4 PASS rc=0 وبيبني `ctx` بـ`epDir` منفصل عن `outDir` |

---

## ٣) الصفوف مقابل العيوب المتمايزة — 95 صف مقابل 56 عيب

```
95 صف = 82 صف عيب + 13 صف قرار مالك (DEC)
82 صف عيب = 51 صف أساسي (C=17 · CR=9 · RF=21 · D=4) + 31 صف من الليدجر (P)
من الـ31: 26 صف alias (فيهم maps_to) + 5 صف فريد
56 عيب متمايز = 51 أساسي + 5 فريد
```

**الـ26 alias — مين بيعيد مين (كلهم في `aliases.map` جوه الريجستري):**

| صف الليدجر | بيعيد | | صف الليدجر | بيعيد |
|---|---|---|---|---|
| JOURNAL_NOT_REUSED | C-01 | | SYSTEM_READ | RF-01 |
| FIRST_RUN_PROOF | C-08 | | THRESHOLDS | RF-13 |
| P0_FIRST_RUN_PROOF | C-08 | | FIVE_RULES_PIXELS | RF-14 |
| BLACK_GAPS | C-05 | | RULE_BASIS_FALSE_DECLARED | RF-14 |
| AUDIT_LINE_SEALED | RF-05 | | RULE_BASIS_NO_FALSE_WIRED | RF-14 |
| CODE_DIGEST | RF-03 | | EPISODE_ONLY_RULES | RF-14 |
| GATE_TESTED | RF-04 | | MIX_ATOMIC | RF-10 |
| GATE_WIRING | RF-02 | | REMEASURE_FROM_FILM | RF-07 |
| MASTER_AUDIO_FROM_STREAM | RF-12 | | SHOT_LIST_APPROVED | C-11 |
| P0_MASTER_AUDIO_FROM_STREAM | RF-12 | | EPISODE_JSON_BYTES | C-17 |
| STAGE_LOG_WRITTEN_BY_PRODUCE | RF-17 | | P0_EPISODE_JSON_BYTES | C-17 |
| SECOND_TEST_ARTEFACTS_TRACKED | RF-18 | | TITLE_HEIGHT_FIXTURE | D-GLYPH-03 |
| MEASURE_BUILD_TITLES_DREW_NOTHING | RF-19 | | P0_TITLE_HEIGHT_FIXTURE | D-GLYPH-03 |

**الـ5 الفريدة في `P`:** `CLEANROOM` (PARTIAL) · `P0_CLEANROOM` (UNVERIFIED) · `GATE_SELFTEST` (VERIFIED) · `RENDER_REPORT_COVERAGE` (UNVERIFIED) · `CR-07` (اتحقق — بقى في جروب CR فمااتحسبش في P).

**ليه ده مهم:** 95 صف **مش** دليل على صحة 56 عيب. الصفوف الزيادة هي:
- **13 قرار مالك** — مش عيوب أصلًا.
- **26 اسم تاني** لنفس العيب (الليدجر بيسمّيه باسم، وأنا بسمّيه برقم).
الرقم اللي يستاهل المقارنة هو **56 عيب متمايز · 64 متحقق · 18 مش متحقق · 0 إغلاق**.

---

## ٤) الأرقام الحالية

```
registry b12ae8d62eb9 · defects 82 · verified 64 · NOT verified 18
(partial 7 · open 4 · doc-only 1 · code-only 3 · unverified 3) · decisions excluded 13 · closure CLOSED 0
no contradictions · rc=0
```

| البند | الحالة |
|---|---|
| عيوب متمايزة | **56** |
| متحققة عند المراجع | **64 صف** (منهم 26 alias) |
| مش متحققة | **18 صف** = 7 PARTIAL · 4 OPEN · 1 DOC_ONLY · 3 CODE_ONLY · 3 UNVERIFIED |
| قرارات مالك | **13** مستبعدة |
| **إغلاق نهائي** | **0** |

---

## ٥) سجل التشغيل عند `b12ae8d`

23 ملف تست: **21 rc=0**، و**2 مش صفر**:
- `produce_tests` rc=1 — 20 passed / 1 failed على `PLATE_COVERS_BLOCK` (فيكستشر، مش متصفح).
- `smoke_stages_tests` rc=124 — timeout عند 100s بعد 7 PASS (بيتعلّق على المتصفح).

---

## ٦) اللي محتاج تنفيذ

1. **الباني:** الريجستري اتغيّر، فلازم `node bin/verify_versions.mjs --write-lock` بعد ما تستقر النسخة، وإلا البوابة هترفض.
2. الريجستري v6 **مش مدفوع** — مكتوب في `committed_at` إن اللي في الشجرة هو توليد `86277e5`.
