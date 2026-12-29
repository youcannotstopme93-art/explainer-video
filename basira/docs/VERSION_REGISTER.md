# سجل الإصدارات

كل سطر: الملف · الحجم · بصمته الحالية · بصمة النسخة السابقة · اللي اتغير · هل دخل بناء الحلقة.

| الملف | الحجم | SHA-256 | النسخة السابقة | التغيير | دخل البناء |
|---|---|---|---|---|---|
| `engine/block.html` | 10709 | `3af187d10c64c72ccfb11267faf5a3f5969e1b0959e935af0d0ef5ffb459e1e4` | `3af187d10c64c72ccfb11267faf5a3f5969e1b0959e935af0d0ef5ffb459e1e4` | the fade to black at the end of every block was removed; the title CSS is untouched | نعم |
| `bin/mix.mjs` | 38403 | `2a5dde35b6625c832aa014470cb776df57bb1c20bd129015d834382679a95bba` | `2a5dde35b6625c832aa014470cb776df57bb1c20bd129015d834382679a95bba` | levels read from config/constitution.json; the level comes from the event (R1-R5); no silent fallback; unbacked cue is an error | نعم |
| `bin/constitution_v2.mjs` | 115441 | `07af10480612f9c912d3dee8ec1efcc05b0009122de94fd9aa0bc5c59f809afb` | `f90c06bf9e568a61839fc4e3d30299fc6759b0169ed2bcc11be624ea52fdb1f3` | NOT_APPLICABLE state; the sheet compared by hash; real alignment; then: the button schedule read from bin/subscribe_rule.mjs (10:00 from 600s up, not above 600s); a declared button with no keyed layer is FAIL, not UNVERIFIED; an episode that declares no button is FAIL; check_spec_scope; PINNED_CONSTITUTION → v2.10 | نعم |
| `bin/constitution.mjs` | 110254 | `d6a0ccb7b6e2736c344fca7658b7dd2fd0c74da3dce7654841e567ec11135913` | `غير مسجل` | same edits as constitution_v2.mjs — the file is recorded superseded in VERSIONS.lock but gate_selftest and check_button_only import it, so it carries the same rule | لأ — مش من مدخلات الرندر |
| `bin/subscribe_rule.mjs` | 1844 | `141ea2f5f0556c8fe9d5767308f0d27858c2efdc3db8d9349a0aa597e41a92b5` | `غير مسجل` | new: the button's schedule in one place — 300 every film · 600 from 600s up · below 600 one appearance only | نعم — البوابة بتقراها |
| `bin/subscribe_rule_tests.mjs` | 5445 | `618f26e6e3c549f0633aadb3082a250522c3958393e4d3345e8dd3503bb819c6` | `غير مسجل` | new: 19 schedules × 2 gate modules = 30 cases, including exactly 600s, 599s, and declared-and-not-on-the-film = FAIL | مش من مدخلات البناء |
| `bin/gate_selftest.mjs` | 43546 | `7daba81383253b1bf690515a850f47821512111e624de78030a48d67db8d0cca` | `غير مسجل` | 4 boundary cases for the button (600 exactly · 599 · 240 · declared with no layer = FAIL) and 4 for spec scope · 128/128 | مش من مدخلات البناء |
| `config/constitution.json` | 53453 | `5a9ebbb02dfb83534a731b457e67b6c90b25b01146820b0b08c8dd4d705adac7` | `5a9ebbb02dfb83534a731b457e67b6c90b25b01146820b0b08c8dd4d705adac7` | v2.10: every rule carries scope/approved_at/source · SUBSCRIBE_BUTTON carries the owner's clarification (10:00 from 600s up), the approved asset with its sha256 (0cb9a5ee), and the rule that a declared button missing from the film is FAIL · new mandatory rule SPEC_SCOPE | نعم — البوابة بتقراها |
| `docs/DECISIONS_LOCKED.json` | 11413 | `6f7b9eb83b4e68c308f5e27ee13231c22126181b1f281c46912c3ea6449928a1` | `6aa5a6ba8d8ffb4c689a7c2e5e97f3411f300b06c3c60b6a130c4c8f3b84655c` | D01–D12 carry scope and approved_at · D13_SPEC_SCOPE_GUARD · D14_SUBSCRIBE_BUTTON_RULE with the approved asset and its hash | نعم — البوابة بتقراها |
| `docs/OLD_EPISODE_SPECS.json` | 1809 | `9b47854c56480f0a57033877f8c5bb0f842945dc59c6f5ea94132074c2404c38` | `غير مسجل` | new: the machine list of old-episode specs that must not migrate; the gate reads it | نعم — البوابة بتقراها |
| `docs/OLD_EPISODE_SPECS.md` | 2292 | `3951329aa3a8e8c5c55aa9fb1e3e051e1e4cb4fc456c38c937ea1c33d1e9c209` | `غير مسجل` | new: the same list for a person to read | مش من مدخلات البناء |
| `config/constitution.approvals.json` | 1340 | `d8b65043897167ff396cc1f82abb80aabf323e07270111e26866c13f9eeff8c9` | `غير مسجل` | dated approval records for v2.9 (93e945bd) and v2.10 (5a9ebbb0) | نعم |
| `gov/title_spec-f79bbef7.json` | 1848 | `be8ea56736e1c2c1b11cbaf20b0d82ca5d27ee955fa3b6202b544c684a733192` | `be8ea56736e1c2c1b11cbaf20b0d82ca5d27ee955fa3b6202b544c684a733192` | added to the tree at the path the registry names (gov.title_spec); it was recorded as in custody but was not delivered | نعم |
| `VERSIONS.lock` | 4040 | `072f49fe0d7578979346501002c719a0197fb37f1fab21974585ea3ccef70da3` | `a4b7ce6b81fa92b95edc89d3a57c6274bd2360863be75b7ec3d8395c2e0b6583` | rewritten to list the live build and the first generation as superseded | نعم |
| `bin/title_sync_tests.mjs` | 4171 | `bcd8754bb3677f07f21862ac9d96b37526033cb56a1bfb483eb326ce7be1a32f` | `bcd8754bb3677f07f21862ac9d96b37526033cb56a1bfb483eb326ce7be1a32f` | new: 14 cases, including five false-acceptance guards for the prefix rule | نعم |
| `bin/sfx_level_tests.mjs` | 3293 | `db6a163a3b52ca24809994b47edbb00c1c05153ac797dbf154cd1ea81b8cb235` | `db6a163a3b52ca24809994b47edbb00c1c05153ac797dbf154cd1ea81b8cb235` | new: the event sets the level; an unbacked kind fails | نعم |
| `bin/title_regression.mjs` | 3694 | `325e5e1c275dd6b2901d202bb906a093abf6e557730ce45121c8b060cd1c3d40` | `325e5e1c275dd6b2901d202bb906a093abf6e557730ce45121c8b060cd1c3d40` | new: reads its constants from gov/title_spec-f79bbef7.json, not from block.html | نعم |
| `bin/build_manifest.mjs` | 2913 | `8d7e46151ccf5640f4078f9aeff99856027c5741de6d201e49822955c4ebee41` | `8d7e46151ccf5640f4078f9aeff99856027c5741de6d201e49822955c4ebee41` | new: hashes every input when the build starts and records outputs as they are made | نعم |
| `bin/verify_build_manifest.mjs` | 2469 | `50f06b3c9d0fdc014d4f7bcbaa6e2c4ae9eaf770980b75795505578d0623bc5c` | `50f06b3c9d0fdc014d4f7bcbaa6e2c4ae9eaf770980b75795505578d0623bc5c` | new: re-hashes every entry and reports what changed during the build | مش من مدخلات البناء |
| `docs/MANIFEST_DELIVERY.json` | 17676 | `50e28377fa62477a8b2a11e33a262a1d91391094f6e150ea4ba34bf16e3b7b1f` | `50e28377fa62477a8b2a11e33a262a1d91391094f6e150ea4ba34bf16e3b7b1f` | rebuilt: every file in the delivered tree with its path, size and sha256 | مش من مدخلات البناء |
| `/tmp/roanoke_new/out/episode.mp4` | 435759343 | `30dde0d34438b91d6e9d05d8bb963542d995cfb40a7295f8ed736c8751566440` | `غير مسجل` | الرندر الكامل بعد الميكس (923.818 ث · 27,714 فريم) قبل تطبيق طبقة الزرار | ناتج البناء — مش مدخل |
| `/tmp/roanoke_final/out/episode_subscribe.mp4` | 552259935 | `92068c334776ab3af76113ccf94940b2b71a8ad3fdbc1bc2503b6881ae6ea460` | `30dde0d34438b91d6e9d05d8bb963542d995cfb40a7295f8ed736c8751566440` | الفيلم النهائي: نفس الرندر + طبقة الزرار المفصولة عند 300 و600 ث (71 فريم · 2.958 ث) | ناتج البناء — مش مدخل |
| `/downloads/roanoke_review_720p.mp4` | 35084489 | `d83403fcfab17a3ee1e692ed947b1c14c0f07cc7c5b4abaaeb54b3c6c59d2cf4` | `غير مسجل` | نسخة مراجعة 720p من الفيلم النهائي (923.818 ث · 27,714 فريم · 33.5 ميجا) | مش من مدخلات البناء |

## تعارضات مسجّلة

### C6 · 2026-12-29 · جملة «لايك وسبسكرايب» من حلقة قديمة استُخدمت كشرط لزرار رونوك

- **إيه اللي حصل:** جملة منطوقة من سكريبت حلقة قديمة (حوالي 20 يوم قبل 2026-12-29) اتعاملت كشرط لظهور زرار الاشتراك في رونوك.
- **الحقيقة المقاسة:** الجملة مش في تسجيل رونوك ولا في الـalignment (2,104 كلمة، صفر تطابق). توقيتات الزرار 05:00 و10:00 مصدرها دستور صاحب المشروع (SUBSCRIBE_BUTTON)، مش أي سكريبت.
- **التعارض:** مواصفة حلقة قديمة بلا نطاق مكتوب استُخدمت على حلقة حالية. السبب البنيوي: مفيش حقل نطاق في الشجرة يمنع ده.
- **اللي اتصلح:** `scope`/`approved_at`/`source` على 66 قاعدة و14 قرار و2 مواصفة قديمة · قاعدة `SPEC_SCOPE` إلزامية · `docs/OLD_EPISODE_SPECS.json` + `.md` · 8 حالات اختبار (128/128).
- **اللي ما اتلمسش:** السكريبت · التسجيل · الرندر · الماستر.

## ملفات لم تُلمس

- `engine/block.html.9d0b783d.approved` — مسجل خطأ كمعتمد، محفوظ، مش مرجع.
- `engine/block.html.0256328f.prev` — النسخة الحية السابقة، محفوظة.
- `docs/SFX_CUES_APPROVED_v1.json` — الشيت القديم ce795c9c، محفوظ.
- `bin/constitution.mjs` · `bin/basira.mjs` — الجيل الأول، محفوظ ومُسجل superseded في VERSIONS.lock.
- `out/episode.mp4` (الماستر) — **لم يُلمس**: 3b9789afa75ddda4c8364c97c9704523c7c6090a29cb693bdeeecdf9e6624cdb.

## SFX_CUES_APPROVED — fa2570f5cb29e9c8 (v5, 2026-12-29)

- **القديم:** `26d737aee46f7dc90fac857bdd9e94328b7db0110f5e560ce28ae89384ff629c` (v1/v2 — 31 كيو، صوت الزرار من ملفه عند 300 و600).
- **الجديد:** `fa2570f5cb29e9c857502afca46fbdb62a67ff46a38d6568acadd4db8d60d18d` = `docs/SFX_CUES_APPROVED_v5.json` = ورقة الحلقة `sfx-cues.json` بايت ببايت (32 كيو).
- **اللي اتغير:** كيو واحد اتضاف — **صوت القفلة الأصلية** من `public/basira_h_10_history_ayutthaya_wide-5c5af0e1.mp4` (sha256 c55c8d89…) stream copy بدون gain، عند **920.800 ث**، `level_db: 0`، ملف `assets/sfx/endcard_own_audio.m4a` (sha256 913a659c…، 3.008 ث). مفيش أي كيو تاني اتغير ولا أي مستوى اتحرك.
- **مين أمر:** صاحب المشروع — 2026-12-29 22:19: «صوت القفلة من ملفها عند 920.800 بمستواه الطبيعي، صفر gain، زي الزرار». والزرار نفسه كان أمره 21:06.
- **معنى الاعتماد ده صريح:** الورقة المعتمدة بقت **بتشمل صوت الزرار وصوت القفلة** — يعني الصوتين دول بقوا جزء من الحلقة المعتمدة، مش إضافات.
- **الترخيص:** الملفان دول **أصول مملوكة لصاحب المشروع**، مسجلين في `assets/sfx/manifest.json` بنوع `owner_asset` (sha256 + الأصل المرجعي وبصمته + مرجع موافقة صاحب المشروع + وصف الاستخراج). **مفيش أي صف ترخيص Mixkit اتحول لـverified، ومفيش ترخيص اتخترع.**
