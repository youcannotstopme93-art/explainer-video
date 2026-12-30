#!/bin/sh
# One command: render and gate an episode directory.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
node "$here/bin/basira_v2.mjs" "$@"
