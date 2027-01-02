> **تاريخي — ليس الحالة الحالية.** الـSHAs اللي تحت اتقرأت من GitHub في وقت كتابة الملف؛
> `roanoke-v6` بقى `fa5e4c5a00c1a555682eae4ccfc58534f2d65970`. الملف لسه مرجع لهوية الريبو،
> لكن أرقام الفروع اللي جواه قديمة.

# Which repository this work lives in — with the evidence

Work for the Roanoke episode lives in **youcannotstopme93-art/explainer-video**, branch **roanoke-v6**.
Two other repositories that were suggested as "ours" are not: they share no root commit, no author
and no history with this one. Everything below was read from GitHub itself, not from memory.

## The repository we work in

    $ git ls-remote https://github.com/youcannotstopme93-art/explainer-video.git
    be559f988bb6f46134d199ba865d2df65f42a708  HEAD
    5bbf8945fc699727497aa37e37579ce002b7677f  refs/heads/basira-system
    be559f988bb6f46134d199ba865d2df65f42a708  refs/heads/main
    23c1ee87a8c58501b208256bea1e3e66cfe3a098  refs/heads/roanoke-v6

Root commit: `b67d889f64f346bafe91a56c6d539300920f132f` — 2026-12-30, `instinct <agent@instinct>`,
"merge: the element engine, the element data and the terrain map base on top of the 2.16 constitution tree".
243 commits at the time of writing.

## doorlessai/explainer-video — not ours

    $ git ls-remote https://github.com/doorlessai/explainer-video.git
    ec2b64028ac3716a5dda559dec6551c40c164ba5  HEAD
    ec2b64028ac3716a5dda559dec6551c40c164ba5  refs/heads/main

Root commit: `5c180785fbedaef7b1347ab11c8e00e446c2a4dc` — 2026-12-04, `kaomei <307886151+kaomei@users.noreply.github.com>`,
"feat: initial release of explainer-video v1.0.0 (32 pure-code styles, dual-aspect engine, Antigravity Studio)".
82 commits, a different author, a different subject (Three.js style library), and a root commit that
predates ours and is not an ancestor of ours.

## murtesaalafi-hash/basirah-system — not ours

    $ git ls-remote https://github.com/murtesaalafi-hash/basirah-system.git
    1ea335f362cc5e78212a830efcb4df4bc9daa6b0  HEAD
    1ea335f362cc5e78212a830efcb4df4bc9daa6b0  refs/heads/main

Root commit: `1ea335f362cc5e78212a830efcb4df4bc9daa6b0` — 2026-11-13, `murtesaalafi-hash <murtesaalafi@gmail.com>`,
"Initial commit". One commit in the whole repository, no content in common with ours.

## What this proves and what it does not

The three repositories have three different root commits, three different authors and three different
first-commit dates; none of the roots is an ancestor of another, so there is no shared origin. That is
evidence of separate histories. It is not evidence about who owns the other two repositories — only that
this episode's work is not in them.

No force push, no history rewrite and no deletion was performed on any repository, and none will be.
