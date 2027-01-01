#!/bin/sh
# The three deliberate failures, made from the delivered film.
# Each copy breaks exactly one thing; the point is to see whether
# bin/delivery_checks.mjs refuses it, and which item refuses it.
set -e
SRC=/tmp/v6f/out/episode_subscribe.mp4
OUT=/tmp/dc
mkdir -p "$OUT"
# A — wrong size: 1920x1080 -> 1280x720, same length, same rate, same audio
ffmpeg -v error -y -i "$SRC" -vf scale=1280:720 -c:v libx264 -preset ultrafast -crf 32 -c:a copy "$OUT/caseA_720p.mp4"
# B — wrong length: cut at 900 s with the streams copied
ffmpeg -v error -y -i "$SRC" -t 900 -c copy "$OUT/caseB_short.mp4"
# C — wrong level: video untouched, audio raised 8 dB (true peak far over -1.5)
ffmpeg -v error -y -i "$SRC" -c:v copy -c:a aac -b:a 192k -af volume=8dB "$OUT/caseC_loud.mp4"
sha256sum "$OUT/caseA_720p.mp4" "$OUT/caseB_short.mp4" "$OUT/caseC_loud.mp4" "$SRC"
