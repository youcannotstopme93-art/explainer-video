# Titles and font — status on HEAD

Repository `youcannotstopme93-art/explainer-video`, branch `roanoke-v6`.
This file is regenerated from the gates and tests at the commit it is committed with; the commit that
carries it is the state it describes. Numbers from an older commit are not evidence of the current one.

## CLOSED

| item | evidence |
|---|---|
| The title face | Noto Kufi Arabic Black, weight 900, one file, one definition. On a real frame: film vs title face IoU 0.9963, film vs control (Cairo) 0.5008. White ink 94 px (window 93–112). `docs/TITLE_FRAME_EVIDENCE.md` |
| The gold rule | On the same frame: 290 px wide, 2.5 px thick, 6 px below the gold ink, centre 1107.5 vs keyword 1108. Single definition in `engine/gold_rule.js` |
| One alignment source | `episode.wordsAlignment` with a SHA-256 check; no pin, wrong pin or missing file → `ALIGNMENT_PIN`. No fallback |
| The gap law | 5 s max, 0 overlap, measured on the clock; `title_gap_rule_tests` 15/15 on the real episode, `TITLE_GAP` 0 |
| Counts derived from tokens | `provenance.counts` and `kinds` generated from the tokens, with a test that refuses a mismatch |
| The build's guard agrees with the law | it stops on the three unmeasured content words, not on 24; `build_guard_tests` 2/2 |

## OPEN

| rule | count | why |
|---|---|---|
| `TITLE_ANCHOR_UNVERIFIED` | 12 | the title's first word is a function word, or is not measured within 1.5 s of the title's start in its own block. b25 is now clean (the owner approved seven titles written from its own words); the twelve left are in b02, b04, b07, b08, b09, b10, b11, b23 (×2), b29, b30 (×2) |
| `TITLE_END_UNMEASURED` | 1 | one title ends on a word with no measurement that cannot be located after its start |
| `DUP_WORD` | 2 | b13 and b27: the duplicate is in the title's gold keyword, and the owner has ruled that the approved text stays as it is. Open by his decision, not by neglect |
| `OFF_WORD` | 28 | all elements: 25 anchors a fraction of a second off the measured boundary, plus b24.mp (enters 7.38 s early) and b27.timeline1 (anchor «1608» absent from the alignment) |
| `NO_VALUE` | 24 | all elements: strings never spoken (map place names, timeline entries, table headers) |

## UNVERIFIED

- **بعدها · يجيلهم · إنجلترا** — no trusted measurement after four sources (whisper small int8 with sentence prompts, ±1.5/±2.5 s windows, hotwords, 0.85× atempo, and a float32 beam-10 pass). The build stops on them. No estimate, no gap split, no lowered limit.
- **b04** — anchors on «إنجلترا», one of those three words; it cannot be closed until that word is measured.
- **b25** — closed by the owner-approved wording; its nine anchor failures are gone.
- **Approved-asset integrity** — not examined yet.

## Tests at this commit

| suite | result | exit |
|---|---|---|
| elements_tests | 91 passed, 0 failed | 0 |
| title_gap_rule_tests | 15/15 | 0 |
| constitution_tests | 11/0 | 0 |
| constitution_integrity_tests | 10/0 | 0 |
| words_alignment_tests | 13/14 | 1 — the 14th is this project's own check, FAIL on the three words |
| title_font_single_source_tests | 18/18 | 0 |
| title_face_ready_tests | 4/4 | 0 |
| gold_rule_render_tests | 8/8 | 0 |
| build_guard_tests | 2/2 | 0 |

Gate: exit 1 — `TITLE_ANCHOR_UNVERIFIED` 23 · `TITLE_END_UNMEASURED` 1 · `DUP_WORD` 2 · `OFF_WORD` 28 · `NO_VALUE` 24; `TITLE_GAP` 0, `TITLE_NOT_IN_SCRIPT` 0, `TITLE_ANCHOR_FUNCTION` 0.

## Text changes and their status

No title wording is changed in the approved path. The six rewrites in 8eb6c7e were restored in 833248f
and stay in the log only. The five gap-filling titles are approved by the owner as written.
