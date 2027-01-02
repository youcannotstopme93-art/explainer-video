# Clean-room project — proof the system is a system, not one episode's script

Every input here was made with ffmpeg for this fixture. No Roanoke material, no
Roanoke path, no Roanoke cue sheet, no Roanoke settings. The end card is the
system's own registered card, reached by a relative path.

## Inputs (raw)

| file | sha256 | what it is |
| --- | --- | --- |
| `raw/plate.mp4` | 5459fc85038fd3fe09bb970b621d51ddbefd2ea5b46bc97106958cdad567268f | 1920x1080, 30 fps, 8.000 s, a gold box crossing a dark field |
| `raw/vo.wav` | d97afd54fc364c9b2a46642ee605852e1fee1dc5bf1b180f16233dceeb7046f3 | 8.000 s, 48 kHz, a 180 Hz tone at −14 dB |
| `raw/words.json` | three tokens at 0.6 / 2.4 / 4.2 s, all verified | the alignment the titles are placed on |
| `raw/titles.json` | two titles on block `c01` | 0.6–3.4 s and 4.2–6.0 s |
| `raw/desc.json` | — | the converter's descriptor: plate, hash, audio, alignment |
| `sfx-cues.json` | two cues at 1.0 and 4.5 s, `click_01.mp3` | the episode's own cue sheet |
| `episode_settings.json` | — | the episode's own numbers (id, frame size, end card, bitrate, file name) |

## How it was built

```
node bin/make_episode.mjs projects/_cleanroom/raw/desc.json \
  projects/_cleanroom/raw/titles.json projects/_cleanroom \
  --settings=projects/_cleanroom/episode_settings.json
node bin/basira_v2.mjs projects/_cleanroom --only=frames
node bin/basira_v2.mjs projects/_cleanroom --only=render
node bin/basira_v2.mjs projects/_cleanroom --only=mix
node bin/basira_v2.mjs projects/_cleanroom --only=encode
node bin/basira_v2.mjs projects/_cleanroom --only=gate
```

## Result

The converter produced a complete episode (1 block, 2 titles, materials, pinned
alignment). The system took it through preflight, frames, render, mix and encode:
`out/cleanroom.mp4`, 11.000 s (8 s block + 3 s end card), 1920x1080, sha256
`6fdcb916f86744ef5912a907482ea17dbd4b9c0c05f65837ee3276ca2437bce0`.

The gate reached a full verdict on the earlier encode (sha `4109c94e…`) and
returned **FAIL**, which is the correct answer for a deliberately minimal
fixture: 68 rules judged — 32 mandatory PASS, 28 mandatory FAIL, 14 UNVERIFIED,
12 quality MEASURED, 4 quality FAIL, 8 human PENDING_REVIEW. The FAILs are the
rules a real episode must satisfy and this fixture does not (logo in the film, the
subscribe button, music, an approved shot list, proof of two prior runs, and the
rest). The item table is `out/gate_items.json`.

The current encode (`6fdcb916…`) has not had its own gate run yet; its verdict is
pending, not claimed.

## What this fixture already found

- The mix stage recorded no `out/audio_report.json` when it failed on a borrowed
  cue sheet, and the audio bus then reported "the measurement could not run".
- The SFX cue sheet defaulted to the system's Roanoke-approved sheet for any
  project that had none. That is episode material leaking into the system; the
  episode's own sheet now wins, and a project with no sheet must declare
  `sfxCues: "system"` to borrow it.
