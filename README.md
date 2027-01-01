# Basira explainer video system

The gate is the contract: a film is approved only when every rule in
`config/constitution.json` returns its required result on that film, measured on
the film's own bytes. Nothing is estimated from a duration or read from a manifest.

## What is here

| path | what it is |
|---|---|
| `engine/` | the drawing layer: `block.html`, templates, motion, the glyph page |
| `bin/basira_v2.mjs` | the runner: frames, render, mix, encode, assemble, gate |
| `bin/audio_bus.mjs` | the sound tool: narrator and SFX bus measured on the film, bus adjusted, re-measured, before/after report |
| `bin/constitution_v2.mjs` | the 65 rules and their checks, plus the journalled gate |
| `bin/titlecheck.mjs` | titles measured on the film against the engine's own layer |
| `bin/edit_copy.mjs` | the approved master and the edit layer around it |
| `bin/film_evidence.mjs` | the film's own numbers (frames, duration, size), in pieces |
| `bin/verify_assets.py` | asset identity by hash, with a selftest that must reject |
| `config/constitution.json` | the constitution the gate reads |
| `gov/title_spec-f79bbef7.json` | the title specification (the registry names it `gov.title_spec`) |
| `registry/ASSET_REGISTRY.json` | every approved asset by id and full sha256 |
| `registry/MANIFEST_INPUTS.json` | the governing inputs and their hashes |
| `assets/` | fonts, reference frames, the logo, the subscribe button |
| `docs/OPERATING_PROTOCOL.md` | the operating protocol: roles, what counts as a source, what a claim needs. `AGENTS.md`, `CLAUDE.md` and `.cursor/rules/operating-protocol.mdc` are generated from it |
| `bin/protocol_boot.mjs` | session start: loads the protocol and fails if a loaded copy is stale |
| `bin/protocol_audit.mjs` | lints a report: a claim with no command, exit code or source fails |

## Requirements

- Node 22 or newer. Running the gate needs no npm packages.
- ffmpeg and ffprobe on PATH, built with libx264.
- Playwright Chromium for rendering and the title layer: `playwright-core` resolved from
  `PLAYWRIGHT_PATH` or `config.json` `playwrightPath`, and a browser binary from
  `CHROME_PATH` or `config.json` `chromePath` when it is set, otherwise Playwright's own
  Chromium — the same two settings `engine/browser.mjs` reads.
- Python 3.8 or newer, standard library only, for `bin/verify_assets.py`.

`scripts/install.sh` checks every one of these and names the one that is missing. It
checks and does not install: nothing is downloaded or changed, and a missing requirement
exits 1 instead of being reported as ready. `bin/install_check_tests.mjs` removes each
requirement in turn and fails if the removal goes unnoticed.

## Run

```sh
scripts/install.sh                              # check the environment, then load the protocol
python3 bin/verify_assets.py --selftest         # the asset tool must reject tampering
node bin/basira_v2.mjs <episodeDir>             # render, mix, encode, assemble, gate
node bin/basira_v2.mjs <episodeDir> --gate-only # gate an already rendered film
```

A gate run writes one line per rule to `out/gate_pass1.jsonl` the moment that
verdict exists, and `out/gate_pass1.state.json` names the last rule examined. A run
cut short resumes at that rule instead of starting over. The film's own numbers
live in `out/film_evidence/<film-sha>.json`: measured once, keyed by the film's
sha256, so they can never describe a different film.

## The master and the edit layer

The approved master is closed. `bin/edit_copy.mjs` copies it to a new path, records
`parent_sha256` and the copy's own hash, marks the copy `"kind":"edit"` and
`"approved":false`, and refuses to write the master's own path.

```sh
node bin/edit_copy.mjs guard  --master out/episode.mp4
node bin/edit_copy.mjs copy   --master out/episode.mp4 --out out/episode_edit_v1.mp4
node bin/edit_copy.mjs verify --record out/episode_edit_v1.mp4.edit.json
```

## Versions

Every change to the engine, the constitution or a tool ships as a new file with its
own hash; the previous version is kept. `docs/RELEASE.json` lists what this release
contains and the full sha256 of each file.
