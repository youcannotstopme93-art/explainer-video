# حالة طبقة زرار الاشتراك — أين توقفت وكيف تكمّل

## الجاهز

| البند | الملف / القيمة |
|---|---|
| القرار | `config/constitution.json` v2.10 `5a9ebbb0…` · `SUBSCRIBE_BUTTON` + `asset` + `clarification` |
| القرار المسجل | `docs/DECISIONS_LOCKED.json` · `D14_SUBSCRIBE_BUTTON_RULE` · asset `subscribe_button_approved-66cb9768.mp4` · `0cb9a5ee…` |
| القاعدة الزمنية | `bin/subscribe_rule.mjs` — 300 لكل حلقة · 600 من 600 ثانية وطالع · أقل من 600: 300 بس |
| الاختبارات | `bin/subscribe_rule_tests.mjs` 30/30 · `bin/gate_selftest.mjs` 128/128 |
| فصل الطبقة | `bin/subbutton.mjs` — قطع شفافية حاد عند 0.6 + unmix + إيرود 1 بكسل · النتيجة PASS (0 ماجنتا على الغامق والفاتح) |
| التركيب | `bin/overlay_subscribe.mjs` — الطبقة full-frame، فالـoverlay عند 0,0 |
| مشروع النسخة النهائية | `/tmp/roanoke_final` · `episode.json` `692496d36206a6469bae418801a884c3fae5582d633819ffcbc14df01c1917ee` (90,812 بايت · `subscribe.at = [300,600]` · `liftPx 30`) · `public` → symlink · الطبقة مبنية في `out/subscribe_button` |

## الحالة المقاسة

- `SPEC_SCOPE` على `/tmp/roanoke_final` → **PASS** (82 مواصفة وقرار، والمواصفات القديمة مش موجودة في نص الحلقة).
- `SUBSCRIBE_BUTTON` → **FAIL — no film to check**: الفيلم لسه ما اترندرش.

## الخطوات الباقية (بالترتيب)

1. لما رندر `/tmp/roanoke_new` يخلص (31 بلوك + encode): انسخ الفيلم إلى `/tmp/roanoke_final/out/episode.mp4` (النسخة قبل الطبقة تُحفظ كما هي، ببصمتها).
2. `node bin/overlay_subscribe.mjs /tmp/roanoke_final` → ينتج `out/episode_subscribe.mp4` + `out/subscribe_overlay.json` (بصمة الداخل والخارج).
3. `node bin/check_button_only.mjs /tmp/roanoke_final --film=out/episode_subscribe.mp4` → لازم PASS.
4. فريمات عند 300.5 و600.5 من الفيلم النهائي (قص أسفل اليمين) + عدم الظهور عند 295 و605 → دليل بصري.
5. سطر جديد في `docs/VERSION_REGISTER.md`: الفيلم قبل الطبقة والفيلم بعدها، البصمة، الحجم، اللي اتغير.

## قواعد ثابتة

- الماستر `out/episode.mp4` القديم `3b9789af…` ما يتلمسش.
- الزرار المعتمد هو الملف الوحيد؛ ممنوع substitute أو إعادة تصميم — التعديل على طريقة الفصل بس.
- مفيش شرط كلامي للزرار.
