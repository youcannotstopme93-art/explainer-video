# Titles and font — status on HEAD

Repository `youcannotstopme93-art/explainer-video`, branch `roanoke-v6`.
**This file was generated from the tree at `df513b22e58f2e176b12145774d55c578b7be0ec`** and is carried
by the commit that adds it, which changes nothing but documents. Every number in it was measured on
that tree; any document in this repo that names another SHA is older than this one.

`PROJECT_INVENTORY.json`, `AUDIT_REPORT.md` and `docs/VIDEO_INVENTORY.json` were regenerated at the same
tree. Their two video counts (46 and 44) are not two answers to one question: 46 is every file under
`media/` in its subdirectories, named by the episode or not, and 44 is every distinct path episode.json
names, which reaches outside `media/` to 16 archive stills and misses the three `media/video-*.mp4` the
walk does not visit. 25 are in both, 21 only in the audit, 19 only in the inventory, 65 in the union.
The reconciliation, path by path, is in `docs/VIDEO_INVENTORY.json → reconciliation`.

Two tracks, kept apart (owner, 2 Jan 2027 02:34). **A** is closing technical gaps in titles, elements
and gates, with evidence and tests. **B** is producing the episode's graphics — the drawing, the maps,
the tables, the timeline, the composition, the sync with the narration. A green gate in A says nothing
about B, and a frame that looks right in B is not a closed gap in A. A green gate is also not episode
readiness.

## A · Technical gaps

### CLOSED, with the evidence at this commit

| item | evidence |
|---|---|
| The title face | Noto Kufi Arabic Black, weight 900, one file, one definition. On a real frame: film vs title face IoU 0.9963, film vs control (Cairo) 0.5008. White ink 94 px (window 93–112). `docs/TITLE_FRAME_EVIDENCE.md` |
| The gold rule | On the same frame: 290 px wide, 2.5 px thick, 6 px below the gold ink, centre 1107.5 vs keyword 1108. Single definition in `engine/gold_rule.js` |
| One alignment source | `episode.wordsAlignment` with a SHA-256 check; no pin, wrong pin or missing file → `ALIGNMENT_PIN`. No fallback |
| **The page cannot be moved by a title** | `#titles` is clipped, so a wide line cannot widen the RTL document and shift `#stage`. Measured: document scrollWidth 2491 → 1920 on b27, and the same shift was on 12 lines in 10 blocks. `1f66ee0` |
| **A title is set to fit the frame** | Shrink to the 1030 px reference down to 56 px, then two lines, split where the wider half is smallest. Width measured with the same canvas metric the line is drawn with. 281 titles in 31 blocks: 0 outside the frame, 8 on two lines, scrollWidth 1920 everywhere. `2eedc2a` |
| **A check that refuses a clipped title** | `bin/title_fit_check.mjs` exits 1 on any canvas outside the frame or a document that is not 1920; `bin/title_fit_tests.mjs` 7/7 with positive and negative cases. On the episode: 281 titles, 0 outside, exit 0. `96b42d6` |
| **The three content words are measured** | بعدها 105.48–105.72 · يجيلهم 328.46–328.84 · إنجلترا 692.38–692.88, each by forced alignment inside the window between measured neighbours, with the method and its evidence recorded on the token. `words_alignment_tests` 14/14. `baee46c`, `968417f`, `74d806f` |
| **The gap law** | Widest gap 4.58 s (law 5 s), max overlap 0 → `TITLE_GAP` 0. `title_gap_rule_tests` 15/15. `fa5e4c5` |
| Counts derived from tokens | `provenance.counts` and `kinds` generated from the tokens, with a test that refuses a mismatch |
| The build's guard | passes the alignment stage: 0 unverified content words, 21 function words barred from anchoring |
| `NO_VALUE` · `SPOKEN_EXTENT` · `OFF_WORD` · `TITLE_END_UNMEASURED` | 0 each, as recorded in `docs/RULES.md` and `docs/OFF_WORD_AND_NO_VALUE.md` |

### The b30 gap is filled by a proposal, not by approved text

The 13.62 s hole (882.06–895.68) now carries four titles cut from the words measured inside it, each
anchored on a measured content word. They carry `source: main_proposal`, `proposed_by` and
`needs_owner_review: true`. **They are not approved text and no document may treat them as approved.**
The law is satisfied by them; the wording is still the owner's to accept or replace.

### OPEN — and what is actually blocking

| item | state | why |
|---|---|---|
| The gate as a whole | **UNVERIFIED at this commit** | `--only=gate` needs `out/episode.mp4`; there is no rendered film in the tree. The gate cannot be run, so no total failure count can be claimed |
| `out/master.mp4` | missing | the sandbox reset removed it; `--only=encode` stops on it. `--only=mix` has to run first |
| Extracted plate frames | only `b06` has frames (750 files); the other 30 blocks have none | without frames the render path cannot be exercised for those blocks, so "the film renders" is unproven for 30 of 31 |
| `fixed_assets_tests` | 2 failures | the constitution carries 99 rules and 72 mandatory; the test still pins 97 and 70. Two rules were added without updating that pin |
| `endcard_scope_tests` | 7/10 | three cases need the render path and stop on the missing film |
| `frames_cover_tests` | 1 failure | the frames stage exits 1 without frames on disk |
| `material_coverage_tests` | 1 failure | the render-path case cannot run without the film |
| `mix_atomic_tests` | 5/7 | the gate does not give its own message for a mix with no report and for a mix made without the limiter |
| `quality_rules_tests` | 35/37 | two quality rules do not change their answer on a bad input |
| `runsh_order_test` | 2/4, and over 90 s | four orderings are not held |
| `dup_word_tests` | 1 failure | pre-existing: its clean-episode fixture writes no `wordsAlignment` pin, so it reports `ALIGNMENT_PIN` |
| `title_order_tests` | 14/1 | pre-existing b02 case, untouched by this work |

## Tests on this commit

75 test files were run on `fa5e4c5`: `bin/*_tests.mjs`, `bin/*_test.mjs`, `bin/*_tests.py`, each in its
own process with a 90 s limit, exit code recorded. **66 exit 0 · 8 exit 1 · 1 timed out**
(`runsh_order_test.mjs`). `plate_letters_tests.py` is Python and was re-run with `python3`: exit 0,
2 checks, 0 failures. The failures are the table above; none of them is a title or alignment failure.

The counting method: a file counts as a test if it is named `*_tests.mjs`, `*_test.mjs` or
`*_tests.py` under `bin/`. Probes, measurements and one-off scripts (`elements_align.mjs`,
`title_ref_measure.mjs`, `gate_smoke.mjs`, …) are not tests and are excluded. Engine modules are the
21 `.js` files in `engine/`; `bin/` holds 170 `.mjs`/`.py` files, of which 75 are tests.

## B · Graphics

- **Lighting of the plates.** Every plate was measured at one-second resolution (`signalstats` YAVG).
  9 ranges in 8 blocks sit under 60 for more than a second: b05 0–40 s (30.4), b09 40–49 (38.1),
  b12 25–33 (52.6), b13 0–4 (51.8), b20 0–4 (44.6), b25 0–12 (52.3), b28 0–10 (49.6), b31 3–9 (54.9)
  and 15–17 (57.9). Six of them are fire or candle subjects (04_fire_light, 06_paper_maps_ink) and are
  dark by subject; **b13 and b20 are not from the categorised approved stock sets** and are the two
  that have to be judged against their line, the lighting and the licence before anything is replaced.
  Nothing was replaced.
- **What a frame can and cannot show here.** Only b06 has plate frames, so the black in a still of any
  other block is the missing video, not the element. `docs/GRAPHICS_REVIEW.md` records this and
  withdrew the earlier band table.
- **The element-level `rect` on an illustration is read by nothing.** `drawIllustration` places a
  drawing from `data.pos`, `data.width`, `data.height` (defaults 900×560 at 960,520); `data.rect` is
  read only by the `d.file` branch. Setting b13's element `rect` to the full frame left the frame
  byte-identical; changing the data did not. b13's illustration is one 64 px gold word in a 400×300
  viewBox, so it is a word card whatever box it is given — the owner's composition decision.

## Documents

`PROJECT_INVENTORY.json` and `AUDIT_REPORT.md` were regenerated by `node bin/audit_report.mjs` at this
commit (574 tracked files). `docs/VIDEO_INVENTORY.json` is the video inventory: 44 paths named by
episode.json, 44 present, 0 missing, 50 media files outside `out/` of which 22 are unused, and 784
generated files under `out/` (750 of them b06's frames). `BASIRA_PRODUCTION_SPEC.md` is marked
historical: it was written on 1 Jan 2027 against an older tree and is not the current state.
