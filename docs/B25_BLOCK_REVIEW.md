# b25 — why its nine titles fail, and what it would take

b25 runs 720–750 s. Its eleven titles are about «أقل من 12 شخص», «ناس عادية مش عساكر», «الـ115 كلهم
انتقلوا هناك». None of that is spoken in b25's window.

## The evidence

Spoken in b25 (720–750 s), from the pinned alignment:

> وتحت البقعة الكبيرة فيه نسخة أصغر باهتة من نفس الشكل وفيه دايرة حمرا تحتها يمكن تكون قرية من قرى
> الناس الأصليين يعني هو كان مخطط لمكان تاني على بعد حوالي ٨٠ كيلومتر جوّه وحفروا هناك من ٢٠١٢
> لـ٢٠١٧ في مكان اسمه دلوقتي سايت إكس لقوا فخار إنجليزي وحاجات معدنية وكمية فخار تقول إن فيه ناس
> عاشت هناك

Where the words of b25's titles are actually spoken:

| word in the title | spoken at | which block |
|---|---|---|
| أقل | 750.7 s | b26 (750–780) |
| عساكر | 753.4 s | b26 |
| جيمستاون | 777.5 s | b26 |

So b25's titles belong to b26's audio, and b26 already carries its own titles for that stretch. b25's
nine anchor failures are the symptom: the title's first word is not measured within 1.5 s of where the
title appears, because the words are not there at all.

## What the fix needs

b25's titles have to be written from b25's own spoken words. That is new on-screen wording, so it waits
for the owner. Candidates from the measured words of b25, each a contiguous run with a measured content
anchor and a measured last word:

- «البقعة الكبيرة»
- «دايرة حمرا تحتها»
- «قرية من قرى الناس الأصليين»
- «مخطط لمكان تاني»
- «حوالي 80 كيلومتر»
- «سايت إكس»
- «فخار إنجليزي وحاجات معدنية»

Each was checked against the alignment: contiguous run, first word a measured content word in b25,
last word measured. Nothing here is applied — the episode file is untouched, and b25's nine anchor
failures stay open until the owner approves wording.

Two further candidates («حفروا هناك من 2012» and «كمية فخار تقول») failed the check because the
alignment's tokens carry the conjunction («وحفروا», «وكمية»); they need a wording that starts on the
token as spoken.
