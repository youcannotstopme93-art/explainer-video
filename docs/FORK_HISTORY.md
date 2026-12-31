# تاريخ الـfork ومصير الكوميتين `5bbf894` و`8d289f3b`

**التاريخ:** ٣١ ديسمبر ٢٠٢٦ · **الطلب:** بند من ملاحظات مراجعة Claude («تاريخ الـfork ومكانه ومصير الكوميتين»)

## ١) المستودع الأصلى (المصدر)

| البند | القيمة |
|---|---|
| الريموت | `git@github.com:youcannotstopme93-art/explainer-video.git` |
| الفرع الرئيسى | `main` = `be559f9` «Merge pull request #24 from Arjun220905/fix/tagline-cleanup» |
| فرع العمل | `basira-system` = `3ec54cd` «mix gate: measure the mix before delivery; fail a buried SFX bus» |
| عدد الكوميتات من `main` | ٤٦ |
| مكانه على القرص | `/workspace/forkwork` |
| الدليل | `git remote -v` · `git log --oneline -1 main` · `git log --oneline -1 basira-system` · `git rev-list --count HEAD` |

## ٢) الشجرة اللى بنشتغل عليها

| البند | القيمة |
|---|---|
| المسار | `/workspace/merged_basira/basira` |
| أول كوميت | `b67d889` «merge: the element engine, the element data and the terrain map base on top of the 2.16 constitution tree» |
| نقطة الرجوع | `6420ab6` «lock after the approved-asset contract» — **ممنوعة اللمس** |
| عدد الكوميتات | ٤١ (آخرها `520ba78`) |
| العلاقة بالمستودع الأصلى | **تاريخ مستقل**: أول كوميت عندنا دمج لعنصر المحرك وبيانات العناصر وخريطة التضاريس فوق شجرة دستور 2.16. مفيش كوميت مشترك بين الاتنين، فمفيش `merge-base`. |

## ٣) مصير الكوميتين

| الكوميت | التاريخ | الكاتب | الموضوع | موجود فين | مصيره |
|---|---|---|---|---|---|
| `5bbf894` | ٢٠٢٦-١٢-٣٠ ٠١:٢٤:٢٩ +٠٢٠٠ | Instinct Agent | «versions: rewrite the lock after aa3c7ef and e21ce62 changed governed files» | المستودع الأصلى (سلف لـ`3ec54cd`) · **مش موجود** في شجرتنا | محتواه: `basira/VERSIONS.lock` — ٥ أسطر اتغيرت. عندنا `VERSIONS.lock` مبنى من جديد لكل كوميت (٦٢ ملف، ACCEPTED)، فالتغيير ده **مستهلك ومُستبدل** مش منسوخ |
| `8d289f3b` | ٢٠٢٦-١٢-٢٩ ١٩:٣٨:٠٥ +٠٢٠٠ | basira | «versions: rewrite the lock after e2b611b changed bin/basira_v2.mjs» | المستودع الأصلى (سلف لـ`3ec54cd`) · **مش موجود** في شجرتنا | محتواه: `basira/VERSIONS.lock` — ٣ أسطر. نفس الحالة: `VERSIONS.lock` عندنا بيتكتب بـ`--write-lock` عند كل تغيير، و`verify_versions` بيرفض أى بناء مش مطابق |

**الخلاصة:** الاتنين كوميتات قفل إصدارات (`VERSIONS.lock` بس، مفيش كود ولا محتوى)، موجودين فى المستودع الأصلى، ومش منقولين لشجرتنا لأن الشجرة ابتدت بتاريخ مستقل وأعادت بناء القفل من أول كوميت. **مفيش محتوى ضايع** — لكن **مفيش نقل موثّق**، وده اللى كان ناقص: التوثيق ده.

## ٤) الدليل الخام

```
$ cd /workspace/forkwork && git remote -v
origin  git@github.com:youcannotstopme93-art/explainer-video.git (fetch)
origin  git@github.com:youcannotstopme93-art/explainer-video.git (push)

$ git log -1 --format='%H|%ad|%an|%s' --date=iso 5bbf894
5bbf8945fc699727497aa37e37579ce002b7677f|2026-12-30 01:24:29 +0200|Instinct Agent|versions: rewrite the lock after aa3c7ef and e21ce62 changed governed files

$ git log -1 --format='%H|%ad|%an|%s' --date=iso 8d289f3b
8d289f3b9e06716b44f8f11516aab416dc9c80df|2026-12-29 19:38:05 +0200|basira|versions: rewrite the lock after e2b611b changed bin/basira_v2.mjs

$ git merge-base --is-ancestor 5bbf894 HEAD && echo yes     # yes (فى المستودع الأصلى)
$ git merge-base --is-ancestor 8d289f3b HEAD && echo yes    # yes

$ git show --stat --oneline 5bbf894
 basira/VERSIONS.lock | 10 +++++-----      (5 insertions, 5 deletions)
$ git show --stat --oneline 8d289f3b
 basira/VERSIONS.lock |  6 +++---          (3 insertions, 3 deletions)

$ cd /workspace/merged_basira/basira && git rev-list --max-parents=0 HEAD
b67d889f64f346bafe91a56c6d539300920f132f
```

## ٥) اللى لسه UNVERIFIED

- **مكان الـfork الأصلى كنسخة**: مفيش نسخة مؤرشفة (bundle) من `/workspace/forkwork` بحالته الحالية. الموجود `/downloads/basira-system-6420ab6.bundle` بيخص شجرتنا (٢٩ كوميت وقتها) ومش بيحتوى المستودع الأصلى.
- **الفرق الكامل** بين `3ec54cd` وشجرتنا (ملفات موجودة فى الأصلى ومش عندنا أو العكس) **متحسبش** لسه؛ اللى اتحقق هو تاريخ الكوميتين ومحتواهم.
