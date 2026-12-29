# سجل الإصدارات

كل سطر: الملف · الحجم · بصمته الحالية · بصمة النسخة السابقة · اللي اتغير · هل دخل بناء الحلقة.

| الملف | الحجم | SHA-256 | النسخة السابقة | التغيير | دخل البناء |
|---|---|---|---|---|---|
| `engine/block.html` | 10709 | `3af187d10c64c72ccfb11267faf5a3f5969e1b0959e935af0d0ef5ffb459e1e4` | `0256328f1164ecd045ddd38c966f2727a9158ea790b03e40b36d5e49565656f1` | the fade to black at the end of every block was removed; the title CSS is untouched | نعم |
| `bin/mix.mjs` | 38403 | `2a5dde35b6625c832aa014470cb776df57bb1c20bd129015d834382679a95bba` | `9c84df9a1eea44e2` | levels read from config/constitution.json; the level comes from the event (R1-R5); no silent fallback; unbacked cue is an error | نعم |
| `bin/constitution_v2.mjs` | 110174 | `f90c06bf9e568a61839fc4e3d30299fc6759b0169ed2bcc11be624ea52fdb1f3` | `627d25db42e2cd8e` | NOT_APPLICABLE state with a recorded owner decision; the dead duplicate music check removed; the sheet is compared by hash; title sync reads the real alignment and allows one attached prefix | نعم |
| `bin/basira_v2.mjs` | 52285 | `dc1c4ec4df4d7297c1e7bcdf739bdfe7a04f8eb4964349e0f623ee36d17e96dc` | `7a2f3756a101a5f8` | the gate journal is keyed by the film; the real alignment is preferred; chunks are length-checked; blocks_done.json and the build manifest | نعم |
| `docs/DECISIONS_LOCKED.json` | 8069 | `6aa5a6ba8d8ffb4c689a7c2e5e97f3411f300b06c3c60b6a130c4c8f3b84655c` | `3127772bd7a61251` | D01/D02/D11 point at the live files; D12 records the approved sheet; the superseded sheet entry restored | نعم |
| `docs/SFX_CUES_APPROVED.json` | 15899 | `26d737aee46f7dc90fac857bdd9e94328b7db0110f5e560ce28ae89384ff629c` | `ce795c9c845c9e13` | v2: 16 cues whose event is opening_hit moved from -22 to the approved -14; v1 kept as docs/SFX_CUES_APPROVED_v1.json | نعم |
| `gov/title_spec-f79bbef7.json` | 1848 | `be8ea56736e1c2c1b11cbaf20b0d82ca5d27ee955fa3b6202b544c684a733192` | `غير مسجل` | added to the tree at the path the registry names (gov.title_spec); it was recorded as in custody but was not delivered | نعم |
| `VERSIONS.lock` | 3300 | `a4b7ce6b81fa92b95edc89d3a57c6274bd2360863be75b7ec3d8395c2e0b6583` | `غير مسجل` | rewritten to list the live build (17 files) and the first generation as superseded | نعم |
| `bin/title_sync_tests.mjs` | 4171 | `bcd8754bb3677f07f21862ac9d96b37526033cb56a1bfb483eb326ce7be1a32f` | `غير مسجل` | new: 14 cases, including five false-acceptance guards for the prefix rule | نعم |
| `bin/sfx_level_tests.mjs` | 3293 | `db6a163a3b52ca24809994b47edbb00c1c05153ac797dbf154cd1ea81b8cb235` | `غير مسجل` | new: the event sets the level; an unbacked kind fails | نعم |
| `bin/title_regression.mjs` | 3694 | `325e5e1c275dd6b2901d202bb906a093abf6e557730ce45121c8b060cd1c3d40` | `غير مسجل` | new: reads its constants from gov/title_spec-f79bbef7.json, not from block.html | نعم |
| `bin/build_manifest.mjs` | 2913 | `8d7e46151ccf5640f4078f9aeff99856027c5741de6d201e49822955c4ebee41` | `غير مسجل` | new: hashes every input when the build starts and records outputs as they are made | نعم |
| `bin/verify_build_manifest.mjs` | 2469 | `50f06b3c9d0fdc014d4f7bcbaa6e2c4ae9eaf770980b75795505578d0623bc5c` | `غير مسجل` | new: re-hashes every entry and reports what changed during the build | مش من مدخلات البناء |
| `docs/MANIFEST_DELIVERY.json` | 17676 | `50e28377fa62477a8b2a11e33a262a1d91391094f6e150ea4ba34bf16e3b7b1f` | `غير مسجل` | rebuilt: every file in the delivered tree with its path, size and sha256 | مش من مدخلات البناء |

## ملفات لم تُلمس

- `engine/block.html.9d0b783d.approved` — مسجل خطأ كمعتمد، محفوظ، مش مرجع.
- `engine/block.html.0256328f.prev` — النسخة الحية السابقة، محفوظة.
- `docs/SFX_CUES_APPROVED_v1.json` — الشيت القديم ce795c9c، محفوظ.
- `bin/constitution.mjs` · `bin/basira.mjs` — الجيل الأول، محفوظ ومُسجل superseded في VERSIONS.lock.
- `out/episode.mp4` (الماستر) — **لم يُلمس**: 3b9789afa75ddda4c8364c97c9704523c7c6090a29cb693bdeeecdf9e6624cdb.
