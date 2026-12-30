# Element contracts (v1)

Six types, one vocabulary. An element is data: what it shows, which word of the
narration it serves, and how long it stays. The engine draws it; the gate
refuses it if it cannot be traced back to the script and to the alignment.

`engine/elements.js` is the single source of truth. It is imported by the
engine in the browser (`engine/block.html`) and by the gate in node
(`bin/elements_gate.mjs`, `bin/elements_tests.mjs`, `bin/basira_v2.mjs`), so the
drawer and the checker cannot drift apart.

## The element

```json
{
  "id": "b26.e3",
  "type": "counter",
  "anchor": { "word": "الـ115", "at": 755.61 },
  "source": { "line": "episode.ts:41", "text": "…وكان عدد المستعمرين 115…" },
  "in": 5.61,
  "out": 9.50,
  "hold": 3.89,
  "data": { "value": "115", "label": "أقل من" }
}
```

| field | meaning |
|---|---|
| `type` | one of `map` `table` `comparison` `timeline` `counter` `illustration` |
| `anchor.word` | the word in the narration this element serves. Not a time |
| `anchor.at` | absolute seconds of that word in the alignment; written by `elements_align`, never typed by hand |
| `source.line` / `source.text` | the script line the element comes from, and its text |
| `in` / `out` | block-relative seconds, derived from `anchor.at` by `elements_align` |
| `hold` | how long the element stays after it enters |
| `data` | the type's own payload. Every string on screen comes from here |

An element never carries a text list that is not in `data`, and no type reads a
shared svg asset. A block cannot display a word that is not its own.

## The six types

### `counter`
One number the narration names, with its caption.
`data`: `value` (Western digits), `label`, optional `unit`, `countUp`, `pos`,
`size`. `countUp: false` shows the final number from the first frame.

### `comparison`
Two quantities on one scale, drawn right to left: the number sits on the right
edge, its bar runs leftwards from it, the caption starts at the bar's right end.
`data`: `left.value`, `right.value` (both numbers), optional `left.label`,
`right.label`, `axis.max`, `axis.label`, `mode`, `pos`, `width`.

### `timeline`
An ordered set of dates or stages. The first event sits on the right; the line
draws right to left.
`data`: `events[]` with `at` and `label` (at least two), optional `direction`,
`pos`, `width`.

### `table`
Columns, rows, one highlighted row. Column order is right to left.
`data`: `columns[]`, `rows[][]` (each row the same length as `columns`),
optional `highlightRow`, `pos`, `width`, `rowHeight`.

### `map`
A real map with a camera, markers and an optional route. Markers carry their
own label; the label goes on screen with the pin.
`data`: `imagery.source` and `imagery.license` (required: a map without its
source cannot be licensed), `camera.from/to` `{lon,lat,scale}` where `scale` is
pixels per degree, `markers[]` `{lon,lat,label}`, optional `route`, `labels`,
`panel`, `river`.

### `illustration`
A schematic drawn from listed shapes, with its own labels.
`data`: `shapes[]` of `rect` `circle` `line` `poly` `arrow` `path` `text`,
optional `viewBox`, `caption`, `pos`, `width`.

## Binding to the narration

`bin/elements_align.mjs <episodeDir> [--alignment=file] [--write]`

The alignment file is picked in this order and the picked file is printed with
its mtime and token count:

1. `words_aligned_forced_seq2.json`
2. the newest `words_aligned_forced*.json`
3. the newest `words_aligned_real*.json`

For each element it finds the anchor word inside the block's own window, writes
`anchor.at` from the token start and `in = token.start − audioStart`, and keeps
the element's `hold`. A word that is not found leaves the element unresolved and
the command exits 1: a wrong time is worse than a missing element. No constant
offset, no fallback to a previous run's timing.

## The four rejects

`bin/elements_gate.mjs <episodeDir> [--max-gap=20.0] [--json]`

| rule | what it refuses | measured against |
|---|---|---|
| `NO_VALUE` | an element with no script line, missing required data, or a string on screen that is not in its own script line | `engine/elements.js` `validateElement` + `stringsOf` vs `source.text` |
| `OFF_WORD` | an element that does not enter on the start of its anchor word | `anchor.at` must be a word boundary in the alignment, and `in == anchor.at − audioStart` within one frame |
| `GAP` | more than `--max-gap` seconds of a block with no graphic on screen. Titles do not count | element coverage spans, including block start and end |
| `AR_DIGITS` | Arabic-Indic digits anywhere that reaches the screen | titles, and every string `stringsOf` returns |

Each failure prints the block, the element, the measured number and the limit it
broke.

## Proof

`bin/elements_proof.mjs [--out=/tmp/elements_proof]`

Builds a throwaway project with one fixture element per type, renders each one
alone on black through the real page (`engine/block.html`, the same one a block
renders on), and measures the lit pixels inside the element's own box. Then it
changes one number in the data and renders again: the ink has to change with it.
Finally it runs the gate on the clean fixture (must pass) and on a broken copy
(must fail all four rules). Exit 0 only when all three hold.

`bin/elements_tests.mjs` is the fast version: contracts, every reject, and the
box of every type, with no browser.
