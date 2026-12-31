# Decisions locked

Generated 2026-12-29T05:06:17.600158Z. Every decision carries its source and the sha256 of the file it governs.

## D01_TITLE_SHAPE — superseded by D15_TITLE_GOLD_ONLY (2026-12-31)
A title block is: gold rule on top, white line above, gold word below. The owner approved the shape from the six b01 frames below, and their measured values are the reference: rule 2 px thick at y 812-813, rule width 262-288 px, white ink 71-95 px tall, gold ink 24-34 px tall, white-to-gold gap 28-36 px, block bottom fixed at y 975.

- superseded: D15_TITLE_GOLD_ONLY (2026-12-31) — the owner cancelled the white line permanently: a title is gold only, with no white ink anywhere. The record stays here unchanged.
- source: owner via main, 2026-12-29 07:05 (frame approval) + the six frames listed in reference_frames
- date: 2026-12-29
- governs: engine/block.html
- sha256: `0256328f1164ecd045ddd38c966f2727a9158ea790b03e40b36d5e49565656f1`

## D02_SFX_LEVELS — approved
Five sound levels, taken by kind and never typed by hand: impact -10, opening_hit -14, riser -18, whoosh -22, ui -24 dB. No cue above -10 dB. The sixth level, ambience -26 dB, is excluded and must not come back.

- source: owner via main, 2026-12-29 07:00
- date: 2026-12-29
- governs: bin/mix.mjs (LEVELS)
- sha256: `9c84df9a1eea44e231a30ab1bf55998c3e9e880011149f7047d48a259a9028b1`

## D03_LOUDNESS — approved
Music sits 19 dB under the narrator. The master is -16 LUFS integrated with true peak -1.5 dBFS.

- source: config/constitution.json rules MUSIC_MINUS_19DB, MASTER_LUFS, TRUE_PEAK
- date: 2026-12-26
- governs: config/constitution.json
- sha256: `5f10e219477e81038e5a0210bb370a122600d65a31ba8571316912727fb5de3f`

## D04_MUSIC_MINUS_19DB_NOT_APPLICABLE — not_applicable
MUSIC_MINUS_19DB is NOT_APPLICABLE for the Roanoke episode only, because the narrator and the music are one baked stream (public/music.mp3, 920.800 s) and no separate music stem exists. It is never reported as PASS. For any episode with a separate music stem the rule is mandatory.

- source: owner via main, 2026-12-29 07:00
- date: 2026-12-29
- governs: the delivery report for roanoke_episode
- sha256: `3a8b2d38fedb1a3500ba12a8775c78b8f51e00d6d15a8ed57fcda1b014d1c214`

## D05_SFX_LIBRARY — approved
The sound library is 18 Mixkit files with a manifest and licences. It is not re-created, re-downloaded or redesigned.

- source: assets/sfx/manifest.json
- date: 2026-12-26
- governs: assets/sfx/
- sha256: `60ae52b4788f47bed3a8678451ea82f98eb9682f56c38e4052150ca6d32da7a1`

## D06_VOICE — approved
The narration voice is Aoede and is locked. No other voice is used for this episode.

- source: episode.json materials + the approved audio material
- date: 2026-12-26
- governs: the narration
- sha256: `3a8b2d38fedb1a3500ba12a8775c78b8f51e00d6d15a8ed57fcda1b014d1c214`

## D07_MASTER_LOCKED — approved
The master is locked: out/episode.mp4 and episode.json are read-only. An edit is a new file derived from the master, carrying parent_sha256 and approved:false until the owner approves it.

- source: out/VERSIONS.lock + MANIFEST.sha256
- date: 2026-12-26
- governs: out/episode.mp4, episode.json
- sha256: `3b9789afa75ddda4c8364c97c9704523c7c6090a29cb693bdeeecdf9e6624cdb`

## D08_GATE_NEVER_WEAKENED — approved
No gate rule is weakened, no tolerance widened, no test removed. A rule that cannot fail is not a rule.

- source: config/constitution.json
- date: 2026-12-26
- governs: bin/constitution_v2.mjs, config/constitution.json
- sha256: `5f10e219477e81038e5a0210bb370a122600d65a31ba8571316912727fb5de3f`

## D09_IDENTITY_IS_THE_HASH — approved
A file is identified by its sha256, never by its name. Every approval in this file names a hash.

- source: owner via main, 2026-12-29
- date: 2026-12-29
- governs: every file in the project
- sha256: `—`

## D10_PER_LINE_SPLIT — rejected
A per-line entry split for the title block is not approved. The candidate file stays on disk as pending and is never rendered.

- source: owner via main, 2026-12-29 07:01
- date: 2026-12-29
- governs: engine/block.html.perline_758a6a53.pending
- sha256: `758a6a530d664312e71684ea63b5208b5c04d1c73eedc53933710f4ccc73b8a2`

## D11_DELIVERY_ROUTE — approved
Delivery is the fork youcannotstopme93-art/explainer-video, branch basira-system, at the last pushed commit below.

- source: owner via main, 2026-12-29
- date: 2026-12-29
- governs: the git remote
- sha256: `cd3a18aa53941a3d82a0a29aba23b3106a3357b8`

## Reference frames (the approved title shape)

- B01_TITLE_t01_18August_1.50.png · 90ef5a6f149d90f748c1f7c27791b0174e3390480f53326a1ca47e83b372485a
- B01_TITLE_t02_laqa_7.50.png · d1d3e796fb55fcf546e95c7ea7aba57ba6cec432305c2649149320d72582febd
- B01_TITLE_t03_alkhashab_10.60.png · 55d512c5439bd4170a40df31819b77e51eff4bb8a4fb6e13dca521c15f60f09d
- B01_TITLE_t04_soor_13.00.png · 8c2c16d8576aad6536bf1d31d0f9233d01511148ebfdcd7039ffadce2baa5749
- B01_TITLE_t05_almakan_15.50.png · 4a1e4b7069edaff303a5e1a93051e5492e8fbf75cf14fd800f42a7f2ae34b7f8
- B01_TITLE_t06_kalima_23.98.png · 0a634300d956c5febd49bdc6423d33c8b40f0ad9d488cb865c49275dd57922f7

## D15_TITLE_GOLD_ONLY — approved
A title is gold and nothing else. The white line above the gold word is cancelled permanently — no white ink appears anywhere in a title, and the white-over-gold shape of D01 is retired. The gold rule stays, the type is larger and heavier so it reads on a phone, and the distribution across the screen is tuned for balance. There is no fixed minimum and no fixed maximum number of titles per block: the count comes from the content, with enough titles to keep the screen carrying useful visual information and no unjustified gap.

- source: owner via main, 2026-12-31 06:02 — «العنوان ذهبى بس من غير أى سطر أبيض. ده بيلغى قرار «الأبيض فوق والذهبى تحت» نهائيًا. تكبير الخط وتحسين وضوحه ووزنه وتوزيعه»
- date: 2026-12-31
- governs: engine/block.html (title shape), bin/title_policy.mjs (count and spacing), engine/title_rules.js
- supersedes: D01_TITLE_SHAPE

## Superseded

- sfx-cues.superseded.json · c5126cb92eff0b3660b778c67673c1279c5f1d7cc760af703815e3ed4ec0b59d · replaced by sfx-cues.json (ce795c9c845c9e13a749ddc767f785baaddae4453c1e45f1d90aba46353460bf)
- D01_TITLE_SHAPE · replaced by D15_TITLE_GOLD_ONLY · why: the owner cancelled the white line permanently — a title is gold only, with no white ink anywhere
