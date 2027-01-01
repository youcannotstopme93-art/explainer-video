# حصر ادعاءات «قرار صاحب القناة»
2027-01-01 · كل سطر فى الشجرة فيه ادعاء قرار، وتصنيفه من السطر نفسه.

| التصنيف | العدد | الحكم |
|---|---|---|
| فيه رقم رسالة | 18 | يحتاج تأكيد إن الرسالة فعلاً بتقول الحاجة دى |
| تاريخ بدون رقم | 29 | **UNVERIFIED — agent judgement** لحد مطابقة السجل |
| مفيش مصدر خالص | 35 | **UNVERIFIED — agent judgement** |

baseline: 64

## السطور

| # | التصنيف | الملف:السطر والنص |
|---|---|---|
| 1 | date-only | `bin/basira_v2.mjs:903:  /* Owner decision 2026-12-31: an auditable record of which gate let what through.` |
| 2 | no-source | `bin/constitution.mjs:1421:        return { result: "UNVERIFIED", detail: `the film is ${Number(ctx.duration).toFixed(1)}s, shorter than 05:00 — the ap` |
| 3 | no-source | `bin/constitution.mjs:1708:      items.push({ id: rule.id, type: rule.type, result: "PENDING_REVIEW", detail: "قرار صاحب القناة" });` |
| 4 | message-id | `bin/constitution_integrity_tests.mjs:45:try { loadConstitution(write((c) => { c.rules[0].source = "قرار صاحب القناة (رسالة 123456789)"; })); } catch (` |
| 5 | message-id | `bin/constitution_v2.mjs:31:/* The pin records the approved state. Owner decision 320654791 moved VISUAL_RHYTHM` |
| 6 | date-only | `bin/constitution_v2.mjs:731:    /* SCOPE (owner decision 2026-12-31): SHOT_LIST_APPROVED is a PRODUCTION rule.` |
| 7 | no-source | `bin/constitution_v2.mjs:1075:  // A recorded owner decision can mark a rule NOT_APPLICABLE for one episode.` |
| 8 | no-source | `bin/constitution_v2.mjs:1101:      // no separate music stem: only an owner decision naming this exact` |
| 9 | date-only | `bin/constitution_v2.mjs:1267:  /* Owner decision 2026-12-31: a generated clip is registered when it arrives, and` |
| 10 | date-only | `bin/constitution_v2.mjs:1301:  /* Owner decision 2026-12-31: generated native audio is inspected, recorded with its` |
| 11 | date-only | `bin/constitution_v2.mjs:1324:  /* Owner decision 2026-12-31: what is delivered is the exact bytes that passed. */` |
| 12 | date-only | `bin/constitution_v2.mjs:1335:  /* Owner decision 2026-12-31: an auditable record of which gate let what through. */` |
| 13 | date-only | `bin/constitution_v2.mjs:1351:  /* Owner decision 2026-12-31: rhythm is part of acceptance, not a later improvement. */` |
| 14 | message-id | `bin/constitution_v2.mjs:1352:  /* Owner decision 2026-12-31 (320654791): the pace is a recorded measurement and` |
| 15 | date-only | `bin/constitution_v2.mjs:1392:  /* Owner decision 2026-12-31: the negative-space question, block by block, as a` |
| 16 | date-only | `bin/constitution_v2.mjs:1419:  /* Owner decision 2026-12-31: no shot without a known asset, bound at the shot. */` |
| 17 | date-only | `bin/constitution_v2.mjs:1438:  /* Owner decision 2026-12-31: the system's materials manifest covers every asset,` |
| 18 | date-only | `bin/constitution_v2.mjs:1724:    /* Owner decision 1 Jan 2027 03:32: the level is measured in each cue's own` |
| 19 | no-source | `bin/constitution_v2.mjs:2119:        return { result: "UNVERIFIED", detail: `the film is ${Number(ctx.duration).toFixed(1)}s, shorter than 05:00 — the` |
| 20 | date-only | `bin/constitution_v2.mjs:2461:    /* Owner decision 2026-12-31: a map is drawn over the running shot, transparent,` |
| 21 | date-only | `bin/constitution_v2.mjs:2536:      // Owner decision 2026-12-31: a declared background layer is the picture, not` |
| 22 | no-source | `bin/constitution_v2.mjs:2692:  // NOT_APPLICABLE is a recorded owner decision for one episode, never a pass:` |
| 23 | no-source | `bin/constitution_v2.mjs:2725:      const it = { id: rule.id, type: rule.type, result: "PENDING_REVIEW", detail: "قرار صاحب القناة" };` |
| 24 | date-only | `bin/creative_rules_tests.mjs:5: * Owner decision 2026-12-31: a technically clean but visually thin film is rejected.` |
| 25 | date-only | `bin/delivery_lock_tests.mjs:6: * Owner decision 2026-12-31: one byte changed after a check means the file is` |
| 26 | message-id | `bin/element_dwell_tests.mjs:41:/* Owner decision 2026-12-31 (320654791): no fixed minimum and no fixed maximum.` |
| 27 | date-only | `bin/elements_gate.mjs:160:      /* Owner decision 2026-12-31: an unverified token is not evidence of absence.` |
| 28 | date-only | `bin/elements_gate.mjs:164:      /* Owner decision 2026-12-31: the block's own script line is the second` |
| 29 | date-only | `bin/elements_tests.mjs:166: * Owner decision 2026-12-31: a title whose words are in the block's script but` |
| 30 | date-only | `bin/elements_tests.mjs:186: * Owner decision 2026-12-31: every element has a recorded origin, archive or` |
| 31 | date-only | `bin/generated_audio_probe.mjs:3:// Owner decision 2026-12-31: a generated clip's own sound is inspected, recorded with` |
| 32 | date-only | `bin/mix.mjs:514:    /* Owner decision 31 Dec 23:10: a cue is set by the loudness it is heard at,` |
| 33 | date-only | `bin/overlap_rules_tests.mjs:5: * Owner decision 2026-12-31: a declared background layer (a full-bleed map) is` |
| 34 | date-only | `bin/shot_binding_tests.mjs:5: * Owner decision 2026-12-31: every shot carries the sha256 of the asset it came from,` |
| 35 | message-id | `engine/dwell_rule.js:21:/* Owner decision 2026-12-31 (320654791): no fixed minimum or maximum for any` |
| 36 | date-only | `engine/encode_audio.mjs:24: * The mix is 96 kHz; the film is 48 kHz (owner decision 31 Dec 19:52). The first` |
| 37 | date-only | `engine/gate_audit.mjs:3: * Owner decision 2026-12-31: every verdict leaves one line naming the film, its` |
| 38 | no-source | `config/constitution.approvals.json:7:   "reason": "added four rules the owner's file requires and the constitution lacked: SHOT_LIST_APPROVED, NO_GENE` |
| 39 | no-source | `config/constitution.approvals.json:126:   "reason": "TWO RULE CHANGES BY OWNER DECISION: VISUAL_RHYTHM is a quality rule now — the pace is a recorded ` |
| 40 | date-only | `config/constitution.json:302:   "origin_reason": "قرار صاحب القناة: كل كلمة في العنوان لازم تكون منطوقة، بالترتيب، جوه ±3 ثواني من لحظة ظهور العنوان؛ ` |
| 41 | no-source | `config/constitution.json:650:   "source": "إضافة نظام — مش قرار صاحب القناة، والموافقة مطلوبة",` |
| 42 | no-source | `config/constitution.json:667:   "source": "إضافة نظام — مش قرار صاحب القناة، والموافقة مطلوبة",` |
| 43 | no-source | `config/constitution.json:684:   "source": "إضافة نظام — مش قرار صاحب القناة، والموافقة مطلوبة",` |
| 44 | no-source | `config/constitution.json:701:   "source": "إضافة نظام — مش قرار صاحب القناة، والموافقة مطلوبة",` |
| 45 | no-source | `config/constitution.json:984:   "section": "المواد — قرار صاحب القناة ٢٨ ديسمبر ٢٠٢٦",` |
| 46 | no-source | `config/constitution.json:1001:   "section": "المؤثرات — قرار صاحب القناة ٢٨ ديسمبر ٢٠٢٦",` |
| 47 | no-source | `config/constitution.json:1109:   "section": "تطابق إعدادات البناء والفحص — قرار صاحب القناة ٢٨ ديسمبر ٢٠٢٦",` |
| 48 | date-only | `config/constitution.json:1304:   "origin_reason": "قرار صاحب القناة عبر main 2026-12-30: القفل للحلقة مش للنظام، والنظام لازم يشتغل على جهاز نضيف بحلق` |
| 49 | no-source | `config/constitution.json:1422:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (منقول عبر المساعد)",` |
| 50 | no-source | `config/constitution.json:1553:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — الصوت",` |
| 51 | no-source | `config/constitution.json:1557:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (منقول عبر المساعد)",` |
| 52 | message-id | `config/constitution.json:1569:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (منقول عبر المساعد؛ رسالة 318915590 (منقولة عبر المساعد))",` |
| 53 | no-source | `config/constitution.json:1577:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — التوقيت",` |
| 54 | message-id | `config/constitution.json:1581:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (منقول عبر المساعد؛ رسالة 318939650 (منقولة عبر المساعد))",` |
| 55 | no-source | `config/constitution.json:1589:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — زرار الاشتراك",` |
| 56 | message-id | `config/constitution.json:1593:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (منقول عبر المساعد؛ رسالة 318939650 (منقولة عبر المساعد))",` |
| 57 | no-source | `config/constitution.json:1601:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — الفيديوهات المولّدة",` |
| 58 | message-id | `config/constitution.json:1605:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (منقول عبر المساعد؛ رسالة 318915590 (منقولة عبر المساعد))",` |
| 59 | no-source | `config/constitution.json:1613:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — دخول Flow",` |
| 60 | message-id | `config/constitution.json:1620:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (رسالة 318930485، منقولة عبر المساعد)"` |
| 61 | no-source | `config/constitution.json:1625:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — صوت الفيديو المولّد",` |
| 62 | message-id | `config/constitution.json:1632:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (رسالة 318930485، منقولة عبر المساعد)"` |
| 63 | no-source | `config/constitution.json:1637:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — قفل البصمة عند التسليم",` |
| 64 | message-id | `config/constitution.json:1644:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (رسالة 319275433، منقولة عبر المساعد)"` |
| 65 | no-source | `config/constitution.json:1649:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — سجل تدقيق البوابات",` |
| 66 | message-id | `config/constitution.json:1656:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (رسالة 319275433، منقولة عبر المساعد)"` |
| 67 | no-source | `config/constitution.json:1661:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — معيار القبول الإبداعى",` |
| 68 | message-id | `config/constitution.json:1668:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (رسالة 319286276، منقولة عبر المساعد)"` |
| 69 | no-source | `config/constitution.json:1673:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — فحص الفراغ",` |
| 70 | message-id | `config/constitution.json:1680:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (رسالة 319286276، منقولة عبر المساعد)"` |
| 71 | no-source | `config/constitution.json:1685:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — المراجعة التالتة",` |
| 72 | message-id | `config/constitution.json:1692:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (رسالة 319286276، منقولة عبر المساعد)"` |
| 73 | no-source | `config/constitution.json:1697:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — ربط كل لقطة بأصلها",` |
| 74 | message-id | `config/constitution.json:1704:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (رسائل 319275433 و319286276، منقولة عبر المساعد)"` |
| 75 | no-source | `config/constitution.json:1709:   "section": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ — سجل المواد على مستوى النظام",` |
| 76 | message-id | `config/constitution.json:1716:   "source": "قرار صاحب القناة ٢٠٢٦-١٢-٣١ (رسالة 319275433، منقولة عبر المساعد؛ رسالة 318915590 (منقولة عبر المساعد))"` |
| 77 | no-source | `config/constitution.json:1727:   "origin_reason": "قرار صاحب القناة: «خطوة فى إصلاح نظام حفظ الأصول، مقبولة ١ يناير ٢٠٢٧ — مش إغلاق للمشروع». البند بي` |
| 78 | date-only | `config/constitution.json:1732:   "source": "owner decision relayed by main, 1 Jan 2027 — a step in the asset-custody fix, not project closure",` |
| 79 | no-source | `config/constitution.json:1743:      "origin_reason": "قرار صاحب القناة: «خطوة فى إصلاح نظام حفظ الأصول، مقبولة ١ يناير ٢٠٢٧ — مش إغلاق للمشروع». البند` |
| 80 | date-only | `config/constitution.json:1744:      "source": "owner decision relayed by main, 1 Jan 2027 — a step in the asset-custody fix, not project closure"` |
| 81 | no-source | `docs/PLATE_FREEZE_FINAL.md:67:**بلوكين تصنيفهم على الناحية التانية من الحد، مكتوب صريح:** b02 (٤.٦٧، أقل من ٥.٠) متصنّف إبطاء، وb27 (٢٣.٩٦، أعلى من ١٥` |
| 82 | no-source | `docs/TITLE_REFERENCE_CHANGELOG.md:14:**لتفعيل v2 لازم قرار صاحب القناة.** لحد ساعتها المعيار السارى هو v1، وأى حكم على عنواننا بيتحسب عليه.` |

## ادعاءات فى وصف كوميت 171903a بلا اختبار (UNVERIFIED)

- limiter بعد الـresample — الأرقام فى وصف الكوميت، مفيش اختبار بيفشل قبله ويعدى بعده.
- القياس لكل كيو (`AUDIO_BUS_MEASURED`) — النص اتغيّر بلا مصدر، واترجّع 2027-01-01.
- `cue_spread_cap_lu = 13` — قيمة افتراضية اتشالت 2027-01-01 (مفيش مصدر).
- التحقق المسبق للتايتلات فى `bin/basira_v2.mjs` — الكود موجود، مفيش اختبار.

## سجل التغيير 2027-01-01

- `bin/mix.mjs`: اتشال رفع المؤثرات (`cue_spread_cap_lu`)، واتضاف `REVERSE_IMPACT_EXTRA_DB = -6` مع `levelFor('reverse_impact') = -16`.
- `config/constitution.json`: نص `AUDIO_BUS_MEASURED` رجع لنسخة ما قبل 171903a (أسوأ نافذة كلام + هامش SFX_BALANCE).
- `episode.json`: التلاتة المستلمة اتسجلوا فى `materials` واتربطوا بـb08/b15/b20، وسجلاتهم القديمة `superseded` مش محذوفة.
