#!/bin/sh
# One command: measure, gate, then render an episode directory.
#
# The order is the point. measure_build declares what will be drawn (element
# rects, title line boxes, the plate's shot list); elements_gate refuses the
# four rejects; only then does a frame get spent. The gate used to run at import
# time only, so a build could render past a reject.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
ep=${1:?usage: scripts/run.sh <episodeDir> [--only=…]}
shift
# The version lock runs first and stops the build dead: a build whose code is not
# the reviewed code must not spend a single frame. verify_versions exits non-zero
# on REFUSED, and `set -e` turns that into a stop before measure_build runs.
node "$here/bin/verify_versions.mjs"
node "$here/bin/measure_build.mjs" "$ep"
node "$here/bin/elements_gate.mjs" "$ep" --json
node "$here/bin/basira_v2.mjs" "$ep" "$@"
