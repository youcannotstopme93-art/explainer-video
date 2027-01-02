# Titles and font — status on HEAD

Repository `youcannotstopme93-art/explainer-video`, branch `roanoke-v6`.
This file is regenerated from the gates and tests at the commit it is committed with; the commit that
carries it is the state it describes. Numbers from an older commit are not evidence of the current one.

The owner asked for two tracks to be kept apart (2 Jan 2027 02:34), so this report has two: **A** is
closing technical gaps in titles, elements and gates, with evidence and tests. **B** is producing the
episode's graphics — the drawing, the maps, the tables, the timeline, the composition, the sync with the
narration. A green gate in A says nothing about B, and a frame that looks right in B is not a closed
gap in A.

## A · Technical gaps

### CLOSED

| item | evidence |
|---|---|
| The title face | Noto Kufi Arabic Black, weight 900, one file, one definition. On a real frame: film vs title face IoU 0.9963, film vs control (Cairo) 0.5008. White ink 94 px (window 93–112). `docs/TITLE_FRAME_EVIDENCE.md` |
| The gold rule | On the same frame: 290 px wide, 2.5 px thick, 6 px below the gold ink, centre 1107.5 vs keyword 1108. Single definition in `engine/gold_rule.js` |
| One alignment source | `episode.wordsAlignment` with a SHA-256 check; no pin, wrong pin or missing file → `ALIGNMENT_PIN`. No fallback |
| The gap law | 5 s max, 0 overlap, measured on the clock; `title_gap_rule_tests` 15/15 on the real episode, `TITLE_GAP` 0 |
| Counts derived from tokens | `provenance.counts` and `kinds` generated from the tokens, with a test that refuses a mismatch |
| The build's guard agrees with the law | it stops on the three unmeasured content words, not on 24; `build_guard_tests` 2/2 |
| `NO_VALUE` | 0. Every string an element draws is in its script line, spoken in its block, documented in `projects/roanoke_v6/documented_labels.json`, or linked to named alignment tokens. The nine that were left were decided by the owner on 2 Jan 2027 02:08 and applied in `7c9a78e`, `4895e38`, `9847165`, `dd41cc5` — each decision is in `docs/OFF_WORD_AND_NO_VALUE.md` |
| `SPOKEN_EXTENT` | 0. A label linked to the words it is drawn from cannot stay on screen after the last of those words (new reject, `dd41cc5`; `docs/RULES.md`) |
| `OFF_WORD` | 0. 22 drifts snapped, and the six that were not drifts resolved one by one (`docs/OFF_WORD_AND_NO_VALUE.md`) |
| `TITLE_END_UNMEASURED` | 0. The rule was reading block-relative `out` as absolute (`ef4e148`) |

### OPEN

| rule | count | why |
|---|---|---|
| `TITLE_ANCHOR_UNVERIFIED` | 11 | the title's first word is a function word, or is not measured within 1.5 s of the title's start in its own block: b02, b04, b07, b09, b10, b11, b23 (×2), b29, b30 (×2). Closing these is anchor work, one title at a time, without touching the approved wording |
| `DUP_WORD` | 2 | b13 and b27: the duplicate is in the title's gold keyword, and the owner has ruled that the approved text stays as it is. Open by his decision, not by neglect |

### UNVERIFIED

- **بعدها · يجيلهم · إنجلترا** — no trusted measurement after four sources (whisper small int8 with sentence prompts, ±1.5/±2.5 s windows, hotwords, 0.85× atempo, and a float32 beam-10 pass). The build stops on them. No estimate, no gap split, no lowered limit.
- **b04** — anchors on «إنجلترا», one of those three words; it cannot be closed until that word is measured.
- **Approved-asset integrity** — not examined yet.

## B · The episode's graphics — no claim of production readiness

What has been decided and applied on the owner's word, and what it looks like on a frame:

| change | frame evidence | what is left for the owner |
|---|---|---|
| b17.il deleted entirely (`9d6fdad`) | before: the element's «مكان»/«ناس» and gold caption «بعت» sat across the approved title; after: the title reads alone | b17 now carries its last 21.3 s on titles only. The gap rule counts titles as coverage (owner, 1 Jan 2027), so nothing fails — but no element draws in that stretch |
| b28's table loses its empty «الفئة» column (`24be57b`) | before: two headers, the category column blank; after: one centred column under «العدد» — 7 · 4 · ولدان وست | the frame no longer says what each number counts. The narration says it at that moment; the table does not. Keeping it as it stands, or dropping the table, is a composition decision, not a gate one |
| b04's timeline drops three events (`7c9a78e`) | 1584 · 1585 · 1588 on one line, evenly spaced | the timeline now shows three of the six years it used to; whether that is still a timeline worth drawing is a composition question |

Not done, and not claimed: a graphics-motion review of the episode block by block (drawing quality, map
composition, table legibility, timeline rhythm, sync with the narration as a viewer sees it). The gates
above prove that what is drawn comes from the narration and lands on its words. They do not prove the
episode's graphics are ready.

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
| dup_word_tests | 1 failure | 1 — pre-existing and unchanged: its clean-episode fixture writes no `wordsAlignment` pin, so it reports `ALIGNMENT_PIN`; the same suite at `34a64f5` fails the same way |

Gate on this tree: exit 1 — `TITLE_ANCHOR_UNVERIFIED` 11 · `DUP_WORD` 2 · `OFF_WORD` 0 · `NO_VALUE` 0 ·
`SPOKEN_EXTENT` 0 · `TITLE_GAP` 0 · `TITLE_END_UNMEASURED` 0 · `GAP` 0; `TITLE_NOT_IN_SCRIPT` 0,
`TITLE_ANCHOR_FUNCTION` 0. 31 blocks, 37 typed elements (24 illustrations, 4 maps, 5 counters,
3 timelines, 1 table), 2081 measured tokens, 68 warnings.

## Text changes and their status

No title wording is changed in the approved path. The six rewrites in 8eb6c7e were restored in 833248f
and stay in the log only. The five gap-filling titles are approved by the owner as written.

The owner's decisions of 2 Jan 2027 changed element data only: three b04 timeline events removed, three
b28 row labels removed and then the empty column with them, the two b28 headers documented by name,
b17's label linked to its words with the element's exit moved from 11.29 s to 8.74 s, and b17's
illustration removed. No approved text was rewritten and no design token was touched.
