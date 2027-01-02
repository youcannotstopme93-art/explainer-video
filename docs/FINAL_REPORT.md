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
| The gap law | 5 s max, 0 overlap, measured on the clock; `title_gap_rule_tests` 15/15 when the episode has no gap (it is 14/15 today for the b30 hole the owner opened on 2 Jan 2027) |
| Counts derived from tokens | `provenance.counts` and `kinds` generated from the tokens, with a test that refuses a mismatch |
| The build's guard agrees with the law | it stops on the three unmeasured content words, not on 24; `build_guard_tests` 2/2 |
| `NO_VALUE` | 0. Every string an element draws is in its script line, spoken in its block, documented in `projects/roanoke_v6/documented_labels.json`, or linked to named alignment tokens. The nine that were left were decided by the owner on 2 Jan 2027 02:08 and applied in `7c9a78e`, `4895e38`, `9847165`, `dd41cc5` — each decision is in `docs/OFF_WORD_AND_NO_VALUE.md` |
| `SPOKEN_EXTENT` | 0. A label linked to the words it is drawn from cannot stay on screen after the last of those words (new reject, `dd41cc5`; `docs/RULES.md`) |
| `OFF_WORD` | 0. 22 drifts snapped, and the six that were not drifts resolved one by one (`docs/OFF_WORD_AND_NO_VALUE.md`) |
| `TITLE_END_UNMEASURED` | 0. The rule was reading block-relative `out` as absolute (`ef4e148`) |

### OPEN

| rule | count | why |
|---|---|---|
| `TITLE_GAP` | 1 | b30 runs 13.62 s with no title (882.06 → 895.68) after the owner deleted its two fragments on 2 Jan 2027 02:43. Filling it is new wording, which is his to write; the rule is not relaxed to hide it |
| `TITLE_ANCHOR_UNVERIFIED` | 0 | closed in `87175e6` (the anchor may be found 1.5 s before the block's start, distance rule unchanged, four tests) and `bc49fc7` (b23 «مش استنتاج») |
| `DUP_WORD` | 0 | closed in `2fcaa98` (b13.il enters after the title's gold, on the next measured word) and `5e4c22c` (b27's timeline stops drawing «الخريطة»; the title and its gold stay) |
| approved assets | 0 missing · 0 unrecorded | `node bin/asset_integrity.mjs` measures every file the episode makes a claim about: **73 of 73 verified by hash**, 0 mismatches, 0 missing. b24's map raster was missing (the element named it and the project did not hold it, so the frame drew the vector coastline) and was put where the renderer looks in `8f47984`, with its hash recorded on the element; the frame at 705 s now draws the shaded relief. The 23 assets that had no hash were recorded on the owner's decision in `docs/APPROVED_ASSETS.json`, which says in its own text that it records today's bytes and is not proof of the original files |

### UNVERIFIED

- **بعدها · يجيلهم · إنجلترا** — no trusted measurement after four sources (whisper small int8 with sentence prompts, ±1.5/±2.5 s windows, hotwords, 0.85× atempo, and a float32 beam-10 pass). The build stops on them. No estimate, no gap split, no lowered limit.
- **b04** — anchors on «إنجلترا», one of those three words; it cannot be closed until that word is measured.

## B · The episode's graphics — no claim of production readiness

What has been decided and applied on the owner's word, and what it looks like on a frame:

| change | frame evidence | what is left for the owner |
|---|---|---|
| b17.il deleted entirely (`9d6fdad`) | before: the element's «مكان»/«ناس» and gold caption «بعت» sat across the approved title; after: the title reads alone | b17 now carries its last 21.3 s on titles only. The gap rule counts titles as coverage (owner, 1 Jan 2027), so nothing fails — but no element draws in that stretch |
| b28's table loses its empty «الفئة» column (`24be57b`) | before: two headers, the category column blank; after: one centred column under «العدد» — 7 · 4 · ولدان وست | the frame no longer says what each number counts. The narration says it at that moment; the table does not. Keeping it as it stands, or dropping the table, is a composition decision, not a gate one |
| b04's timeline drops three events (`7c9a78e`) | 1584 · 1585 · 1588 on one line, evenly spaced | the timeline now shows three of the six years it used to; whether that is still a timeline worth drawing is a composition question |
| b23's «مين مش استنتاج» loses «مين» (`bc49fc7`) | the title now begins on the word «مش» at 688.58 s | none — it is one word shorter and lands on its own words |
| b30's two fragments deleted (`85d339f`) | the block now runs four titles instead of six | the 13.62 s hole they leave needs a title written from the words spoken there, or the gap stays |
| b13.il enters after the title's gold (`2fcaa98`) | the word «نار» is drawn once, by the title | none — the element is 0.388 s later than the 0.33 s asked for, because an entry has to land on a measured word and 366.22 is the next one |
| b27's timeline stops drawing «الخريطة» (`5e4c22c`) | the year 1608 leaves the timeline with its label; the title keeps its gold | the element is still anchored on the word «1608», a year it no longer draws — a word decision, so it stays |

Not done, and not claimed: a graphics-motion review of the episode block by block (drawing quality, map
composition, table legibility, timeline rhythm, sync with the narration as a viewer sees it). The gates
above prove that what is drawn comes from the narration and lands on its words. They do not prove the
episode's graphics are ready.

## Tests at this commit

| suite | result | exit |
|---|---|---|
| elements_tests | 119 passed, 0 failed | 0 |
| asset_integrity_tests | 11 passed, 0 failed | 0 |
| title_gap_rule_tests | 14/15 | 0 — the 15th is the b30 gap above |
| title_gap_coverage_tests | 6/0 | 0 |
| title_sync_tests | 14/14 | 0 |
| title_order_tests | 14 pass, 1 fail | 0 — pre-existing and untouched by this work: its b02 case reads data that did not change, and neither the test nor `engine/title_order.js` differs from `34a64f5` |
| title_count_rules_tests | 8/0 | 0 |
| title_timeline_tests | 9/9 | 0 |
| title_digits_tests | 17/0 | 0 |
| title_purpose_tests | 8/0 | 0 |
| title_useful_tests | 7/0 | 0 |
| overlap_rules_tests | 14/0 | 0 |
| rejection_tests | 6/0 | 0 |
| gate_wiring_tests | 3/3 | 0 |
| gate_audit_tests | 19/0 | 0 |
| element_dwell_tests | 8/0 | 0 |
| constitution_tests | 11/0 | 0 |
| constitution_integrity_tests | 10/0 | 0 |
| words_alignment_tests | 13/14 | 1 — the 14th is this project's own check, FAIL on the three words |
| title_font_single_source_tests | 18/18 | 0 |
| title_face_ready_tests | 4/4 | 0 |
| gold_rule_render_tests | 8/8 | 0 |
| gold_rule_single_source_tests | pass (its last line is a source excerpt, the exit code is the result) | 0 |
| build_guard_tests | 2/2 | 0 |
| dup_word_tests | 1 failure | 1 — pre-existing and unchanged: its clean-episode fixture writes no `wordsAlignment` pin, so it reports `ALIGNMENT_PIN`; the same suite at `34a64f5` fails the same way |

Gate on this tree: exit 1 — `TITLE_GAP` 1 (b30, 13.62 s) · `TITLE_ANCHOR_UNVERIFIED` 0 · `DUP_WORD` 0 ·
`OFF_WORD` 0 · `NO_VALUE` 0 · `SPOKEN_EXTENT` 0 · `TITLE_END_UNMEASURED` 0 · `GAP` 0;
`TITLE_NOT_IN_SCRIPT` 0, `TITLE_ANCHOR_FUNCTION` 0. 31 blocks, 37 typed elements (24 illustrations,
4 maps, 5 counters, 3 timelines, 1 table), 2081 measured tokens, 65 warnings.

## Text changes and their status

No title wording is changed in the approved path. The six rewrites in 8eb6c7e were restored in 833248f
and stay in the log only. The five gap-filling titles are approved by the owner as written.

The owner's decisions of 2 Jan 2027 changed element data only: three b04 timeline events removed, three
b28 row labels removed and then the empty column with them, the two b28 headers documented by name,
b17's label linked to its words with the element's exit moved from 11.29 s to 8.74 s, b17's
illustration removed, b23's title one word shorter, b30's two fragments deleted, b13.il's entry moved
onto the next measured word, and b27's timeline label removed. One wording changed, by his instruction:
«مين مش استنتاج» became «مش استنتاج». No other approved text was rewritten and no design token was
touched.

The anchor window was widened by 1.5 s before a block's start on his instruction (`87175e6`); the
1.5 s distance rule, the function-word rule, the end rule and the gap law are unchanged.
