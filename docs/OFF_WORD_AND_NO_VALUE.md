# OFF_WORD and NO_VALUE — which side each failure belongs to

Read from the gate's own report on origin/roanoke-v6, not from memory. Every entry below is an
ELEMENT failure; there is not one title in either list.

## OFF_WORD — 28 failures, all elements

- anchor.at is not on a measured word boundary: **25** — the element enters a fraction of a second off the word it names. The fix is to snap the anchor to the measured boundary, which moves when that element appears on screen.
- something else: **3**
  - b06 b06.il: enters at 0.781, its word "بعد" starts at 0.74 (delta 0.041s)
  - b24 b24.mp: enters at 0.4, its word "عن" starts at 7.78 (delta -7.38s)
  - b27 b27.timeline1: anchor "1608" is not in the alignment for 780-810

| block | element | detail |
|---|---|---|
| b01 | b01.mp | anchor.at 18.04 is not a word boundary for "فاضي" (boundaries: 17.94) |
| b03 | b03.il | anchor.at 60.87 is not a word boundary for "أغلبهم" (boundaries: 60.66) |
| b04 | b04.timeline1 | anchor.at 106.09 is not a word boundary for "سنة" (boundaries: 105.76, 115.4, 119.18) |
| b05 | b05.cnt | anchor.at 125.961 is not a word boundary for "وهو" (boundaries: 125.6) |
| b05 | b05.mp | anchor.at 136.781 is not a word boundary for "الفكرة" (boundaries: 136.16) |
| b06 | b06.il | enters at 0.781, its word "بعد" starts at 0.74 (delta 0.041s) |
| b07 | b07.cnt | anchor.at 185.911 is not a word boundary for "الرحلة" (boundaries: 185.3) |
| b08 | b08.il | anchor.at 210.771 is not a word boundary for "وبعدها" (boundaries: 209.84, 221.8, 226.4) |
| b09 | b09.il | anchor.at 248.931 is not a word boundary for "وناس" (boundaries: 248.82) |
| b11 | b11.mp | anchor.at 308.741 is not a word boundary for "سنة" (boundaries: 300.78, 308.58) |
| b12 | b12.il | anchor.at 331.381 is not a word boundary for "مركب" (boundaries: 331.18) |
| b14 | b14.il | anchor.at 395.934 is not a word boundary for "طرف" (boundaries: 395.86) |
| b17 | b17.timeline1 | anchor.at 480.57 is not a word boundary for "أكتوبر" (boundaries: 480.26) |
| b18 | b18.il | anchor.at 516.112 is not a word boundary for "ولما" (boundaries: 515.56, 519.42) |
| b20 | b20.il | anchor.at 571.432 is not a word boundary for "القشور" (boundaries: 570.06, 570.84, 596.66) |
| b22 | b22.il | anchor.at 639.412 is not a word boundary for "اللي" (boundaries: 639.2) |
| b22 | b22.cnt2021 | anchor.at 630.11 is not a word boundary for "حملة" (boundaries: 630.04) |
| b23 | b23.il | anchor.at 666.172 is not a word boundary for "طلّعوا" (boundaries: 665.72) |
| b24 | b24.mp | enters at 0.4, its word "عن" starts at 7.78 (delta -7.38s) |
| b25 | b25.cnt | anchor.at 725.956 is not a word boundary for "تكون" (boundaries: 725.88, 748.86) |
| b26 | b26.il | anchor.at 751.086 is not a word boundary for "من" (boundaries: 751.02) |
| b27 | b27.il | anchor.at 780.956 is not a word boundary for "جون" (boundaries: 780.46) |
| b27 | b27.timeline1 | anchor "1608" is not in the alignment for 780-810 |
| b28 | b28.il | anchor.at 812.126 is not a word boundary for "سنة" (boundaries: 810.64, 812.56, 817.46) |
| b28 | b28.table1 | anchor.at 820.97 is not a word boundary for "رجالة" (boundaries: 823.14) |
| b29 | b29.il | anchor.at 846.861 is not a word boundary for "مفيش" (boundaries: 840.48, 843.18, 846.54, 857.7, 863.24, 870.02) |
| b30 | b30.il | anchor.at 882.061 is not a word boundary for "وصلت" (boundaries: 872.12) |
| b31 | b31.il | anchor.at 902.361 is not a word boundary for "وبيجمع" (boundaries: 901.94) |

## NO_VALUE — 24 failures, all elements

Every one is a string drawn by an element (map labels, timeline entries, table headers and cells)
that was never spoken. Two kinds:

- place names on maps: رونوك · كيب هاتيراس · لندن · فرجينيا · جيمستاون
- timeline and table text: 1584 · 1587 · 1588 · 1589 · 1590 · 1607 · 1608 · الأرمادا · أسطول أكبر · مفيش سفن · الفئة · العدد · الباقى · اللى نجوا · منهم رجالة · أكتوبر — جون وايت · بعث يدوّر عليهم · قبلها بـ3 سنين · الفكرة اتغيّرت

| block | element | string |
|---|---|---|
| b01 | b01.mp | on screen "رونوك" is in neither the script line nor the block's spoken words: "18 أغسطس 1590 لقى البيوت الخشب مفكوك سور خشب عالي المكان فاضي كلمة كرواتوان" |
| b01 | b01.mp | on screen "كيب هاتيراس" is in neither the script line nor the block's spoken words: "18 أغسطس 1590 لقى البيوت الخشب مفكوك سور خشب عالي المكان فاضي كلمة كرواتوان" |
| b04 | b04.timeline1 | on screen "1584" is in neither the script line nor the block's spoken words: "إنجلترا بعتت مركبين يشوفوا الساحل ورجعوا بكلام عن أرض واسعة ومعاهم واحد من كرواتوان اسمه مانتيو ورجعوا كمان بواحد تاني اسمه وانشيز وخدوهم إنجلترا واتعلموا الإنجليزي هناك وقد موهم في القصر الملكي ورجعوا معاهم في الرحلات اللي بعدها سنة ١٥٨٥ وصلت حملة عسكرية بقيادة ريتشارد جرينفيل ورالف لين هو اللي بقى حاكم المستعمرة بعد كده قعدوا سنة" |
| b04 | b04.timeline1 | on screen "قبلها بـ3 سنين" is in neither the script line nor the block's spoken words: "إنجلترا بعتت مركبين يشوفوا الساحل ورجعوا بكلام عن أرض واسعة ومعاهم واحد من كرواتوان اسمه مانتيو ورجعوا كمان بواحد تاني اسمه وانشيز وخدوهم إنجلترا واتعلموا الإنجليزي هناك وقد موهم في القصر الملكي ورجعوا معاهم في الرحلات اللي بعدها سنة ١٥٨٥ وصلت حملة عسكرية بقيادة ريتشارد جرينفيل ورالف لين هو اللي بقى حاكم المستعمرة بعد كده قعدوا سنة" |
| b04 | b04.timeline1 | on screen "1587" is in neither the script line nor the block's spoken words: "إنجلترا بعتت مركبين يشوفوا الساحل ورجعوا بكلام عن أرض واسعة ومعاهم واحد من كرواتوان اسمه مانتيو ورجعوا كمان بواحد تاني اسمه وانشيز وخدوهم إنجلترا واتعلموا الإنجليزي هناك وقد موهم في القصر الملكي ورجعوا معاهم في الرحلات اللي بعدها سنة ١٥٨٥ وصلت حملة عسكرية بقيادة ريتشارد جرينفيل ورالف لين هو اللي بقى حاكم المستعمرة بعد كده قعدوا سنة" |
| b04 | b04.timeline1 | on screen "الفكرة اتغيّرت" is in neither the script line nor the block's spoken words: "إنجلترا بعتت مركبين يشوفوا الساحل ورجعوا بكلام عن أرض واسعة ومعاهم واحد من كرواتوان اسمه مانتيو ورجعوا كمان بواحد تاني اسمه وانشيز وخدوهم إنجلترا واتعلموا الإنجليزي هناك وقد موهم في القصر الملكي ورجعوا معاهم في الرحلات اللي بعدها سنة ١٥٨٥ وصلت حملة عسكرية بقيادة ريتشارد جرينفيل ورالف لين هو اللي بقى حاكم المستعمرة بعد كده قعدوا سنة" |
| b04 | b04.timeline1 | on screen "1588" is in neither the script line nor the block's spoken words: "إنجلترا بعتت مركبين يشوفوا الساحل ورجعوا بكلام عن أرض واسعة ومعاهم واحد من كرواتوان اسمه مانتيو ورجعوا كمان بواحد تاني اسمه وانشيز وخدوهم إنجلترا واتعلموا الإنجليزي هناك وقد موهم في القصر الملكي ورجعوا معاهم في الرحلات اللي بعدها سنة ١٥٨٥ وصلت حملة عسكرية بقيادة ريتشارد جرينفيل ورالف لين هو اللي بقى حاكم المستعمرة بعد كده قعدوا سنة" |
| b04 | b04.timeline1 | on screen "الأرمادا" is in neither the script line nor the block's spoken words: "إنجلترا بعتت مركبين يشوفوا الساحل ورجعوا بكلام عن أرض واسعة ومعاهم واحد من كرواتوان اسمه مانتيو ورجعوا كمان بواحد تاني اسمه وانشيز وخدوهم إنجلترا واتعلموا الإنجليزي هناك وقد موهم في القصر الملكي ورجعوا معاهم في الرحلات اللي بعدها سنة ١٥٨٥ وصلت حملة عسكرية بقيادة ريتشارد جرينفيل ورالف لين هو اللي بقى حاكم المستعمرة بعد كده قعدوا سنة" |
| b04 | b04.timeline1 | on screen "1589" is in neither the script line nor the block's spoken words: "إنجلترا بعتت مركبين يشوفوا الساحل ورجعوا بكلام عن أرض واسعة ومعاهم واحد من كرواتوان اسمه مانتيو ورجعوا كمان بواحد تاني اسمه وانشيز وخدوهم إنجلترا واتعلموا الإنجليزي هناك وقد موهم في القصر الملكي ورجعوا معاهم في الرحلات اللي بعدها سنة ١٥٨٥ وصلت حملة عسكرية بقيادة ريتشارد جرينفيل ورالف لين هو اللي بقى حاكم المستعمرة بعد كده قعدوا سنة" |
| b04 | b04.timeline1 | on screen "مفيش سفن" is in neither the script line nor the block's spoken words: "إنجلترا بعتت مركبين يشوفوا الساحل ورجعوا بكلام عن أرض واسعة ومعاهم واحد من كرواتوان اسمه مانتيو ورجعوا كمان بواحد تاني اسمه وانشيز وخدوهم إنجلترا واتعلموا الإنجليزي هناك وقد موهم في القصر الملكي ورجعوا معاهم في الرحلات اللي بعدها سنة ١٥٨٥ وصلت حملة عسكرية بقيادة ريتشارد جرينفيل ورالف لين هو اللي بقى حاكم المستعمرة بعد كده قعدوا سنة" |
| b04 | b04.timeline1 | on screen "1590" is in neither the script line nor the block's spoken words: "إنجلترا بعتت مركبين يشوفوا الساحل ورجعوا بكلام عن أرض واسعة ومعاهم واحد من كرواتوان اسمه مانتيو ورجعوا كمان بواحد تاني اسمه وانشيز وخدوهم إنجلترا واتعلموا الإنجليزي هناك وقد موهم في القصر الملكي ورجعوا معاهم في الرحلات اللي بعدها سنة ١٥٨٥ وصلت حملة عسكرية بقيادة ريتشارد جرينفيل ورالف لين هو اللي بقى حاكم المستعمرة بعد كده قعدوا سنة" |
| b04 | b04.timeline1 | on screen "أسطول أكبر" is in neither the script line nor the block's spoken words: "إنجلترا بعتت مركبين يشوفوا الساحل ورجعوا بكلام عن أرض واسعة ومعاهم واحد من كرواتوان اسمه مانتيو ورجعوا كمان بواحد تاني اسمه وانشيز وخدوهم إنجلترا واتعلموا الإنجليزي هناك وقد موهم في القصر الملكي ورجعوا معاهم في الرحلات اللي بعدها سنة ١٥٨٥ وصلت حملة عسكرية بقيادة ريتشارد جرينفيل ورالف لين هو اللي بقى حاكم المستعمرة بعد كده قعدوا سنة" |
| b11 | b11.mp | on screen "لندن" is in neither the script line nor the block's spoken words: "بسفينتين صغيرين 1590 رالي رايح الكاريبي مركب اسمها هوبويل" |
| b17 | b17.timeline1 | on screen "أكتوبر — جون وايت" is in neither the script line nor the block's spoken words: "وصلوا ٢٤ أكتوبر ١٥٩٠ جون وايت ما شافهمش تاني ولا شاف بنته ولا شاف حفيدته ورالي نفسه بعت يدو ر عليهم كذا مرة بعد كده مرة سنة ١٦٠٢ والمركب ما وصلتش وفي نفس الفترة حملة تانية بقيادة بارثولوميو جيلبرت نزلت الشاطئ وجيلبرت ومعاه أربعة من رجاله اتقتلوا والباقي رجع إنجلترا ووايت ما رجعش" |
| b17 | b17.timeline1 | on screen "بعث يدوّر عليهم" is in neither the script line nor the block's spoken words: "وصلوا ٢٤ أكتوبر ١٥٩٠ جون وايت ما شافهمش تاني ولا شاف بنته ولا شاف حفيدته ورالي نفسه بعت يدو ر عليهم كذا مرة بعد كده مرة سنة ١٦٠٢ والمركب ما وصلتش وفي نفس الفترة حملة تانية بقيادة بارثولوميو جيلبرت نزلت الشاطئ وجيلبرت ومعاه أربعة من رجاله اتقتلوا والباقي رجع إنجلترا ووايت ما رجعش" |
| b24 | b24.mp | on screen "رونوك" is in neither the script line nor the block's spoken words: "اتجاه تاني بعيد عن الجزيرة خريطة رسمها وايت سنة 2012 تحت بقعة ورق البقعة دي زي لزقة علامة جغرافية خلّت الباحثين يروحوا وتحت البقعة نسخة أصغر" |
| b24 | b24.mp | on screen "فرجينيا" is in neither the script line nor the block's spoken words: "اتجاه تاني بعيد عن الجزيرة خريطة رسمها وايت سنة 2012 تحت بقعة ورق البقعة دي زي لزقة علامة جغرافية خلّت الباحثين يروحوا وتحت البقعة نسخة أصغر" |
| b27 | b27.timeline1 | on screen "1607" is in neither the script line nor the block's spoken words: "المستعمرة القديمة جون سميث سمع عن قرى فيها ناس لابسين هدوم إنجليزي وعلى خريطة اترسمت سنة ١٦٠٨ فيه ملاحظة هنا فيه ٤ رجالة لابسين جم من رونوك سميث نفسه كان أسير عند زعيم كبير هناك وسمع منه إن فيه ناس لابسين هدوم إنجليزي وده كلام من مصدر تاني مش من الخريطة وبعدها" |
| b27 | b27.timeline1 | on screen "جيمستاون" is in neither the script line nor the block's spoken words: "المستعمرة القديمة جون سميث سمع عن قرى فيها ناس لابسين هدوم إنجليزي وعلى خريطة اترسمت سنة ١٦٠٨ فيه ملاحظة هنا فيه ٤ رجالة لابسين جم من رونوك سميث نفسه كان أسير عند زعيم كبير هناك وسمع منه إن فيه ناس لابسين هدوم إنجليزي وده كلام من مصدر تاني مش من الخريطة وبعدها" |
| b28 | b28.table1 | on screen "الفئة" is in neither the script line nor the block's spoken words: "وسنة ١٦١٢ واحد اسمه ويليام ستراتشي كتب إنهم عاشوا ٢٠ سنة مع قبيلة وبعدها هجم عليهم زعيم كبير ونجا حوالي ٧ بس ٤ رجالة وولدان وست مفيش حاجة مادية تأكد الكلام ده وفيه حاجة كمان الحكومة في إنجلترا بعد ما سمعت كلام القتل ده كتبت ورقة تعليمات لجيمستاون إنهم يسيبوا مكانهم ويروحوا منطقة تانية" |
| b28 | b28.table1 | on screen "العدد" is in neither the script line nor the block's spoken words: "وسنة ١٦١٢ واحد اسمه ويليام ستراتشي كتب إنهم عاشوا ٢٠ سنة مع قبيلة وبعدها هجم عليهم زعيم كبير ونجا حوالي ٧ بس ٤ رجالة وولدان وست مفيش حاجة مادية تأكد الكلام ده وفيه حاجة كمان الحكومة في إنجلترا بعد ما سمعت كلام القتل ده كتبت ورقة تعليمات لجيمستاون إنهم يسيبوا مكانهم ويروحوا منطقة تانية" |
| b28 | b28.table1 | on screen "اللى نجوا" is in neither the script line nor the block's spoken words: "وسنة ١٦١٢ واحد اسمه ويليام ستراتشي كتب إنهم عاشوا ٢٠ سنة مع قبيلة وبعدها هجم عليهم زعيم كبير ونجا حوالي ٧ بس ٤ رجالة وولدان وست مفيش حاجة مادية تأكد الكلام ده وفيه حاجة كمان الحكومة في إنجلترا بعد ما سمعت كلام القتل ده كتبت ورقة تعليمات لجيمستاون إنهم يسيبوا مكانهم ويروحوا منطقة تانية" |
| b28 | b28.table1 | on screen "منهم رجالة" is in neither the script line nor the block's spoken words: "وسنة ١٦١٢ واحد اسمه ويليام ستراتشي كتب إنهم عاشوا ٢٠ سنة مع قبيلة وبعدها هجم عليهم زعيم كبير ونجا حوالي ٧ بس ٤ رجالة وولدان وست مفيش حاجة مادية تأكد الكلام ده وفيه حاجة كمان الحكومة في إنجلترا بعد ما سمعت كلام القتل ده كتبت ورقة تعليمات لجيمستاون إنهم يسيبوا مكانهم ويروحوا منطقة تانية" |
| b28 | b28.table1 | on screen "الباقى" is in neither the script line nor the block's spoken words: "وسنة ١٦١٢ واحد اسمه ويليام ستراتشي كتب إنهم عاشوا ٢٠ سنة مع قبيلة وبعدها هجم عليهم زعيم كبير ونجا حوالي ٧ بس ٤ رجالة وولدان وست مفيش حاجة مادية تأكد الكلام ده وفيه حاجة كمان الحكومة في إنجلترا بعد ما سمعت كلام القتل ده كتبت ورقة تعليمات لجيمستاون إنهم يسيبوا مكانهم ويروحوا منطقة تانية" |

## What this means

The titles are clean of both rules: TITLE_GAP 0, TITLE_END_UNMEASURED 0, TITLE_ANCHOR_FUNCTION 0,
TITLE_NOT_IN_SCRIPT 0, and 283 of 283 titles anchor on a measured content word. DUP_WORD's two
remaining cases are titles (b13, b27) and are PENDING_OWNER_APPROVAL.

Both lists here are element work. Snapping anchors and speaking every label are changes to what is
on screen and when, so they need the owner's go-ahead before they are made — they are not title
defects and they are not closed.

## The 22 anchor drifts snapped (owner approved, 2 Jan 2027)

Each element now enters on its measured word instead of a fraction of a second off it. The element's
duration is unchanged; only its start moved, and never by more than 1.0 s.

| block | element | word | anchor.at was | now |
|---|---|---|---|---|
| b01 | b01.mp | فاضي | 18.04 | 17.94 |
| b03 | b03.il | أغلبهم | 60.87 | 60.66 |
| b04 | b04.timeline1 | سنة | 106.09 | 105.76 |
| b05 | b05.cnt | وهو | 125.961 | 125.60 |
| b05 | b05.mp | الفكرة | 136.781 | 136.16 |
| b07 | b07.cnt | الرحلة | 185.911 | 185.30 |
| b09 | b09.il | وناس | 248.931 | 248.82 |
| b11 | b11.mp | سنة | 308.741 | 308.58 |
| b12 | b12.il | مركب | 331.381 | 331.18 |
| b14 | b14.il | طرف | 395.934 | 395.86 |
| b17 | b17.timeline1 | أكتوبر | 480.57 | 480.26 |
| b18 | b18.il | ولما | 516.112 | 515.56 |
| b20 | b20.il | القشور | 571.432 | 570.84 |
| b22 | b22.il | اللي | 639.412 | 639.20 |
| b22 | b22.cnt2021 | حملة | 630.11 | 630.04 |
| b23 | b23.il | طلّعوا | 666.172 | 665.72 |
| b25 | b25.cnt | تكون | 725.956 | 725.88 |
| b26 | b26.il | من | 751.086 | 751.02 |
| b27 | b27.il | جون | 780.956 | 780.46 |
| b28 | b28.il | سنة | 812.126 | 812.56 |
| b29 | b29.il | مفيش | 846.861 | 846.54 |
| b31 | b31.il | وبيجمع | 902.361 | 901.94 |

Three were **not** snapped because snapping would have been a move, not a correction:
b08.il (its word starts 0.93 s before the block does — the entry would go negative),
b28.table1 (2.17 s away), b30.il (9.94 s away: the word «وصلت» is only spoken at 872.12 s).
Together with b24.mp and b27.timeline1 they need individual diagnosis.

## The six that were not drifts — full status

| element | what was wrong | before | after | status |
|---|---|---|---|---|
| b06.il | entered 0.781 for a word at 0.74 | anchor.at 150.74 / in 0.781 | anchor.at 150.74 / in 0.74 | FIXED (not failing on 796a5ec) |
| b30.il | anchored on «وصلت», spoken once at 872.12 s, 9.94 s before the element | anchor «وصلت» at 882.061, in 12.061, out 28.42, duration 16.359 | anchor «وصلت» at 872.12, in 2.12, out 18.479, duration 16.359 | APPLIED as the owner directed |
| b08.il | its word starts 0.93 s before its block | b07 180–210, b08 210–240, b08.il in 0.771 | b07 180–209.84, b08 209.84–240, b08.il in 0.00 | APPLIED |
| b24.mp | entered 7.38 s before «عن» | in 0.4, out 29.91 | in 7.79, out 30.00 (clamped to the block end) | APPLIED |
| b27.timeline1 | anchored on «1608»; the word is spoken as «١٦٠٨» at 785.64 | in 0.96, out 21.9 | in 5.64, out 26.58 | APPLIED |
| b28.table1 | anchor 2.17 s off «رجالة» | in 0.27, out 29.0 | in 13.14, out 30.00 (clamped) | APPLIED |

b08 boundary proof: b07 now ends at 209.84 and b08 starts there, so the 0.16 s overlap is gone and no
new one is created; the film still ends at 920.8 s and the block order is unchanged (31 blocks, b01
first). No element gained or lost time outside its block.

## A consequence the owner has to decide

Moving b30.il onto «وصلت» at 872.12 s put the element's label «وصلت» on screen while the
owner-approved title «المجموعة وصلت هناك» shows the same word in gold: **DUP_WORD rose 2 → 3**, 4.28 s
together. Nothing was changed to hide it. The choice is the title's gold keyword («وصلت» → «المجموعة»)
or the element's label — both are approved design, so both need his word.

## Proof for the four, on the published commit

| element | commit | before | after | duration | origin |
|---|---|---|---|---|---|
| b08.il | 24701a9 | b07 180–210, b08 210–240, b08.il in 0.771 | b07 180–209.84, b08 209.84–240, b08.il in 0.00 | unchanged (28.40) | in 24701a9 |
| b24.mp | 24701a9 | in 0.4, out 29.91 | in 7.79 on «عن», out 30.00 (clamped) | 29.51 -> 22.21 on screen | in 24701a9 |
| b27.timeline1 | 24701a9 | in 0.96 on «1608» at 780.96 | in 5.64 on «١٦٠٨» at 785.64 | 20.94, unchanged | in 24701a9 |
| b28.table1 | 24701a9 | in 0.27, out 29.0 | in 13.14 on «رجالة» at 823.14, out 30.00 | 28.73 -> 16.86 | in 24701a9 |

b08 boundary: the film still ends at 920.8 s, there are still 31 blocks in the same order, and b07/b08
meet at 209.84 with no overlap. b24.mp and b28.table1 were clamped at their block end rather than given
time outside the block.

## The three DUP_WORD cases and where each came from

1. **b13** — title «وبالليل شافوا نور نار كبير» carries gold «نار» while the illustration on screen says
   «نار» (0.32 s together). Approved text on both sides; open by the owner's decision.
2. **b27** — title «مش من الخريطة» carries gold «الخريطة» while the timeline says «الخريطة» (0.90 s).
   Same: approved text, open by decision.
3. **b30** — created by moving b30.il onto «وصلت» at 872.12: the element's caption «وصلت» sat under the
   approved title «المجموعة وصلت هناك» whose gold is «وصلت» (4.28 s). The owner directed removing the
   element's duplicate caption and keeping its visual function; the caption is gone, the two gold
   circles remain, and the title is untouched. DUP_WORD is back to 2.

Frame evidence: before `/tmp/b30before/b30_875p5.png`, after `/tmp/b30after/b30_875p5.png` — same
moment, the caption under the title is gone and the title with its gold word and rule is unchanged.
Observation worth naming: the illustration's two circles are not visible in that frame either way, so
what the element contributes visually at 875.5 s is nothing but the caption that was removed.

## NO_VALUE — element-by-element review (read-only, nothing applied)

All 24 are element strings that appear neither in the block's script line nor in its spoken words. They
fall into four kinds, and only one kind looks invented.

### Place and proper names — 8 (documented history, on a map or a timeline)

| block | element | string |
|---|---|---|
| b01 | b01.mp | رونوك · كيب هاتيراس |
| b11 | b11.mp | لندن |
| b24 | b24.mp | رونوك · فرجينيا |
| b27 | b27.timeline1 | جيمستاون |
| b04 | b04.timeline1 | الأرمادا |
| b17 | b17.timeline1 | أكتوبر — جون وايت |

A map that cannot name the place it shows is not a map. These are the documented names of the places
and people the narration is about; the rule as written would forbid every label on every map.

### Dates and figures — 7

1584 · 1587 · 1588 · 1589 · 1590 (b04.timeline1) · 1607 (b27.timeline1) · «قبلها بـ3 سنين» (b04).

Same shape: a timeline's job is to put years on screen. The years are the historical record the episode
is built on, not claims invented for the frame.

### Table structure — 2

b28.table1: «الفئة» · «العدد». Column headers, not information.

### Narrative fragments that are not spoken — 7

b04: «الفكرة اتغيّرت» · «مفيش سفن» · «أسطول أكبر»
b17: «بعث يدوّر عليهم»
b28: «اللى نجوا» · «منهم رجالة» · «الباقى»

These are the ones that read as written-for-the-frame rather than drawn from the narration.

### What this needs from the owner

1. Whether the rule should exempt documented names, dates and table headers on maps, timelines and
   tables — or whether every one of those must also be spoken. That is a design decision, not a fix.
2. For the seven narrative fragments: whether each is spoken elsewhere in the episode (then it is a
   timing question) or is new wording (then it needs approval or removal).

Nothing in this section has been applied.

## NO_VALUE after the owner's decision (2 Jan 2027 02:03)

The fifteen documented names, dates and figures are exempt — through a list, not a category:
`projects/roanoke_v6/documented_labels.json` names each one with its kind and its source, and the gate
reads only that file. A label that is not in it, or is in it without a source, still fails (three tests
in elements_tests: documented passes, invented fails, source-less fails). **NO_VALUE 24 -> 9.**

The nine left, each with what the alignment says:

| block | string | spoken? | where | what it needs |
|---|---|---|---|---|
| b04 | الفكرة اتغيّرت | yes | 136.16 s (inside b05) | its element's entry, or the label, has to follow the words — a cross-block move, so a decision |
| b04 | مفيش سفن | yes | 310.58 s (inside b11) | same |
| b04 | أسطول أكبر | yes | 314.36 s (inside b11) | same |
| b17 | بعث يدوّر عليهم | partly | «يدوّر» 488.1 s, «عليهم» 488.3 s | the tokens carry it split; the label can be anchored there |
| b28 | اللى نجوا | no | — | not spoken anywhere: new wording or removal |
| b28 | منهم رجالة | no | — | not spoken anywhere: new wording or removal |
| b28 | الباقى | no | — | not spoken anywhere: new wording or removal |
| b28 | الفئة | no | — | a table column header; structural, not information |
| b28 | العدد | yes | 141.92 s (inside b03) | a table column header that is also spoken much earlier |

Three of the nine are spoken in a different block; two are spoken words used as a table header; four are
not spoken anywhere. Nothing has been moved or removed: the first three need the owner's word because
the fix is a cross-block move, and the four unspoken ones need either his wording or his permission to
remove them.

## The nine, decided and applied (owner, 2 Jan 2027 02:08)

| block | string | decision | what was done | commit |
|---|---|---|---|---|
| b04 | الفكرة اتغيّرت | delete from b04, do not move it automatically | the event at 1587 leaves b04.timeline1 | `7c9a78e` |
| b04 | مفيش سفن | same | the event at 1589 leaves | `7c9a78e` |
| b04 | أسطول أكبر | same | the event at 1590 leaves | `7c9a78e` |
| b17 | بعث يدوّر عليهم | link it to the words at 488.1 and 488.3, prove the sync, no screen time past them | the event names the three tokens (487.86 · 488.10 · 488.34) and the one rendering «بعث»→«بعت»; the element now leaves at 488.74 s instead of 491.29 s | `dd41cc5` |
| b28 | اللى نجوا | delete, no replacement wording | the cell is empty; the table keeps its two columns and three rows | `4895e38` |
| b28 | منهم رجالة | same | the cell is empty | `4895e38` |
| b28 | الباقى | same | the cell is empty | `4895e38` |
| b28 | الفئة | document it as a named exception, not a header category | `documented_labels.json` entry with the source that makes it a column heading | `9847165` |
| b28 | العدد | same | `documented_labels.json` entry with its source | `9847165` |

What was checked before deleting the b04 labels: each of the three words is already drawn in the block
that says it, as a title — «الفكرة اتغيّرت» (136.16 s, b05) is b05's title «الفكرة اتغيّرت المرة» at
136.78 s; «مفيش سفن» (310.58 s, b11) is b11's title «1589 مفيش سفن» at 309.88 s; «أسطول أكبر»
(314.36 s, b11) is b11's title «أسطول أكبر رايح» at 314.43 s. Nothing was moved, nothing was duplicated.

A timeline event needs `at` + `label` (`engine/elements.js`), so the b04 label cannot be dropped on its
own: the event goes with it, and 1587 · 1589 · 1590 leave that timeline. 1584, 1585 and 1588 stay.

**NO_VALUE 9 -> 0.** The gate now refuses an element that outlives the words a linked label is drawn
from (`SPOKEN_EXTENT`), and the elements_tests cases for this are: linked label passes, invented label
refused, renamed token refused, a time the alignment has no word at refused, a rendering that points at
an unrelated word refused, and an element that stays past its last word refused.

What the b28 table looks like now, stated plainly: the two headers are still there and the numbers the
narration gives are still there, but the column under «الفئة» is empty, because the three labels that
filled it were the ones deleted. Removing the column, or the three rows, would be a different structural
decision and has not been taken.

