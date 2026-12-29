#!/bin/sh
# Keep the render alive inside one session, and start it at the frontier.
#
# Two facts shape this loop:
#   1. the box is restarted under us every few minutes, which kills the render
#      mid chunk; each chunk is length-checked, so a restart resumes cleanly;
#   2. a plain run walks every block from b01 before reaching new work, and that
#      walk costs more than a short session lasts — so the loop names only the
#      blocks that still need chunks, with --blocks=, and the walk disappears.
#
#   sh bin/render_supervisor.sh [maxAttempts]
cd /workspace/forkwork/basira || exit 2
LOG="${LOG:-/workspace/build_roanoke8.log}"
MAX="${1:-200}"
remaining() {
  python3 - <<'PY'
import json, math, os
d = json.load(open("/tmp/roanoke_new/episode.json"))
cs = d.get("chunkSeconds", 10)
have = {}
try:
    for f in os.listdir("/tmp/roanoke_new/out/chunks"):
        if f.endswith(".part.mp4"):
            continue
        have[f.split("_")[0]] = have.get(f.split("_")[0], 0) + 1
except FileNotFoundError:
    pass
need = [b["id"] for b in d.get("blocks", [])
        if have.get(b["id"], 0) < math.ceil(b["seconds"] / cs)]
print(",".join(need))
PY
}
n=0
while [ "$n" -lt "$MAX" ]; do
  n=$((n + 1))
  LEFT=$(remaining)
  if [ -z "$LEFT" ]; then
    echo "[supervisor] $(date -Is) every chunk is on disk" >> "$LOG"
    node bin/basira_v2.mjs /tmp/roanoke_new --only=blocks >> "$LOG" 2>&1
    echo "[supervisor] $(date -Is) blocks stage exited $?" >> "$LOG"
    break
  fi
  # One block per process. This box has 1 GB of memory and the renderer holds
  # 1080p frames while it works; a long run peaks until the kernel kills it. A
  # process per block releases the heap between blocks, and the frontier moves
  # one block at a time instead of never.
  ONE=$(echo "$LEFT" | cut -d, -f1)
  echo "[supervisor] $(date -Is) attempt $n · next block: $ONE · left: $LEFT" >> "$LOG"
  node bin/basira_v2.mjs /tmp/roanoke_new --only=render --blocks="$ONE" >> "$LOG" 2>&1
  echo "[supervisor] $(date -Is) exited $? · left now: $(remaining)" >> "$LOG"
  sleep 3
done
echo "[supervisor] $(date -Is) stopped after $n attempts" >> "$LOG"
