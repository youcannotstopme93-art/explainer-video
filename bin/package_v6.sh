#!/usr/bin/env bash
# V6 delivery package: the code the film was built from, the film, the proof, the manifest.
#   bin/package_v6.sh [--out OUT.zip] [--work WORKDIR]   (paths are relative; no machine path is baked in)
set -euo pipefail
OUT=${OUT:-V6_PACKAGE.zip}   # relative: a system may not carry one machine's paths
WORK=${WORK:-../workdir}
REPO=$(cd "$(dirname "$0")/.." && pwd)
while [ $# -gt 0 ]; do
  case "$1" in
    --out) OUT=$2; shift 2;;
    --work) WORK=$2; shift 2;;
    *) echo "unknown argument $1" >&2; exit 2;;
  esac
done
FILM=$WORK/out/episode.mp4
[ -f "$FILM" ] || { echo "no film at $FILM" >&2; exit 2; }

STAGE=$(mktemp -d)
PKG=$STAGE/V6_PACKAGE
mkdir -p "$PKG"/{src,film,proof,logs}

# 1. the code as committed: project, system, tests, gates, tools
git -C "$REPO" archive --format=tar HEAD | tar -x -C "$PKG/src"
git -C "$REPO" log -1 --format='commit %H%nAuthor: %an <%ae>%nDate: %ad%n%n%s%n%n%b' > "$PKG/GIT_COMMIT.txt"
git -C "$REPO" log -20 --format='%h %ad %s' --date=iso >> "$PKG/GIT_COMMIT.txt"

# 2. the film, and nothing else that could be mistaken for it
cp "$FILM" "$PKG/film/episode.mp4"
( cd "$PKG/film" && sha256sum episode.mp4 > episode.mp4.sha256 )
ffprobe -v error -count_frames -show_entries format=duration,size,bit_rate -show_entries stream=index,codec_type,codec_name,width,height,r_frame_rate,nb_read_frames,sample_rate,channels,bit_rate -of json "$FILM" > "$PKG/film/ffprobe.json"

# 3. the proof: gate items, motion table, selftest, logs
for f in gate_report.json gate_items.json gate_selftest.json gate_history.json gate_audit.jsonl; do
  [ -f "$WORK/out/$f" ] && cp "$WORK/out/$f" "$PKG/proof/$f" || true
done
[ -f "$WORK/out/motion_check.json" ] && cp "$WORK/out/motion_check.json" "$PKG/proof/motion_check.json" || true
for f in "$WORK"/out/logs/*.log; do [ -f "$f" ] && cp "$f" "$PKG/logs/" || true; done

# 4. manifest: every file with its size and hash
( cd "$PKG" && find . -type f ! -name MANIFEST.tsv -printf '%p\t%s\t' -exec sha256sum {} \; \
  | awk -F'\t' '{split($3,a," "); print $1"\t"$2"\t"a[1]}' | sort > MANIFEST.tsv )

# 5. a V5 file in this package is a delivery error, not a footnote
if find "$PKG" -iname '*roanoke2_final*' -o -iname '*V5*' -o -iname '*_v5*' | grep -q .; then
  echo "REFUSED: a V5 artefact is inside the V6 package" >&2; exit 3
fi

rm -f "$OUT"
( cd "$STAGE" && zip -qr -1 "$OUT" V6_PACKAGE )
echo "package: $OUT"
echo "files: $(wc -l < "$PKG/MANIFEST.tsv")"
sha256sum "$OUT"
rm -rf "$STAGE"
