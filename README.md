# Basira — the production system

One command runs the cycle; every stage refuses rather than warns.

```
npm install          # playwright-core, nothing else
npm run check        # every test file, the guards, real_test.sh, and the python selftests
npm run produce      # verify → selftest → episode → frames → render → measure → elements → mix → encode → assemble → gate → delivery
```

`node bin/produce.mjs <episodeDir>` is the entrypoint. `--from=<stage>` resumes at a
stage and still runs the version check; an unknown flag is refused.

## Requirements

| need | why | how |
| --- | --- | --- |
| Node 22 | everything | — |
| `ffmpeg` + `ffprobe` on PATH | every frame, every measurement | `apt-get install ffmpeg` |
| `libx264` in that ffmpeg | every encoded chunk and the film | `ffmpeg -encoders \| grep libx264` |
| Playwright Chromium (`playwright-core`) | the frames are drawn in a real browser | `npm i playwright-core` then `npx playwright-core install chromium`, or a system Chrome |
| Python 3 | the asset selftest and the plate-lettering test | — |

`config.json` names where the browser lives:

```json
{ "playwrightPath": "/absolute/path/to/node_modules", "chromePath": "/usr/bin/google-chrome" }
```

`playwrightPath` is the folder that **contains** `playwright-core`, not the package
itself. If it is wrong, the render stage fails with a browser error and nothing else
runs — that is the intended behaviour, not a crash to work around.

## An episode is a folder

```
projects/<id>/
  episode.json            the blocks, titles, materials, the pinned alignment
  episode_settings.json   the episode's own numbers (id, frame size, end card, bitrate, file name)
  sfx-cues.json           the episode's own cue sheet
  raw/                    the episode's raw inputs
  out/                    everything the build produces (never hand-edited)
```

`node bin/make_episode.mjs <desc.json> <titles.json> <outDir> --settings=<settings.json>`
builds `episode.json` from a descriptor. It refuses a descriptor with no words
alignment, an alignment whose hash is not the one the descriptor names, or a
settings file missing any of the numbers above — because a default in any of those
is another episode's value.

## Evidence

- Every measurement on disk is sealed to the film and to the code that measured it;
  an unsealed or edited cache is refused and the gate measures again.
- The gate never takes a verdict from a journal. A journal is a historical record;
  only an explicit development resume reads one.
- The delivery lock is written only for a film a gate report passed, by hash.
- Before any file under `out/` is deleted or overwritten, copy the evidence:
  `node bin/forensic_snapshot.mjs <outDir>` writes a sha256 manifest and verifies it.

## Clean-room

`projects/_cleanroom` is a project made from raw ffmpeg inputs with no Roanoke
material. `npm run cleanroom` runs it through the same cycle; its README records the
exact inputs, hashes and results.
