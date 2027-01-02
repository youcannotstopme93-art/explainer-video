# Graphics review — 31 blocks, one frame each, measured

Owner instruction (2 Jan 2027 03:00): review every element and every picture in the 31 blocks for an
unintended offset, unintended black, a picture that does not fill the area it is drawn in, an element
drawn smaller than the frame, or a crop/zoom that spoils the picture — and do not apply a blanket
`cover`. This file is the register. Nothing in it has been applied to the episode.

## How the frames were taken

One frame per block, rendered through the engine's own page (`bin/preview_stills.mjs`), at the middle
of the block's longest typed element. For each frame, every column and every row was measured for the
share of pixels at the film's background black, and the leading dark band on each side was recorded as
a percentage of the frame. A band of 4% or more is flagged. 30 frames were produced; b01 did not render
in this pass.

## What the measurement found

| block | left | right | top | bottom | what the frame is |
|---|---|---|---|---|---|
| b07 | 88.8% | 4.7% | 6.4% | 28.3% | a counter on black; the picture is the plate, not an element |
| b20 | 91.1% | 0 | 0 | 0.3% | same shape |
| b31 | 68.4% | 0 | 0 | 0 | same shape |
| b15 | 38.1% | 0 | 0 | 0.3% | same shape |
| b14 | 35.0% | 3.9% | 6.4% | 20.9% | illustration with an explicit 1200×520 rect |
| b27 | 29.7% | 0 | 0 | 0.1% | the archival plate — see below |
| b22 | 26.0% | 18.3% | 6.4% | 24.4% | illustration with an explicit 1200×520 rect |
| b09 | 19.4% | 23.1% | 6.4% | 20.9% | illustration with an explicit 1200×520 rect |
| b13 | 3.3% | 23.9% | 6.1% | 25.7% | illustration with an explicit 1200×520 rect |
| b17 | 9.3% | 9.1% | 6.1% | 26.7% | illustration with an explicit 1200×520 rect |
| b18 | 3.3% | 41.0% | 6.1% | 21.4% | illustration with an explicit 1200×520 rect |
| b23 | 3.3% | 31.9% | 6.1% | 26.0% | illustration with an explicit 1200×520 rect |
| b25 | 3.3% | 25.8% | 6.1% | 25.6% | illustration with an explicit 1200×520 rect |
| b29 | 3.3% | 48.2% | 6.1% | 20.9% | illustration with an explicit 1200×520 rect |
| b30 | 3.3% | 33.0% | 6.1% | 25.9% | illustration with an explicit 1200×520 rect |
| b24 | 0 | 10.0% | 0 | 0 | the map, full-bleed, with the plate's own dark edge |

Fifteen of the thirty frames carry a band of 4% or more on at least one side. They are two different
things, and the difference matters:

1. **A picture element drawn into a 1200×520 rect** — b09, b13, b14, b17, b18, b22, b23, b25, b29, b30.
   The rect is in the element's own data, so the black around it is the rect, not a fault of the
   renderer: the element was written to be a window in the middle of the frame. Whether a period plate
   should be a window or the frame is a composition decision, and it is not mine.
2. **An element that is not drawn where its own data says** — b27. Its box is the full frame, and the
   picture still lands in the right 70% and top 79%.

## b27 — measured, and not yet explained

The element `b27.il` has no `rect`, so the drawer uses the full frame. Read from the running page:

    transform  a 1.0074  d 1.0074  e -7.67  f -5.85
    box        0,0 1920x1080
    image      1920x1729      dw 1991  dh 1793  dx -35.4  dy -356.4
    canvas     1920x1080

With those numbers the picture should cover the frame. On the rendered frame it does not: the picture
starts at x = 571 and ends at the right edge, and its visible bottom is 849 (below that the scrim
takes it to black). The left 29.7% is the film's background black, and it is under the logo, so the
band is not painted over the picture — the picture is simply not drawn there.

What was ruled out, one experiment at a time:

| experiment | result |
|---|---|
| give the element an explicit full-frame `rect` (0,0,1920,1080) | no change: the picture still starts at 571 |
| point the element at a different plate file | same band, so it is not that one image |
| point the element at a solid 100×100 red PNG | red appears only from x ≈ 580, so it is not the image's content |
| read the box, transform, draw size and canvas size from the page | all full-frame, as above |

So the cause is inside the drawing or compositing path and not in the element's data. I have not found
it, and I will not guess a fix that changes what is on screen. It is the one defect in this review that
is neither explained nor applied.

## What was not done

No element's rect, crop, zoom or data was changed. No title, text or timing was touched. No final render
was made. The b30 gap, the three unmeasured words and the stopped build are still open, so the episode is
not ready by the owner's own condition (2 Jan 2027 03:00).
