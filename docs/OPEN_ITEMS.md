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

## Plate coverage — the three short plates (measured, not yet fixed)

The frames stage decodes what the file holds and the build refuses a plate that does not cover its
block. Measured after the frames run:

| block | plate | block | frames needed | frames in the file | slow-down that would be needed |
|---|---|---|---|---|---|
| b12 | `media/downloads/stock_expansion/02_ships_boats/ships_boats__drone-footage-of-a-ship-sailing-on-the-sea__pexels-5702263.mp4` | 30 s | 750 | 554 | 1.354× |
| b21 | `media/downloads/stock_expansion/13_extra_marsh_river/marsh_river__rope-in-forest__pexels-7645657.mp4` | 30 s | 750 | 581 | 1.291× |
| b31 | `media/downloads/stock_expansion/06_paper_maps_ink/paper_maps_ink__elegant-brass-compasses-in-a-classic-room__pexels-41916126.mp4` | 20.8 s | 520 at 25 fps, 750 at 30 | 520 | 1.442× |

A 1.29–1.44× slow-down is visible on a moving shot, so the rule for these three is: take a longer
shot from the same approved set that covers the block, or re-time the shot with a ramp no bigger than
about 1.1× and only on a shot with little camera movement. A still, a freeze or a repeat with a visible
seam is not allowed. The choice per block is a creative decision inside the approved sets.
