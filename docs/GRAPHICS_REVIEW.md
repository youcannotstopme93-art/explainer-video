# Graphics review — 31 blocks, one frame each, measured

Owner instruction (2 Jan 2027 03:00): review every element and every picture in the 31 blocks for an
unintended offset, unintended black, a picture that does not fill the area it is drawn in, an element
drawn smaller than the frame, or a crop/zoom that spoils the picture — and do not apply a blanket
`cover`. This file is the register. Nothing in it has been applied to the episode.

Corrected 2 Jan 2027 03:20, after the b27 investigation. Two claims in the first version of this file
were wrong and are retracted here; the paragraphs below replace them.

## Retraction 1 — b27 was not unexplained

b27 is explained, and fixed in `1f66ee07bc9c6a72f578ff2ac25143fa1a04dc0a`. It was never the element,
the crop or the capture. `#titles` is an absolutely positioned band (`left:0;right:0`) holding a
`white-space:nowrap` title line, and b27's first line measured 2491 px. In an RTL document that
overflow widened the document to 2491 px, the viewport sat at the document's right edge, and `#stage`
was shifted by (document width − 1920) = 571 px. The page was drawing the picture off-frame; the
canvas underneath was always correct, which is why the stills taken from the canvas showed a healthy
frame and the stills taken from the page did not.

`#titles` now clips (`overflow:hidden`). Measured: `document.documentElement.scrollWidth` 2491 → 1920.
Before/after at b27@782.6: before, the engraving sits in the right part of the frame with black to its
left and the title cut mid-word; after, the engraving fills the frame, both figures are visible, and
the title reads from the right edge to «...لابسين هد».

The same shift was on every block whose widest title line is wider than the frame — 12 lines in 10
blocks (b01, b07, b09, b14, b15, b17, b20, b22, b27, b31). b20@597.9 before the fix is almost entirely
black; after it, the engraving fills the frame. The ruled-out experiments (explicit rect, another
plate file, a solid red PNG, the box/transform/draw-size read from the page) are all correct readings
of a stage that had been moved, which is why none of them changed anything.

## Retraction 2 — the band table measured this machine, not the film

The band table in the first version is withdrawn as evidence about the episode. Only b06 has extracted
plate frames on disk (`out/frames/b06` = 750 files); every other block's `out/frames/<id>` is empty or
absent. With no plate frame the page draws the film's background black, so a wide "black band" in that
table is the missing video, not the element's geometry, its rect, or its crop.

What that means for this review:

| what | status |
|---|---|
| the 37 typed elements, their own images and their placement | REVIEWABLE — they draw from their own files, not from the plate frames |
| the video plate under them, and whether it fills the frame | UNVERIFIED — needs the frames extracted; the build that extracts them stops on the three unmeasured words (بعدها · يجيلهم · إنجلترا) |
| "the picture fills the area it is drawn in" for the 31 plates | UNVERIFIED for the same reason. Not PASS, not FAIL |

## b13 and b29 — the preview the owner asked for, and why it changed nothing

Asked (03:06): a preview, not an application, of two of the 1200×520 illustrations at full frame.

The element-level `rect` does not draw. `drawIllustration` places a drawing from `data.pos`,
`data.width` and `data.height` (defaults 900×560 centred at 960,520); the `d.file` branch of the same
drawer reads `data.rect`. Nothing in `engine/elements.js` reads `element.rect` for an illustration.

Measured on b13@370.2 (md5 of the rendered frame):

| change | frame |
|---|---|
| none (as the episode stands) | `87c92855a64f10b4046955816c4d91e6` |
| `element.rect` set to 0,0,1920,1080 | `87c92855a64f10b4046955816c4d91e6` — identical, the field is inert |
| `data.width/height/pos` set to 1920×1080 at 960,540 | `964b0481ee28863ca55729ac9c515147` — the word scales up, the frame is still black |
| the element removed | `56eda002d51a194b3e1ec0c26a60c244` — black and the title only |

b29's element-level rect preview is likewise byte-identical to its current frame (`46773c90…`).

So the question "window or full frame" cannot be answered by that field, and a full-frame box would not
fill the frame either: b13's illustration is a single 64 px gold word in a 400×300 viewBox, so it is a
word card whatever box it is given. Whether that is the intended design for these two blocks, or
whether they need real drawings, is the owner's decision and nothing has been applied.

## Second defect found by the b27 work — 9 title lines are wider than the frame

With the stage no longer moving, a line wider than 1920 px is now clipped by the frame edge instead of
dragging the stage with it. The drawer shrinks a line to fit 1030 px and stops at 72 px; nine lines hit
that floor and still run past the frame, so their tail is off-frame. Measured by hiding the element
layer and reading the title ink's left edge on the frame (ink at x = 0 means clipped):

| title | line | tail that is off-frame |
|---|---|---|
| b01#7 | وعلى عمود على يمين الباب ارتفاع حوالي متر ونص | at least «حوالي متر ونص» |
| b07#3 | واحدة كبيرة وواحدة أصغر وواحدة صغيرة سريعة ومعاهم قوارب صغيرة بتنزل بيها الشط | at least «سريعة ومعاهم قوارب صغيرة بتنزل بيها الشط» |
| b09#3 | وايت ما كانش عايز بنته هناك وحفيدته لسه مولودة | the last word or two |
| b14#3 | خشب متشال وسور عالي مبني من جذوع كبيرة وعلى العمود | at least «وعلى العمود» |
| b15#6 | عملوا كده وإنهم استغلوا غياب المستعمرين وفتشوا المكان | at least «وفتشوا المكان» |
| b20#9 | وممكن تكون القشور دي من ناس تانيين خالص والكلام ده لسه ما اتنشرش في مجلة علمية | at least «والكلام ده لسه ما اتنشرش في مجلة علمية» |
| b22#5 | وطوب محروق وأدوات كانت بتستخدم في صهر المعادن | at least «صهر المعادن» |
| b27#0 | جون سميث سمع عن قرى فيها ناس لابسين هدوم إنجليزي | «إنجليزي» — read off the frame |
| b31#2 | ومن الاتجاهات اللي بتناقشها المستعمرين ممكن يكونوا اتفرقوا أكتر من مكان | at least «يكونوا اتفرقوا أكتر من مكان» |

Two more lines sit on the edge and are not clipped: b14#0 (55 px of margin) and b15#0 (9 px). The
engine already records these lines in `window.TITLE_ORDER.tooLong`; nothing consumes that list, so the
defect is drawn and no gate refuses it. Shortening the wording is the owner's call; shrinking below
72 px or wrapping to a second line are design changes and neither is applied.

## What was not done

No element's rect, crop, zoom, data or wording was changed and nothing in this review was applied to
the episode. No title, text or timing was touched. No final render was made. The b30 gap, the three
unmeasured words and the stopped build are still open, so the episode is not ready by the owner's own
condition (2 Jan 2027 03:00).
