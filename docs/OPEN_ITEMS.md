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

## Tests on `1dac921` (before the frames run)

75 test files, 69 exit 0, 6 exit 1, no timeouts.

| test | state | what is actually wrong |
|---|---|---|
| `title_order_tests` | 14/1, b02 | `engine/title_order.js` takes `key = t.text` (the whole line) and `rest = t.gold` (the keyword); its "keyword spoken first" branch puts the whole line in the gold span and then writes the keyword again in white, so b02 draws «لو سبتوا المكان اكتبوا اسم المكان سبتوا» all gold. The fix redefines the two-part model in the module and its test together. Two attempts failed: one-phrase-with-keyword-marked was right on screen but broke four two-part assertions; line-minus-keyword broke b03 because the timing comparison then compares the line's first word with the gold word |
| `mix_atomic_tests` | 5/7 | the gate refuses both cases (exit 1) but prints no rule name — find which rule emits the refusal |
| `frames_cover_tests` | 1 failure | needs the frames run above; re-run after it |
| `material_coverage_tests` | 1 failure | same |
| `endcard_scope_tests` | 7/10 | three cases need the render path |
| `runsh_order_test` | 2/4 | four orderings in `run.sh`; the test is also slow |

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
