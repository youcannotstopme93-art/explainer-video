# The 11 title anchors and the 2 duplicates — the numbers, and what each one needs

Nothing in this file is applied. Every row below is a decision the owner has not taken yet, because each
one changes either an approved wording, an approved timing, or a threshold he owns. The gate is
unchanged: `TITLE_ANCHOR_UNVERIFIED` 11, `DUP_WORD` 2 at `24be57b`.

## The rule as it is coded

`bin/elements_gate.mjs` §5b: a title's **first word** must be a measured token whose start is inside the
title's own block, within 1.5 s of the title's `in`, and that token must not be a function word. A word
measured in another block does not count (owner, 2 Jan 2027 01:23).

## Group 1 — eight titles whose words are measured across the block's edge

Each of these is synced to its own phrase. The phrase is spoken as a run that begins a fraction of a
second **before** the block's `audioStart`, and the block edge is a chapter cut, not a sound event, so
the gate cannot see the word that carries the title.

| block | title | title in (abs) | first word | that word is measured at | before the block's start by | the title's words as one run there |
|---|---|---|---|---|---|---|
| b02 | لو سبتوا المكان اكتبوا اسم المكان | 30.23 | لو | 29.76 | 0.24 s | لو · سبتوا · المكان · (ده) · اكتبوا · اسم · المكان |
| b04 | إنجلترا بعتت مركبين يشوفوا الساحل | 90.06 | إنجلترا | 89.62 | 0.38 s | exact contiguous run, five words |
| b07 | مش طالع شمال | 180.00 | مش | 179.22 | 0.78 s | exact contiguous run, three words |
| b09 | أول شهر المستعمرة | 240.00 | أول | 239.62 | 0.38 s | exact contiguous run, three words |
| b10 | ولو كانوا خطر | 270.00 | ولو | 268.94 | 1.06 s | ولو · كانوا · (في) · خطر |
| b11 | وايت جرّب سنة | 300.18 | وايت | 299.82 | 0.18 s | exact contiguous run, three words |
| b23 | وبعدين رجعوا حفروا | 660.00 | وبعدين | 659.52 | 0.48 s | exact contiguous run, three words |
| b29 | راحت هناك مفيش | 840.00 | راحت | 839.80 | 0.20 s | exact contiguous run, three words |

### What I propose, and why it is not a loosening

The anchor search window becomes `[audioStart - 1.5, blockEnd]` instead of `[audioStart, blockEnd]`,
with the distance rule unchanged at 1.5 s. That is the narrowest change that reads a cut for what it is.
It is not a relaxation of what the rule asks: the title still has to sit on a measured occurrence of its
own first word, and the word still has to be within 1.5 s. What it removes is the case where the word is
0.18–1.06 s on the wrong side of an arbitrary cut.

The tests that would pin it, in `bin/elements_tests.mjs`:

1. positive: a title whose first word is measured 0.4 s before the block's start, and which starts on it, passes.
2. negative: the same title with its first word 1.6 s before the block's start still fails `TITLE_ANCHOR_UNVERIFIED`.
3. negative: a title whose first word is measured 2.0 s inside the block, with the title 2.0 s away from it, still fails.
4. negative: a title whose first word is measured only in another block, 5 s away, still fails.

**Decision needed:** amend the window by 1.5 s at the block edge (all eight close), or leave the rule and
reword eight approved titles.

## Group 2 — three titles that are not on their words

| block | title | title in (abs) | first word | measured at | gap | what is said at the title's own start |
|---|---|---|---|---|---|---|
| b23 | مين مش استنتاج | 688.33 | مين | 685.90 | 2.43 s | «مش» 688.58 · «استنتاج» 688.88 — the title's other two words are exactly there |
| b30 | وصلت مش | 882.06 | وصلت | 872.12 | 9.94 s | «إحنا» 882.46 · «بس» 883.10 · «لسه» 883.38 · «ما لقيناش الدليل» 883.90–884.26 |
| b30 | مش وفيه | 887.93 | مش | 880.56 | 7.37 s | «ما كانوش مجموعة واحدة» 887.70–888.50 |

What each one can become, without inventing anything:

- **b23 «مين مش استنتاج»** — drop «مين»: «مش استنتاج» starts on «مش» at 688.58, 0.25 s from the title's start, and the phrase stays exactly on its words. The gold stays «استنتاج». One word fewer, nothing new.
- **b30 «وصلت مش»** — its first word is said 9.94 s earlier, and at the title's own moment the narration says something else. It reads as a fragment, not a sentence.
- **b30 «مش وفيه»** — same shape: two words taken from two moments 4 s apart, and a fragment.

For the last two the honest options are: delete them (b30 then runs on the approved «المجموعة وصلت هناك» and the two sentences after it), or replace them with the words actually spoken at their moments — which is new wording and yours to write.

**Decision needed:** approve the one-word trim on b23, and say delete or reword for the two b30 fragments.

## The 2 duplicates

| block | the word | who draws it | times (abs) | together |
|---|---|---|---|---|
| b13 | نار | title 2 «وبالليل شافوا نور نار كبير» / gold «نار» | 363.70–366.15 | 0.32 s |
| b13 | نار | b13.il, a text shape «نار» | 365.83–373.83 | |
| b27 | الخريطة | title 4 «مش من الخريطة» / gold «الخريطة» | 797.85–798.75 | 0.90 s |
| b27 | الخريطة | b27.timeline1, a label «الخريطة» | 785.64–806.58 | |

The owner has ruled that the approved title text stays. That leaves two ways to close each one:

- **b13** — the element's `in` is 5.832 (365.83 s) and the title's gold ends at 366.15: the element would have to enter after 366.16 s, a 0.33 s shift of its entry off its own anchor word, or the title would have to end before 365.83 s, which its own last word does not allow.
- **b27** — the timeline is on screen across the whole title, so no shift of the title inside that stretch helps: either the timeline's «الخريطة» label is removed (a data change on an approved element) or the title's gold is reworded.

**Decision needed:** for b13, whether to shift the element's entry by 0.33 s; for b27, whether the timeline keeps its «الخريطة» label or the title's gold changes.

## What was not done

No wording was changed, no title time was moved, no element was retimed, no threshold was touched, and no
test was weakened. The gate still reports 11 and 2 at the commit that carries this file.
