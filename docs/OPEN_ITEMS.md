# Open items — state at `1dac921` and after the frames run

Written so the next session continues from the numbers, not from a diagnosis.

## What changed since the last report

- **The frames stage runs.** `node bin/basira.mjs projects/roanoke_v6 --only=frames --blocks=…` decoded
  all 31 blocks. Before this run only b06 had frames; the other 30 had none, which is why
  `frames_cover_tests`, `material_coverage_tests` and `endcard_scope_tests` could not exercise the render
  path.
- **Three plates do not cover their block.** The stage decodes what the file holds and stops there:
  b12 = 554 frames (block needs 750), b21 = 581, b31 = 520. The build refuses a plate that does not
  cover its block, so these three are the next real defect on the render path, not a test problem.

## Tests — current state

75 test files. The last full pass ran 74 of them before the runner's own limit; runsh_order_test is the
one that did not finish inside it (it is slow, see below).

**72 exit 0 · 2 exit 1 · 1 not finished.**

| test | state | what is actually wrong |
|---|---|---|
| `mix_atomic_tests` | 5/7 | the two cases spawn the gate on a copied episode and expect its own message for a mix with no report and a mix made without the limiter. The gate exits 1 before reaching them because there is no rendered film (`out/episode.mp4`), so the message is empty. Needs a film, not a code change |
| `title_order_tests` | 14/1, b02 | `engine/title_order.js` takes `key = t.text` (the whole line) and `rest = t.gold` (the keyword); its "keyword spoken first" branch puts the whole line in the gold span and then writes the keyword again in white, so b02 draws «لو سبتوا المكان اكتبوا اسم المكان سبتوا» all gold. The fix redefines the two-part model in the module and its test together. Two attempts failed: one-phrase-with-keyword-marked was right on screen but broke four two-part assertions; line-minus-keyword broke b03 because the timing comparison then compares the line's first word with the gold word |
| `runsh_order_test` | not finished | four orderings in `run.sh`; the test also runs past the runner's limit |

Closed in this round, each by giving the fixture what the build now requires rather than by relaxing a
rule: `dup_word_tests` (5963a50), `frames_cover_tests`, `material_coverage_tests`, `endcard_scope_tests`
(10/10). `fixed_assets_tests` and the two title size quality rules were closed earlier (af6e30d,
1dac921).

## Not built

- **A single entrypoint** that runs verify → frames → mix → render → gates → delivery, stops on any
  mandatory failure with the rule name and the reason, and refuses to continue. This is the product
  goal and the largest open item.
- **`BASIRA_CREATIVE_AUTONOMY`** as a constitution rule, with its negative tests (a uniform background
  across elements, white/gold outside the titles, quality below the approved reference).
- **Motion graphics per block** to the owner's standard: real motion, each element with its own visual
  identity, white and gold reserved for titles and type.

## The episode

No final render. `out/master.mp4` and `out/episode.mp4` do not exist; the gate cannot run without the
film. b30's four gap titles are `main_proposal` + `needs_owner_review` and are not approved text.

## Plate coverage — retracted, there was no short plate

An earlier version of this file said b12 (554 frames) and b21 (581) did not cover their blocks and
needed a 1.35× / 1.29× slow-down. **That was wrong.** The frames stage already loops the plate
(`-stream_loop -1`) and asks for exactly `seconds × srcFps` frames; the two counts were partial decodes
from runs my own 110-second command limit killed mid-decode. Re-run, both reach 750 and the stage
reports no error. b31 was never short either: a 20.8 s block needs 520 frames and holds 520.

All 31 blocks now hold their full frame count. Nothing about the plates needed changing, and no plate
was replaced.

## The render — measured, in progress

`--only=render` writes one chunk per 100 s of film and needs about 110 s per block on this machine
(b31, 20.8 s: 112 s; b02, 30 s: over 112 s). Thirty-one blocks is roughly an hour of wall clock, which
does not fit inside one run with a two-minute command limit, so the render advances block by block
across runs. Rendered so far: b01, b06, b07, b13, b17, b31.

The cycle is `bin/produce.mjs` (verify → episode → frames → render → mix → encode → assemble → gate →
delivery). The mix joins the rendered chunks, so it cannot run before the render; that order was wrong
in the first version and is fixed in d60dee1.

## b13 — the owner's night shot reads black after the grade (measured, fix pending)

The three owner clips of 2027-01-02 measure, on the source: b13 (video-a8877011) YAVG 36.5–41.7,
b28 (video-e7e36a0a) 86.7–94.2, b29 (video-9f07600e) 74.4–79.8. b13's is a night scene and dark by
design, but on the rendered frame it measures 13.1–15.1 — the engine's grade and the scrim for the
title crush it by about 20 points, so the picture reads as black behind the element.

The fix is technical and belongs here: a graded copy of that clip (shadow lift and a small exposure
gain, derived from the source and recorded as such) or a lighter scrim on a plate whose own YAVG is
under 50, then re-frame and re-render b13. No other block is affected: b28 and b29 are at 87 and 78
before the grade.

## D-GLYPH-02 — the gate's glyph measure disagrees with the film

Status: OPEN (logged 2 Jan 2027, independent review item 8 follow-up)

- The instrument is proven: `bin/glyph_height_known_tests.mjs` (6/6) reads a 100 px glyph as 100, ignores a thin rule, and reads 100 over a bright plate where the old absolute measure read 171.
- On the cleanroom film itself, the ink in the title band at 1.1 s measures **104 px** (`engine/title_ink.mjs`, delta against the plate frame) — inside the approved 93–112 window.
- The gate still reports **125 px over 6 titles** from `renderReport.in_film.titles[].ink_height_px`, which is produced by `bin/titlecheck.mjs` from the EXPECTED layer. Its absolute white-line threshold (`GLYPH_INK`) counts bright plate as glyph.
- `bin/titlecheck.mjs` now takes `inkHeight` from the plate-cancelling measure when it has one. The gate kept reporting 125, so either the expected-layer path has no plate reference to subtract, or the cached render report survived the code change. Both need to be closed before this item can be called closed.
- Not closed, not waived: the window (93–112) and the type are untouched, and no number was adjusted.

## D-RENDER-STALE-01 — an episode change does not invalidate a rendered chunk

Status: OPEN (2 Jan 2027)

- `episode.json` in `projects/_cleanroom` had its second title text changed. `node bin/basira.mjs projects/_cleanroom --only=render` logged "c01: decoding 200 frames", then went straight to the film summary; `out/cleanroom.mp4` kept its old sha256 `6fdcb916f867…` and its 06:47 timestamp. The film was not rebuilt.
- So the title in the film still reads `تاني`, and the glyph measurement still returns 125 px for it. The fixture change is committed but has no effect until the chunk is rebuilt.
- Next: find what the render uses to decide a block is current and make an episode change (titles, elements, timings) invalidate the chunk it touches. This is the same class as the other cache defects closed today: a derived artefact outliving its input.

## D-GLYPH-03 — the title ink measure counts an element's ink

Status: OPEN (2 Jan 2027)

- The second project's fresh render report reads 121, 121, 120, 105, 105, **222** px.
- The 222 px row is at 1.7 s, where the counter element (1.6–3.6 s) shares the screen with
  the title: `bin/titlecheck.mjs` measures the plate-cancelling delta over the whole band, so
  anything drawn over the plate in that band is counted as title ink.
- The earlier "106 px" for this project came from a cached report and is not a measurement of
  this film. The rule would read 121 px median today, which is outside 93–112.
- Next: restrict the ink measure to the title's own rectangle (the renderer knows it), then
  re-measure. Do not change the window.
