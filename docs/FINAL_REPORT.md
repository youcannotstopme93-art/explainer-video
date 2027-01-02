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
| `NO_VALUE` | 0. Every string an element draws is now accounted for: in its script line, spoken in its block, documented in `projects/roanoke_v6/documented_labels.json`, or linked to named alignment tokens. The nine that were left were decided by the owner on 2 Jan 2027 02:08 and applied in `7c9a78e`, `4895e38`, `9847165`, `dd41cc5` — the table with each decision is in `docs/OFF_WORD_AND_NO_VALUE.md` |
| `SPOKEN_EXTENT` | 0. A label linked to the words it is drawn from cannot stay on screen after the last of those words (new reject, `dd41cc5`; `docs/RULES.md`) |
| `OFF_WORD` | 0. 22 drifts snapped, and the six that were not drifts resolved one by one (`docs/OFF_WORD_AND_NO_VALUE.md`) |
| `TITLE_END_UNMEASURED` | 0. The rule was reading block-relative `out` as absolute (`ef4e148`) |

## OPEN

| rule | count | why |
|---|---|---|
| `TITLE_ANCHOR_UNVERIFIED` | 11 | the title's first word is a function word, or is not measured within 1.5 s of the title's start in its own block: b02, b04, b07, b09, b10, b11, b23 (×2), b29, b30 (×2). b25 is clean (the owner approved seven titles written from its own words). What each one needs is wording, which is the owner's to approve |
| `DUP_WORD` | 2 | b13 and b27: the duplicate is in the title's gold keyword, and the owner has ruled that the approved text stays as it is. Open by his decision, not by neglect |

## UNVERIFIED

- **بعدها · يجيلهم · إنجلترا** — no trusted measurement after four sources (whisper small int8 with sentence prompts, ±1.5/±2.5 s windows, hotwords, 0.85× atempo, and a float32 beam-10 pass). The build stops on them. No estimate, no gap split, no lowered limit.
- **b04** — anchors on «إنجلترا», one of those three words; it cannot be closed until that word is measured.
- **b25** — closed by the owner-approved wording; its nine anchor failures are gone.
- **Approved-asset integrity** — not examined yet.

## Tests at this commit

| suite | result | exit |
|---|---|---|
| elements_tests | 110 passed, 0 failed | 0 |
| title_gap_rule_tests | 15/15 | 0 |
| constitution_tests | 11/0 | 0 |
| constitution_integrity_tests | 10/0 | 0 |
| words_alignment_tests | 13/14 | 1 — the 14th is this project's own check, FAIL on the three words |
| title_font_single_source_tests | 18/18 | 0 |
| title_face_ready_tests | 4/4 | 0 |
| gold_rule_render_tests | 8/8 | 0 |
| gold_rule_single_source_tests | pass (its last line is a source excerpt, the exit code is the result) | 0 |
| build_guard_tests | 2/2 | 0 |
| dup_word_tests | 1 failure | 1 — pre-existing and unchanged: its clean-episode fixture writes no `wordsAlignment` pin, so it now reports `ALIGNMENT_PIN`; the same suite at `34a64f5` fails the same way |

Gate on this tree: exit 1 — `TITLE_ANCHOR_UNVERIFIED` 11 · `DUP_WORD` 2 · `OFF_WORD` 0 · `NO_VALUE` 0 ·
`SPOKEN_EXTENT` 0 · `TITLE_GAP` 0 · `TITLE_END_UNMEASURED` 0; `TITLE_NOT_IN_SCRIPT` 0,
`TITLE_ANCHOR_FUNCTION` 0. 31 blocks, 38 typed elements, 2081 measured tokens, 68 warnings.

## Text changes and their status

No title wording is changed in the approved path. The six rewrites in 8eb6c7e were restored in 833248f
and stay in the log only. The five gap-filling titles are approved by the owner as written.

The owner's four decisions of 2 Jan 2027 02:08 changed element data only: three b04 timeline events
removed, three b28 row labels removed (their cells are empty, no substitute text), the two b28 column
headers documented by name, and b17's label linked to its words with the element's exit moved from
11.29 s to 8.74 s. No approved text was rewritten and no design token was touched.
