#!/bin/sh
# Check the environment this system needs. It checks; it does not install.
#
#   sh scripts/install.sh
#
# Every requirement below is also listed in README.md § Requirements, and
# bin/install_check_tests.mjs runs this script in a sandbox with one requirement
# removed at a time: a requirement that stops being checked fails that test. A
# missing requirement is named, the script exits 1, and the last line says the
# environment was checked, not prepared — nothing is downloaded or changed here.

root=$(cd "${0%/*}/.." && pwd)
checked=0
nfail=0
missing=""

ok() { checked=$((checked + 1)); echo "ok      $1 — $2"; }
miss() { checked=$((checked + 1)); nfail=$((nfail + 1)); missing="$missing $1"; echo "MISSING $1 — $2"; }

# 1. node 22 or newer — the gate and every tool in bin/ run on it
node_ok=0
if command -v node >/dev/null 2>&1; then
  nodev=$(node -p 'process.versions.node' 2>/dev/null)
  if node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' 2>/dev/null; then
    node_ok=1
    ok node "v$nodev (22 or newer required)"
  else
    miss node "v$nodev is older than 22"
  fi
else
  miss node "not on PATH (22 or newer required)"
fi

# 2. ffmpeg — measures and encodes the film
if command -v ffmpeg >/dev/null 2>&1; then
  ok ffmpeg "$(command -v ffmpeg)"
else
  miss ffmpeg "not on PATH"
fi

# 3. ffprobe — reads the film's own numbers
if command -v ffprobe >/dev/null 2>&1; then
  ok ffprobe "$(command -v ffprobe)"
else
  miss ffprobe "not on PATH"
fi

# 4. libx264 inside that ffmpeg — the encoder the film is built with
if command -v ffmpeg >/dev/null 2>&1; then
  case "$(ffmpeg -hide_banner -encoders 2>/dev/null)" in
    *libx264*) ok libx264 "ffmpeg lists the libx264 encoder" ;;
    *) miss libx264 "ffmpeg has no libx264 encoder, so the film cannot be encoded" ;;
  esac
else
  miss libx264 "cannot be checked: ffmpeg is not on PATH"
fi

# 5. python3 3.8 or newer — bin/verify_assets.py, standard library only
if command -v python3 >/dev/null 2>&1; then
  pyv=$(python3 -c 'import sys;print("%d.%d.%d"%sys.version_info[:3])' 2>/dev/null)
  if python3 -c 'import sys;sys.exit(0 if sys.version_info[:2] >= (3,8) else 1)' 2>/dev/null; then
    ok python3 "$pyv (3.8 or newer required)"
  else
    miss python3 "$pyv is older than 3.8"
  fi
else
  miss python3 "not on PATH (3.8 or newer required)"
fi

# 6. playwright-core and a chromium binary — the render and the title layer.
#    bin/env_probe.mjs reads the same settings engine/browser.mjs reads, so this
#    check and the renderer cannot mean different things by "Playwright Chromium".
if [ "$node_ok" -eq 1 ]; then
  probe=$(node "$root/bin/env_probe.mjs" playwright --root "$root" 2>&1)
  case "$probe" in
    OK\ *) ok playwright "${probe#OK }" ;;
    MISSING\ *) miss playwright "${probe#MISSING }" ;;
    *) miss playwright "probe failed: $probe" ;;
  esac
else
  miss playwright "cannot be checked: node 22 or newer is required to probe it"
fi

# 7. the constitution the gate reads
if [ -f "$root/config/constitution.json" ]; then
  ok constitution "config/constitution.json present"
else
  miss constitution "config/constitution.json is missing"
fi

# 8. the asset registry every build is checked against
if [ -f "$root/registry/ASSET_REGISTRY.json" ]; then
  ok registry "registry/ASSET_REGISTRY.json present"
else
  miss registry "registry/ASSET_REGISTRY.json is missing"
fi

# 9. the operating protocol loads — docs/OPERATING_PROTOCOL.md through the files a
#    session opens (AGENTS.md, CLAUDE.md, .cursor/rules/operating-protocol.mdc)
if [ "$node_ok" -eq 1 ]; then
  if node "$root/bin/protocol_boot.mjs" >/dev/null 2>&1; then
    ok protocol "docs/OPERATING_PROTOCOL.md loaded (node bin/protocol_boot.mjs)"
  else
    miss protocol "does not load — node bin/protocol_boot.mjs names the reason"
  fi
else
  miss protocol "cannot be checked: node 22 or newer is required to load it"
fi

echo ""
if [ "$nfail" -eq 0 ]; then
  echo "CHECKED $checked/$checked requirements — every requirement is present."
  echo "This run only checked the environment: nothing was installed, downloaded or changed."
  exit 0
fi
echo "CHECKED $((checked - nfail))/$checked requirements — missing:$missing"
echo "This run only checked the environment: nothing was installed, downloaded or changed."
exit 1
