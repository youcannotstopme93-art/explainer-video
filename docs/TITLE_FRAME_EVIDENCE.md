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

## What is not proven yet

- `bin/title_face_on_frame.mjs` compares a film frame's gold mask against the
  expected mask, with a deliberately wrong face as the control. It has not been
  run on this still yet; the control comparison is what turns "it looks right"
  into an instrument.
- The gold rule's own measurement on this frame (290 px wide, 2.5 px thick, 6 px
  below the gold ink, centred) is not yet recorded here. The rule is visible under
  the keyword in the frame, but visible is not measured.

The still itself is not committed: the repository is public and the episode is
unpublished, so the plate does not go in. The numbers above are what is kept.
