> **تاريخي — ليس الحالة الحالية.** الجدول ده بيوصف الشجرة وقت آخر تحديث له. من ساعتها
> `engine/block.html` اتغيّر في `1f66ee0` (قص باند العنوان) و`2eedc2a` (قاعدة إن العنوان يقعد جوه الكادر)،
> فالبصمات اللي تحت مش بصمات `fa5e4c5a00c1a555682eae4ccfc58534f2d65970`.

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
| `bin/build_manifest.mjs` | 2939 | `69da4f49c80152ad1d55abf0b688d3941472c069e994711c18ba3519ab83ec81` | `8d7e46151ccf5640f4078f9aeff99856027c5741de6d201e49822955c4ebee41` | new: hashes every input when the build starts and records outputs as they are made | نعم |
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

## 2026-12-30 · توحيد النظام (دمج، مش إعادة بناء)

كل صف: الملف · البصمة اللي كانت · البصمة اللي بقت · اللي اتغير · مصدره.

| الملف | قبل | بعد | التغيير | المصدر |
|---|---|---|---|---|
| `config/constitution.json` | `5a9ebbb02dfb` | `66a82fc5fca4` | v2.11: قاعدة إلزامية جديدة `AUDIO_BUS_MEASURED`، و`TITLE_SYNC` بقى يحمل توضيح القاعدة المعتمدة 2026-12-29 (كلمات بترتيبها داخل ±3 ث) — مفيش نص قاعدة قديم اتغير | تعليم صاحب القناة 2026-12-30 11:12:47 + اعتماد 2026-12-29 (رسالة 295392717) |
| `config/constitution.approvals.json` | `d8b650438971` | (جديد) | سطر اعتماد مؤرخ لبصمة الدستور الجديدة | نفس المصدر |
| `bin/constitution_v2.mjs` | `dac618103be4` | (جديد) | `check_audio_bus` + تثبيت الدستور على 67 قاعدة؛ حدود العنوان بقت `>=` عند حرف النافذة (أشد، مش أوسع) | البوابة لازم تنفذ اللي الدستور بيقوله |
| `bin/gate_selftest.mjs` | `1339e283fceb` | (جديد) | بقى يستورد البوابة الحية `constitution_v2.mjs` بدل الجيل الأول؛ 3 حالات `TITLE_SYNC` قديمة اتظبطت على القاعدة المعتمدة؛ 3 حالات `AUDIO_BUS_MEASURED` | الاختبار لازم يختبر الكود اللي بيشتغل |
| `bin/check_button_only.mjs` | غير مسجل | (جديد) | بقى يستورد البوابة الحية | نفس السبب |
| `bin/audio_bus.mjs` | — | (جديد) | أداة القياس والضبط: راوي وباص على الفيلم، ضبط تلقائي، إعادة قياس، تقرير قبل/بعد | تعليم 2026-12-30 11:12:47 |
| `bin/audio_bus_tests.mjs` | — | (جديد) | 11 حالة: قياس، ضبط، clipping، stems ناقصة/متغيرة، فيلم مش مجموع الميكس | نفس التعليم |
| `engine/browser.mjs` | غير مسجل | (جديد) | `PLAYWRIGHT_PATH` في البيئة بيغلب `config.json`، فالنظام يشتغل على أي جهاز | الاستقلال عن مسارات الجهاز |
| `docs/RELEASE.json` | `1721 بايت` | (جديد) | أُعيد توليده من ملفات هذا الإصدار؛ النسخة القديمة كانت شايلة بصمات 5 ملفات اتغيرت بعدها | لازم يطابق القرص |
| `VERSIONS.lock` | `4041 بايت` | (جديد) | أُعيد كتابته: الملفات الحية + الجيل الأول superseded + الملفات الجديدة | نفس السبب |
| `README.md` | `2945 بايت` | (جديد) | `config/title_spec.json` (مش موجود) اتصحح لـ`gov/title_spec-f79bbef7.json`، وأداة الصوت اتضافت للجدول | توثيق مطابق للقرص |

**ما لم يُلمس:** `bin/constitution.mjs` و`bin/basira.mjs` (الجيل الأول، محفوظين)، `engine/block.html` ونسخه، `registry/`، `assets/`، `docs/SFX_CUES_APPROVED*`، وكل ملف في شجرة إنتاج رونوك ومسار `/workspace/roanoke_delivery`.

## 2026-12-30 (الجولة الثانية) · قرارات صاحب القناة

| الملف | التغيير | المصدر |
|---|---|---|
| `config/constitution.json` | v2.12: قاعدة إلزامية `NO_EPISODE_ABSOLUTE_PATHS` (68 قاعدة، 43 إلزامية) + اعتماد مؤرخ | قرار 11:19:52 |
| `bin/constitution_v2.mjs` | `check_assets_sha` بقى يقرأ قفل المدخلات من مجلد الحلقة نفسه (`assets/reference/LOCK_INPUTS.json` أو `lock_inputs.json`)، ويفشل برسالة واضحة إن الحلقة ناقصة قفل؛ + `check_no_episode_paths` | نفس القرار |
| `assets/reference/LOCK_INPUTS.json` | اتنقل لـ`docs/history/LOCK_INPUTS_roanoke_2026-12-27.json` كسجل تاريخي، ومش بيتقرأ من البوابة | نفس القرار |
| `bin/settings_v2.mjs` | `GATE_CODE_FILES` بقى بيشير للبوابة الحية (constitution_v2 · settings_v2 · report · basira_v2) بدل الجيل الأول — **بصمة كود البوابة في `build_settings.json` هتتغير لأي مبنى جديد**؛ مبنى قديم مسجّل بالبصمة القديمة هيفشل في `BUILD_GATE_SETTINGS_MATCH` لو اتفحص من غير إعادة بناء | قرار 11:19:52 (البند 4) |
| `bin/audio_bus.mjs` | ممنوع يكتب على الفيلم أو على الـstems المعتمدة: بيتحقق الأول إن إعادة تجميع الـstems تطابق مجموع الميكس (≤0.1 LU و≤0.5 dB لكل نافذة)؛ لو مطابق بيكتب ميكس جديد `out/audio/mix_busfix.wav`، ولو مش مطابق بيقيس ويوصي بس | قرار 11:19:52 (البندين 3 و5) |
| `bin/basira_v2.mjs` | الـrunner بيشغّل أداة الصوت تلقائيًا قبل البوابة على كل ميكس (`--no-audio-bus` لإيقافها)، وبيسجل النتيجة في تقرير التشغيل | قرار 11:19:52 (البند 3) |
| `bin/render_supervisor.sh` | مسار المجلد والـlog بقوا نسبيين بدل مسارات جهاز رونوك | قاعدة ممنوع المسار المطلق |
| `bin/gate_selftest.mjs` | +4 حالات: `AUDIO_BUS_MEASURED` (3) و`NO_EPISODE_ABSOLUTE_PATHS` (2) — الإجمالي 134 | تغطية القواعد الجديدة |

## 2026-12-30 (الجولة الثالثة) · فصل المسؤولية والنطاق

| الملف | التغيير | المصدر |
|---|---|---|
| `config/constitution.json` | `AUDIO_BUS_MEASURED` بقى فيه `separation` (البوابة تقيس وترفض بس، والضبط أداة منفصلة، ونسب الكيوهات المعتمدة ما تتغيرش) و`max_iterations: 3` | قرار 11:25:36 |
| `bin/constitution_v2.mjs` | قياس البوابة بقى `write:false` — مش بيكتب أي حاجة في مخرجات الحلقة | نفس القرار |
| `bin/audio_bus.mjs` | قياس للقراءة فقط، سقف 3 محاولات، والميكس المصحح بيتطلب من `bin/mix.mjs` نفسه (`busGainDb`) بدل ما الأداة تجمّعه | نفس القرار |
| `bin/mix.mjs` | خيار `busGainDb` (افتراضي 0 — صفر تغيير لما ما يُطلبش) بياخد الباص كله بقيمة واحدة والباقي نفس السلسلة | نفس القرار |
| `bin/audio_bus_tests.mjs` | 19 حالة، منها: القياس ما بيكتبش، السقف 3، وفصل القياس عن الضبط | نفس القرار |
| `bin/quality_rules_tests.mjs` | جديد: 36 حالة تغطي 16 قاعدة جودة كانت من غير اختبار باسمها | قرار 11:23:34 (البند 4) |
| `bin/make_episode.mjs` + `bin/make_episode_tests.mjs` | قيم الحلقة بقت من `episode_settings.json` جوه الحلقة؛ غياب الملف أو نقص مفتاح = رفض بالاسم، ومفيش قيم رونوك | قرار 11:23:34 (البند 7) |
| `real_test.sh` | 9 خطوات: زادت أداة الصوت وقواعد الجودة والمحوّل | نفس القرار |

## 2026-12-30 (جولة الدمج) · دمج شجرة الباني

| الملف | من | التغيير | القرار |
|---|---|---|---|
| `config/constitution.json` | الباني | 68 قاعدة عندهم (زادوا `DUPLICATE_MATERIAL` و`MIX_GATE`) · `TITLE_SYNC.threshold` = 3 | اتدموا الاتنين فوق نسختي (70 قاعدة). `TITLE_SYNC`: خدت threshold بتاعهم 3 وorigin بتاعهم، وسيبت window_s والتوضيح بتاعي — نفس القاعدة ±3 ث، ومفيش تغيير في اللي البوابة بتقراه |
| `bin/constitution_v2.mjs` | الباني | `check_duplicate_material` + تعليق مصدر الاعتماد | اتدمجوا فوق نسختي (اللي فيها `check_audio_bus` و`check_no_episode_paths` و`check_assets_sha` الجديد)؛ + `check_mix_gate` جديد بيشغّل أداة الباني |
| `bin/basira_v2.mjs` | الباني | `MASTER` env + `threads=2` للإنكودر | اتدمجوا فوق نسختي؛ توصيل أداة الصوت في الـrunner فضل زي ما هو |
| `bin/titlecheck.mjs` | الباني | قياس العنوان على البكسلات المطلقة (مش الفرق من فريم فاضي) + تغطية الأعمدة | **نسختهم** — أنا ما لمستوش، وهم أحدث |
| `bin/title_sync_tests.mjs` | الباني | threshold 0.25 → 3 | **نسختهم** — أنا ما لمستوش |
| `bin/mix_gate.mjs` | الباني | أداة قياس الميكس (32 كيو + 10:00) | **نسختهم** زي ما هي + إصلاح واحد: كانت بتقع على فيلم أقصر من 10:00 (`es[bestK]` مش موجود)؛ بقى بيسجل `present:false` بدل ما يقع |
| `bin/mix_gate_tests.mjs` | الباني | اختبارات الأداة | نسختهم |
| `bin/dupscan.mjs` | الباني | فحص التكرار (dHash + PSNR) | نسختهم |
| `bin/dup_selftest.mjs` | الباني | الاختبار السلبي | نسختهم + إصلاح: كان بيفترض `/tmp/roanoke_new`؛ بقى يبني بلَيتاته بنفسه لو مفيش مجلد حلقة، والفريمات المتحركة بدل الثابتة (الثابتة كانت بتطلع false positive) |
| `VERSIONS.lock` | — | أُعيد توليده من الشجرة المدموجة (36 ملف) | سجل الباني محفوظ كتاريخ |

## 2026-12-30 (v2.14) · تأكيد الاعتمادين من قناة صاحب القناة

`DUPLICATE_MATERIAL` و`MIX_GATE` كانوا مسجلين في v2.13 كـ«claimed, not verified» لأن الاعتماد كان جوّه ملفات الباني. اتأكدوا من قناة صاحب القناة عبر main (11:37:35):

- **MIX_GATE**: أمره 11:12:47 «الأداة تحلل الصوت، وتحدد الفرق بين الراوي والمؤثرات، وتضبط الباص تلقائيًا… والبوابة تشغّل القياس والتحسين والتحقق تلقائيًا على كل ميكس، وترفض النتيجة لو خرجت عن الحدود»؛ قرار المستوى 11:06:42 («اعتمدوا على 10»)؛ فصل المسؤولية 11:25:36.
- **DUPLICATE_MATERIAL**: طلب إثبات وجود قاعدة منع التكرار ومصدر اعتمادها وتاريخها 2026-12-30 03:33، في أمره 07:39:55.

`approval_provenance` بقى `confirmed from owner channel`. نص القاعدة والحدود والفحوصات ما اتغيروش — الحقل الوحيد اللي اتغير هو مصدر الاعتماد. سطر اعتماد جديد في `config/constitution.approvals.json` بالبصمة `31c5e5ca…`.
| `config/constitution.json` | 68874 | `5e3ec3b0c8544d7f879b737e728957b4e99b5f54d34cf7ecc8ab77c404154a40` | `31c5e5ca2dabae2f40129432e5ccfe868ac1eff58326a07fff9fe5549b008c17` | v2.15: seven new mandatory rules from the owner's 2026-12-30 decision (TITLE_NOT_IN_SCRIPT, SAFE_AREA_10, MAP_FULL_BLEED, ZOOM_TILE_CEILING, TITLE_ELEMENT_NO_OVERLAP, NO_LINE_CROSSES_SPEECH, ELEMENT_VISIBLE_IN_PIXELS) + RULE_PARITY; 70 → 78 rules, 45 → 53 mandatory | نعم — البوابة بتقراها |
| `config/constitution.approvals.json` | 4860 | `21361554db53e9e0ded48c5ba3032e8d8b78a58bf96656665d62c68e441c87c6` | `da5eee31188c2c13e1682951a9c3399ca787689c69ad56c2b0201876c7f30f01` | dated approval record for v2.15 (5e3ec3b0) naming the owner's 20:40:29 decision and what it added | نعم |
| `config/map_zoom.json` | 564 | `7f061ec8673b6d8488ab05cec130b38a1955e877dfc3e5802326aa239b56b3d6` | `غير مسجل` | new: the tile resolution the zoom ceiling is derived from — 256px tile, zoom 6, at most 2 upscales → 4× — so the ceiling is not a number in the code | نعم — البوابة بتقراها |
| `bin/constitution_v2.mjs` | 144701 | `7961c622dd3fded1ef216c6afa68f1dd2ba391b9a948ba41e02e82d6c9529743` | `ff30a75d73f5984a60c485e4ca56d7a75e9de8a3106265790471b568bc96065f` | eight new checks (four judging, four returning UNVERIFIED with the exact missing field); three dead checks removed (check_black_frames, check_mix_is_new_file, check_music_minus_19db); PINNED_CONSTITUTION and PINNED_TYPES carry v2.15 | نعم |
| `bin/constitution.mjs` | 113394 | `580262712c32b601e2258d4e67cd11b88ac6a8f892fb0af072666f8936008076` | `d15ff9fdbe42f86a0767afdde2e8302e2a70c13b5edbe5d7bfb5c6907d418911` | the same three dead checks removed — it is superseded but gate_selftest and check_button_only still import it | لأ — مش من مدخلات الرندر |
| `bin/rule_parity.mjs` | 2821 | `b8a8bc4d61eb7a6f7b26ff0217720998efa1abeaff7d262931c8ba4492b766d3` | `غير مسجل` | new: reports and (with --strict) fails on a rule with no implementation and a check with no rule | مش من مدخلات البناء |
| `engine/map.js` | 10975 | `ddeb69306ac35970089a539f10c738cbc5b5a9d73384b12e3fa161bf657e9a00` | `079b1bed5eb8765e1d776b780aa6949a4f8e91387946608dab6734b493cde256` | the zoom clamp reads MAP_ZOOM.max_scale_ratio (4×, from config/map_zoom.json) instead of the literal from.scale * 40 | نعم |
| `config/constitution.json` | 70287 | `268fa503237dfefa0a0cbbcbc17d7cb4d545a5562fbeb4d2579fdfaa6414c936` | `5e3ec3b0c8544d7f879b737e728957b4e99b5f54d34cf7ecc8ab77c404154a40` | v2.16: new mandatory rule PROFESSIONAL_REFERENCE_MAX (owner message 314694734) — 'professional' = the highest reference seen, not a working version; 78 → 79 rules, 53 → 54 mandatory | نعم — البوابة بتقراها |
| `config/constitution.approvals.json` | 5673 | `90f4ceec1f0f2442c3678bea78a4b0a65a54792c5bf470222f2770ca42b73a73` | `21361554db53e9e0ded48c5ba3032e8d8b78a58bf96656665d62c68e441c87c6` | dated approval record for v2.16 (268fa503) naming owner message 314694734 | نعم |
| `gov/reference_standards.json` | 1925 | `ce8968d2eee8c0e600dba8ac8bc22fb166d0029399a9f5f16d64daeaa89e0488` | `غير مسجل` | new: the named reference per element type (maps, tables, timelines, counters, callouts, diagrams, shots). Seeded unset — the owner names them; a type drawn in an episode with no named reference is UNVERIFIED, and a 'working' one is FAIL | نعم — البوابة بتقراها |
| `bin/constitution_v2.mjs` | 147410 | `3c8efe0956222dc87007b927ca534a15ab465b55a2575ae4bf28e685a2d82b60` | `7961c622dd3fded1ef216c6afa68f1dd2ba391b9a948ba41e02e82d6c9529743` | check_professional_reference_max: reads gov/reference_standards.json, fails a 'working' version for a type the episode draws, returns UNVERIFIED when the type is drawn and no reference is named; PINNED_CONSTITUTION carries v2.16 (79 rules) | نعم |
| `gov/reference_standards.json` | 4206 | `6c8ef8fed782d3dd5f8dcb8d1e68e37176d0fd4deb38c2e8de9534258e03c641` | `ce8968d2eee8c0e600dba8ac8bc22fb166d0029399a9f5f16d64daeaa89e0488` | the three references the owner named: maps (messages 314686267 + 314684382, the four images and the Motion Cartography definition), tables/timelines/counters/callouts/diagrams (the old Basira production, the castle episode — 34 text elements and 2 maps — as a floor, 'or higher'), shots (the big-channel approach adopted 18 Dec, /memory/knowledge/decisions/adopt-big-channel-style.md) | نعم — البوابة بتقراها |
| `bin/verify_versions.mjs` | 5409 | `eaad385cd68b013c9a8520b784ad50710e5e5f68508935492183425b41ff8f69` | `e90a1d9a7481586dc3286b38f225da5e567788d183e70c533064d4386b8e74d5` | the lock list carries the three new inputs: config/map_zoom.json, gov/reference_standards.json, bin/rule_parity.mjs | نعم — أول خطوة في real_test |
| `VERSIONS.lock` | 6178 | `bb9b98a6c834000d96d3172af65a78cad2a2b0c597e1547ac98c2412f03f2faf` | `4731a2dbfe1beadeba94be73da7f2677c941b067810a487c6cfd9094ef338f79` | rewritten with 39 entries after the constitution reached 2.16; verify_versions accepts all 39 | نعم |
