# The title face on a real frame — measured, not asserted

Reproduce:

    node bin/preview_stills.mjs projects/roanoke_v6 --at=b06@152.5 --out=/tmp/stills2
    # then measure the band below

The still is drawn by the same page, stylesheet, font and moment the renderer
uses, at 1920x1080. Nothing here is a mock-up.

## What the frame shows

b06 at 152.5 s: one line, «حوالي 145 كيلومتر شمال», white #FAF7EF with the single
gold keyword «145», and the gold rule under that keyword.

## Measured on the pixels (band y 650..1050 of a 1920x1080 frame)

| what | measurement | the approved window |
|---|---|---|
| white line ink height | **94 px** (y 713..806) | 93–112 px |
| white line ink width | 925 px (x 498..1422) | — |
| gold keyword ink | 119 × 52 px (x 1049..1167, y 722..773) | one keyword only |

The white line's ink height is inside the approved window at the approved drawn
size (96 px drawn). The face is Noto Kufi Arabic Black at weight 900, registered
once from `/assets/fonts/noto-kufi-arabic.ttf` (title_font_single_source_tests
18/18, title_face_ready_tests 4/4).

## The face, proven with a control

    node bin/title_face_on_frame.mjs projects/roanoke_v6 b06 /tmp/stills2/b06_152p5.png 2.5

    ink pixels: film 4068 · title face 4053 · control (Cairo) 3933
    IoU: film vs title face 0.9963 · film vs control 0.5008
    verdict: PASS — the frame is drawn with NotoKufiX; the control face does not match it

The first run of this instrument was worthless and said so: it swapped the CSS
variable `--title-font`, which a canvas does not inherit, so the "control" came
back identical to the title face (0.9963 both) and the verdict was FAIL. The
control now serves cairo.ttf for the title face's own URL and reloads the page,
so it is drawn with a different face. Without that, the 0.9963 above would mean
nothing.

## The gold rule, measured on the same frame

| what | measured | the approved number |
|---|---|---|
| rule width | **290 px** (x 963–1252) | 290 px |
| rule thickness | **2 full rows + one antialiased** (y 780–782) | 2.5 px |
| gap below the gold ink | **6 px** (gold ink ends y 773, rule starts y 780) | 6 px |
| centring on the gold keyword | keyword centre x 1108, rule centre x 1107.5 | centred |

The rule is defined once, in `engine/gold_rule.js`; `gold_rule_render_tests` 8/0
cover the synthetic cases (the rule follows the gold word when the word moves and
stays 290 px and centred). The numbers above are the same rule on a real frame.

The still itself is not committed: the repository is public and the episode is
unpublished, so the plate does not go in. The numbers above are what is kept.
