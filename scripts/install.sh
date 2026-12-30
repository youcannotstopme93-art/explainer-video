#!/bin/sh
# Check the environment. Nothing is installed silently.
fail=0
need() { if command -v "$1" >/dev/null 2>&1; then echo "ok   $1"; else echo "MISSING $1 — $2"; fail=1; fi; }
need node "Node 22+ is required to run the gate"
need ffmpeg "ffmpeg is required to measure and encode the film"
need ffprobe "ffprobe is required to read the film's own numbers"
node -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)' 2>/dev/null && echo "ok   node >= 22" || { echo "MISSING node 22 or newer"; fail=1; }
[ -f "$(dirname "$0")/../config/constitution.json" ] && echo "ok   constitution present" || { echo "MISSING config/constitution.json"; fail=1; }
[ -f "$(dirname "$0")/../registry/ASSET_REGISTRY.json" ] && echo "ok   asset registry present" || { echo "MISSING registry/ASSET_REGISTRY.json"; fail=1; }
exit $fail
