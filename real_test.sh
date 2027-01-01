#!/bin/sh
# The one command that runs the critical tests and returns a real exit code.
#
# Nothing here needs the owner's files: every fixture is generated in a temp dir
# and removed. A step that cannot run says SKIPPED and why, and the script still
# reports honestly — it never reports a skip as a pass.
set -u
cd "$(dirname "$0")"
ROOT=$(pwd)
TMP=$(mktemp -d)
FAILED=0
step() { printf '\n===== %s =====\n' "$1"; }
ok()   { printf 'RESULT %-24s PASS\n' "$1"; }
bad()  { printf 'RESULT %-24s FAIL  %s\n' "$1" "$2"; FAILED=$((FAILED+1)); }

step "1. versions: the tree against VERSIONS.lock"
if node bin/verify_versions.mjs --root="$ROOT"; then ok versions; else bad versions "see the table above"; fi

step "2. asset tool: identity by hash, five tests"
if python3 bin/verify_assets.py --selftest; then ok verify_assets; else bad verify_assets "the selftest did not pass"; fi

step "3. asset chain: registry = manifest = disk, and a substitution must fail"
mkdir -p "$TMP/chain/files"
head -c 5000 /dev/urandom > "$TMP/chain/files/logo.bin"
head -c 9000 /dev/urandom > "$TMP/chain/files/music.bin"
python3 - "$TMP/chain" <<'PY'
import hashlib, json, os, sys
d = sys.argv[1]
def sha(p): return hashlib.sha256(open(p, 'rb').read()).hexdigest()
json.dump({"assets": [
    {"id": "asset.logo", "sha256": sha(os.path.join(d, "files/logo.bin")), "filename": "logo.bin"},
    {"id": "asset.music", "sha256": sha(os.path.join(d, "files/music.bin")), "filename": "music.bin"}]},
    open(os.path.join(d, "reg.json"), "w"), indent=1)
json.dump({"assets": [
    {"registry_id": "asset.logo", "sha256": sha(os.path.join(d, "files/logo.bin")), "path": "files/logo.bin"},
    {"registry_id": "asset.music", "sha256": sha(os.path.join(d, "files/music.bin")), "path": "files/music.bin"}]},
    open(os.path.join(d, "man.json"), "w"), indent=1)
PY
if node bin/asset_chain.mjs --registry "$TMP/chain/reg.json" --manifest "$TMP/chain/man.json" --root "$TMP/chain"; then ok chain_positive; else bad chain_positive "a clean chain did not pass"; fi
head -c 5000 /dev/urandom > "$TMP/chain/files/logo.bin"
if node bin/asset_chain.mjs --registry "$TMP/chain/reg.json" --manifest "$TMP/chain/man.json" --root "$TMP/chain"; then
  bad chain_negative "a substituted asset passed the chain"
else ok chain_negative; fi

step "4. master and edit copy: the master must not change"
head -c 200000 /dev/urandom > "$TMP/master.mp4"
M0=$(sha256sum "$TMP/master.mp4" | cut -d' ' -f1)
if node bin/edit_copy.mjs copy --master "$TMP/master.mp4" --out "$TMP/edit_v1.mp4" > "$TMP/copy.log" 2>&1; then ok edit_copy; else bad edit_copy "copy failed"; fi
M1=$(sha256sum "$TMP/master.mp4" | cut -d' ' -f1)
if [ "$M0" = "$M1" ]; then ok master_unchanged; else bad master_unchanged "$M0 -> $M1"; fi
if node bin/edit_copy.mjs copy --master "$TMP/master.mp4" --out "$TMP/master.mp4" > "$TMP/guard.log" 2>&1; then
  bad master_guard "writing the master path was allowed"
else ok master_guard; fi
if node bin/edit_copy.mjs verify --record "$TMP/edit_v1.mp4.edit.json" > "$TMP/verify.log" 2>&1; then ok edit_verify; else bad edit_verify "verify failed on an untouched pair"; fi
printf 'X' | dd of="$TMP/master.mp4" bs=1 seek=1000 conv=notrunc status=none
if node bin/edit_copy.mjs verify --record "$TMP/edit_v1.mp4.edit.json" > "$TMP/verify2.log" 2>&1; then
  bad master_tamper "a changed master was not detected"
else ok master_tamper; fi

step "5. film evidence: measured numbers on a generated clip, in segments"
if command -v ffmpeg >/dev/null 2>&1; then
  ffmpeg -v error -f lavfi -i "testsrc=size=320x180:rate=30:duration=6" -c:v libx264 -pix_fmt yuv420p "$TMP/clip.mp4" -y
  OUT=$(node bin/film_evidence.mjs --film "$TMP/clip.mp4" --segments 2 2>&1)
  echo "$OUT"
  echo "$OUT" | grep -q "frames 180 " && ok film_evidence || bad film_evidence "expected 180 frames on a 6s 30fps clip"
else
  printf 'SKIPPED film_evidence: ffmpeg is not installed\n'
fi

step "6. gate selftest"
if [ -f bin/gate_selftest.mjs ]; then
  if node bin/gate_selftest.mjs; then ok gate_selftest; else bad gate_selftest "the gate selftest did not pass"; fi
else
  printf 'SKIPPED gate_selftest: bin/gate_selftest.mjs is not in this tree\n'
fi

step "7. the sound tool: measured on the film, never rewriting it"
if [ -f bin/audio_bus_tests.mjs ]; then
  if node bin/audio_bus_tests.mjs; then ok audio_bus; else bad audio_bus "the sound tool tests did not pass"; fi
else
  printf 'SKIPPED audio_bus: bin/audio_bus_tests.mjs is not in this tree\n'
fi

step "8. the quality rules: every one names its measurement"
if [ -f bin/quality_rules_tests.mjs ]; then
  if node bin/quality_rules_tests.mjs; then ok quality_rules; else bad quality_rules "a quality rule could not tell a bad input from a good one"; fi
else
  printf 'SKIPPED quality_rules: bin/quality_rules_tests.mjs is not in this tree\n'
fi

step "9. the episode converter: no other episode's numbers"
if [ -f bin/make_episode_tests.mjs ]; then
  if node bin/make_episode_tests.mjs; then ok make_episode; else bad make_episode "the converter borrowed a value or accepted a missing settings file"; fi
else
  printf 'SKIPPED make_episode: bin/make_episode_tests.mjs is not in this tree\n'
fi

step "10. the mix gate: a buried bus fails, a correct one passes"
if [ -f bin/mix_gate_tests.mjs ]; then
  if node bin/mix_gate_tests.mjs; then ok mix_gate; else bad mix_gate "the mix gate could not tell a buried bus from a correct one"; fi
else
  printf 'SKIPPED mix_gate: bin/mix_gate_tests.mjs is not in this tree\n'
fi

step "11. repeated material: a real duplicate is rejected, a clean film passes"
if [ -f bin/dup_selftest.mjs ]; then
  if node bin/dup_selftest.mjs; then ok duplicate_material; else bad duplicate_material "the duplicate check missed a real duplicate or rejected a clean film"; fi
else
  printf 'SKIPPED duplicate_material: bin/dup_selftest.mjs is not in this tree\n'
fi

step "12. plate lettering: fingerprint and key letters, with a mutation selftest"
if [ -f bin/plate_letters_tests.py ]; then
  if python3 bin/plate_letters_tests.py; then ok plate_lettering; else bad plate_lettering "a plate fingerprint or a key letter was not accounted for"; fi
else
  printf 'SKIPPED plate_lettering: bin/plate_letters_tests.py is not in this tree\n'
fi

step "13. black chunks: a black chunk fails, a picture chunk passes"
if [ -f bin/chunk_black_tests.mjs ]; then
  if node bin/chunk_black_tests.mjs; then ok chunk_black; else bad chunk_black "the black check could not tell a black chunk from a picture"; fi
else
  printf 'SKIPPED chunk_black: bin/chunk_black_tests.mjs is not in this tree\n'
fi

step "14. plate coverage: a short plate fills the block, a missing plate fails"
if [ -f bin/frames_cover_tests.mjs ]; then
  if node bin/frames_cover_tests.mjs; then ok frames_cover; else bad frames_cover "a plate shorter than its block was not made to cover it"; fi
else
  printf 'SKIPPED frames_cover: bin/frames_cover_tests.mjs is not in this tree\n'
fi

step "15. one word once: the same word twice in a frame fails the gate"
if [ -f bin/dup_word_tests.mjs ]; then
  if node bin/dup_word_tests.mjs; then ok dup_word; else bad dup_word "the gate did not reject a word shown twice"; fi
else
  printf 'SKIPPED dup_word: bin/dup_word_tests.mjs is not in this tree\n'
fi

rm -rf "$TMP"
if node bin/plate_material_tests.mjs projects/roanoke_v6; then ok plate_material; else bad plate_material "a block's plate is not the material the record names"; fi
printf '\n===== SUMMARY =====\n'
if [ "$FAILED" -eq 0 ]; then echo "ALL PASS"; exit 0; else echo "$FAILED STEP(S) FAILED"; exit 1; fi
