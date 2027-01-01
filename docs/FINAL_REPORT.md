# Titles and font — final report

Repository: `youcannotstopme93-art/explainer-video`, branch `roanoke-v6`.
Final commit: `d1002e6b7dda60627ea2fdf0d387b50fd2ce854e`, verified on origin with `git ls-remote`
and a fresh clone. No force push, no history rewrite, no branch moved, no merge.

## Commits in this phase

| commit | what it closed |
|---|---|
| 03b58bc | content/function classification; FUNCTION_UNRESOLVED as its own state; 12 words measured by the third source |
| 9a5d369 | TITLE_END_UNMEASURED by token index (an earlier text-matching version was reverted, not shipped) |
| 917a064 | positive anchor report — every title's carrying word, its kind, whether measured |
| 51ce3f7 | 21 titles re-anchored on measured content words |
| 65a3c1f | Arabic-Indic and Latin digits fold before the in-script match |
| 7c0741a | one alignment source: the pinned file, with SHA-256 |
| 9974ae8 | proof the function-word exception cannot carry an element's timing |
| 23c1ee8 | the titles inventory (docs/TITLES_INVENTORY.md) |
| a654295 | repo identity proven from GitHub roots (docs/REPO_IDENTITY.md) |
| 89d080e | ALIGNMENT_PIN: no pin, wrong pin or missing file blocks the gate; no silent fallback |
| 7236fdf | gap law is the clock; narrated time never softens it |
| 2c49a59 | counts and kinds derived from the tokens, with a test that refuses a mismatch |
| b85234d | script match respects word order and repetition, not a Set |
| 31428d3 | (unapproved) b13/b27 wording change that cleared DUP_WORD |
| c8fc5bc | restores the owner's original b13/b27 text; the change is kept in history only |
| 521a6d5 | the font spec names the face and keeps the family id the engine registers |
| ef14ca1 | the face measured on a real frame (docs/TITLE_FRAME_EVIDENCE.md) |
| c3c2d06 | the face-on-frame control was inert; it is a real control now |
| 93bd82c | the gold rule measured on a real frame |
| d4625a7 | five titles fill the three gaps over 5 s |
| fd65def | those five listed for the owner's approval |
| c7217a6 | the ten titles ending on an unmeasured word, rewritten one by one |
| 1b006a3 | OFF_WORD and NO_VALUE classified as element faults (docs/OFF_WORD_AND_NO_VALUE.md) |
| d1002e6 | the build's alignment guard counts content words, like the law |

## Tests, with exit codes

| suite | result | exit |
|---|---|---|
| elements_tests | 85 passed, 0 failed | 0 |
| title_gap_rule_tests | 15/15 | 0 |
| constitution_tests | 11/0 | 0 |
| constitution_integrity_tests | 10/0 | 0 |
| words_alignment_tests | 13/14 | 1 — the 14th is this project's own check and FAILs on the three unmeasured content words |
| title_font_single_source_tests | 18/18 | 0 |
| title_face_ready_tests | 4/4 | 0 |
| gold_rule_render_tests | 8/8 | 0 |
| build_guard_tests | 2/2 | 0 |

## The gate on the final version

`node bin/elements_gate.mjs projects/roanoke_v6` — exit **1**:

    NO_VALUE 24 · OFF_WORD 28 · DUP_WORD 2 · TITLE_ANCHOR_UNVERIFIED 1

    TITLE_GAP 0 · TITLE_END_UNMEASURED 0 · TITLE_NOT_IN_SCRIPT 0 · TITLE_ANCHOR_FUNCTION 0

Titles: 283, every one anchored on a measured content word (titles_anchor_report: 283/283, 0 refused).

## PASS

- The title face is Noto Kufi Arabic Black, weight 900, one file, one definition, proven on a real
  frame: film vs title face IoU 0.9963, film vs control 0.5008. White ink 94 px (window 93–112).
- The gold rule on the same frame: 290 px wide, 2.5 px thick, 6 px below the gold ink, centred
  (1107.5 vs 1108).
- One alignment source, pinned by SHA-256, no fallback; a missing or changed file blocks.
- Titles: gap law 5 s / 0 overlap holds; no title ends on an unmeasured word; no title anchors on a
  function word; no title quotes words that were not spoken; the script match respects order and
  repetition.
- The build's guard agrees with the law: it stops on the three unmeasured content words, not on 24.

## FAIL

- **NO_VALUE 24** — element strings never spoken (map place names, timeline entries, table headers).
  Element work, listed in docs/OFF_WORD_AND_NO_VALUE.md.
- **OFF_WORD 28** — element anchors: 25 sit a fraction of a second off the measured word boundary,
  2 are real (b24.mp enters 7.38 s early; b27.timeline1 anchors on «1608», absent from the alignment),
  1 more in the same family. Element work.
- **TITLE_ANCHOR_UNVERIFIED 1** — b04 «إنجلترا بعتت مركبين يشوفوا الساحل» anchors on «إنجلترا», one
  of the three words with no measurement. It cannot be fixed without measuring that word.
- **DUP_WORD 2** — b13 and b27, PENDING_OWNER_APPROVAL (below).

## UNVERIFIED

- **بعدها · يجيلهم · إنجلترا** — no trusted measurement after four sources (whisper small int8 with
  sentence prompts, ±1.5/±2.5 s windows, hotwords, 0.85x atempo, and a float32 beam-10 pass). The
  build stops on them. No estimate, no gap split, no lowered limit.
- **b25** — its titles do not match the words spoken in their own windows; needs a block-level review.
- **Approved-asset integrity** — not examined in this phase.

## Decisions the owner must make

1. **b13 and b27**: the duplicate word is in the title's gold keyword («نار» / «الخريطة»), not its
   line. No fix preserves both the approved text and the approved element label without changing one
   of them. The wording that would clear it is kept in 31428d3 and is not in the approved path.
2. **The five gap-filling titles** (b22 «بدأت من 1947», b30 «المجموعة وصلت هناك», b30 «غياب الدليل
   مش دليل», b30 «وفيه كتاب اتنشر سنة 2023», b31 «تحرير إيريك كليجهوفر»): spoken words, gap rule
   satisfied, but they are new on-screen text he has not seen.
3. **Element labels that were never spoken** (NO_VALUE 24) and **element entry times off the measured
   word** (OFF_WORD): both change what is on screen or when. Snapping anchors and re-wording labels
   needs his go-ahead; the classification is ready.
