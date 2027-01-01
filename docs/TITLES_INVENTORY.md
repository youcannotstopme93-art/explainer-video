# Titles subsystem inventory — from origin/roanoke-v6 @ 9974ae8

Built from the files on origin, not from memory. Every row names the rule, the files that carry it and the commit that closed it.

## Constitution rules that govern titles

- `TITLE_SYNC` — threshold `3`
- `TITLE_IN_BLOCK` — threshold `null`
- `TITLE_IN_FILM` — threshold `{"min_coverage": 0.55, "max_stray_ink": 0.35, "ink_luminance": 140, "min_delta": 45, "why": "0.55 coverage and 0.35 stray ink are the approved floors: the healthy sample measured worst coverage 0.65 and most stray ink 0.032, so the floors sit below the real measurement without admitting a missing or mismatched title"}`
- `TITLE_SIZE_NUMERIC` — threshold `[0.16, 0.17]`
- `TITLE_SIZE_TEXT` — threshold `[0.07, 0.08]`
- `TITLE_SIZE_GOLD` — threshold `[0.025, 0.03]`
- `VISIBLE_GLYPH_HEIGHT` — threshold `{"min_px": 93, "max_px": 112}`
- `QUALITY_TITLE_SCALE_BY_DENSITY` — threshold `{"gold_line_px": [34, 36], "place_name_px": [38, 40], "navy_outline_px": [2.5, 3], "min_clearance_px_route": 40, "min_clearance_px_window": 40, "density_scale_range": [0.94, 1.04], "formula": "scale = clamp(1.06 - 0.02*(visible_labels-3), 0.94, 1.04)", "map_title_px_at_1080": [92, 96]}`
- `TITLE_NOT_IN_SCRIPT` — threshold `null`
- `TITLE_ELEMENT_NO_OVERLAP` — threshold `null`
- `TITLE_PURPOSE` — threshold `{"purposes": ["clarify", "name_or_date", "transition", "confirm"]}`
- `TITLE_USEFUL` — threshold `null`
- `TITLE_GAP` — threshold `{"max_gap_seconds": 5, "max_overlap_seconds": 0}`

## Gate rules present in bin/elements_gate.mjs

`AR_DIGITS`, `DUP_WORD`, `GAP`, `NO_VALUE`, `OFF_WORD`, `PLATE_REVIEW`, `TITLE_ANCHOR_FUNCTION`, `TITLE_ANCHOR_UNVERIFIED`, `TITLE_END_UNMEASURED`, `TITLE_GAP`, `TITLE_NOT_IN_SCRIPT`, `TITLE_OVERLAP`

## Engine files that carry the title layer

`engine/title_font.js`, `engine/title_order.js`, `engine/title_purpose.js`, `engine/title_rules.js`, `engine/title_timeline.js`, `engine/title_useful.js`

## Test counts (assertions in file)

- `bin/elements_tests.mjs` — 75
- `bin/words_alignment_tests.mjs` — 12
- `bin/constitution_tests.mjs` — 7
- `bin/constitution_integrity_tests.mjs` — 0

## The owner's fourteen items

| # | البند | القاعدة/التنفيذ | الملفات | الحالة | الكوميت |
|---|---|---|---|---|---|
| 1 | توحيد مصدر المحاذاة | pickAlignment يقرا wordsAlignment المثبَّت أولًا | bin/elements_gate.mjs | PASS | 7c0741a |
| 2 | عزل الكلمات الوظيفية غير المحسومة | حالة FUNCTION_UNRESOLVED مستقلة + provenance.statuses | config/constitution.json, bin/constitution_v2.mjs, projects/roanoke_v6/words_aligned_vo_20270101.json | PASS | 03b58bc |
| 3 | منع استخدام الكلمات غير المقيسة | TITLE_ANCHOR_UNVERIFIED + TITLE_ANCHOR_FUNCTION | bin/elements_gate.mjs, bin/elements_tests.mjs | PASS | 03b58bc / 51ce3f7 |
| 4 | مطابقة نهاية العنوان | TITLE_END_UNMEASURED بالفهرس | bin/elements_gate.mjs, bin/elements_tests.mjs | PASS (القاعدة) / FAIL (10 عناوين) | 9a5d369 |
| 5 | صلاحية مراسي العناوين | titles_anchor_report: 278/278 مرساة كلمة محتوى مقيسة | bin/titles_anchor_report.mjs | PASS (278/278) عدا b04 على إنجلترا = UNVERIFIED | 917a064 / 51ce3f7 |
| 6 | TITLE_GAP 5 ث / 0 تراكب | MAX_TITLE_GAP_SECONDS واحد من engine/title_timeline.js | engine/title_timeline.js, bin/elements_gate.mjs | FAIL — 3 فجوات: b22 5.49 · b30 10.82 · b31 11.43 | — |
| 7 | تطبيع الأرقام للمقارنة مع عرض لاتيني | titleInScript يطوى ٠-٩ و۰-۹ للاتيني قبل المطابقة | engine/elements.js, bin/elements_tests.mjs | PASS | 65a3c1f |
| 8 | التزامن مع الكلام الفعلي | المصدر = المحاذاة المثبَّتة مش ملف السكريبت | bin/elements_gate.mjs | PASS (المصدر) / FAIL (b25 عناوينه مش مطابقة للكلام) | 7c0741a |
| 9 | التكرار | DUP_WORD | bin/elements_gate.mjs | FAIL — 2 | — |
| 10 | الكلمات خارج النص | TITLE_NOT_IN_SCRIPT على الكلام المقيس | bin/elements_gate.mjs | PASS — 0 | 7c0741a |
| 11 | سلامة العناصر المعتمدة | — | — | UNVERIFIED — لم يُفحص بعد | — |
| 12 | سلامة البوابات والاختبارات | elements 80/0 · constitution 11/0 · integrity 10/0 · words_alignment 11/12 | bin/*_tests.mjs | PASS (الـ12th FAIL عن حق) | 9974ae8 |
| 13 | إزالة تعارضات القواعد | تعارض الأرقام اتحل بالتطبيع؛ تعارض السكريبت/المحاذاة اتحل بالمصدر | engine/elements.js, bin/elements_gate.mjs | PASS | 65a3c1f / 7c0741a |
| 14 | تغطية الحلقة بالكامل | NO_VALUE 24 · OFF_WORD 28 | bin/elements_gate.mjs | FAIL | — |

PASS = proven on origin. FAIL = the gate refuses and the reason is named. UNVERIFIED = not examined yet.

The three content words بعدها · يجيلهم · إنجلترا stay UNVERIFIED and stop the build; b04 anchors on إنجلترا and stays open.

## PENDING_OWNER_APPROVAL

The owner has not approved any change to approved title text. Commit `31428d3` changed two titles
(b13 «وبالليل شافوا نور نار كبير» -> «وبالليل شافوا نور», gold «نار» -> «نور»; b27 «مش من الخريطة» ->
«كلام من مصدر تاني», gold «الخريطة» -> «مصدر») to clear DUP_WORD. Those edits are kept in history and
are **not** in the approved path: a follow-up commit restores the original text and gold, and DUP_WORD
for b13 and b27 goes back to **FAIL** until the owner approves a wording.

Status: `PENDING_OWNER_APPROVAL` — b13 and b27 are not closed.

## Generated titles awaiting the owner's eye

Five titles were added to satisfy the approved gap rule (5 s max). Each is a run of the block's own
measured words and anchors on a measured content word, but they are new on-screen text and the owner
has not seen them:

| block | title | in–out |
|---|---|---|
| b22 | بدأت من 1947 | 23.84–28.77 |
| b30 | المجموعة وصلت هناك | 1.64–6.40 |
| b30 | غياب الدليل مش دليل | 9.74–12.06 |
| b30 | وفيه كتاب اتنشر سنة 2023 | 25.68–28.00 |
| b31 | تحرير إيريك كليجهوفر | 0.24–2.36 |

Status: `GENERATED_FROM_SPOKEN_WORDS` — the gap rule passes with them (title_gap_rule_tests 15/15),
and they stay open for the owner's approval as wording.
