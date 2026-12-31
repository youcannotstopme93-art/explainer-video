#!/usr/bin/env python3
"""title_ink_probe — does a declared title actually appear on the film?

    python3 tools/title_ink_probe.py <episode.json> <film.mp4> [--fps 4] [--confirm-fps 10]

Every title in the episode carries a block-local `in`/`out`. The film position is
the block's `audioStart` plus that window. For each window the probe counts title
ink — near-white type and the gold second line — in the lower third of the frame,
compares it with the film's own median (the baseline with no type), and then
re-examines every window that came back empty at a higher frame rate.

The point is that a declared title is not a drawn title: on V5, 16 of 161 declared
titles carried no ink at all in their own window, 15 of them after the fourth
minute. A design count cannot show that; only the picture can.
"""
import json
import statistics
import subprocess
import sys

W, H = 480, 270
FRAME = W * H * 3


def _ink(buf, y0):
    n = 0
    for y in range(y0, H, 2):
        base = y * W * 3
        for x in range(0, W, 2):
            i = base + x * 3
            r, g, b = buf[i], buf[i + 1], buf[i + 2]
            if (r > 195 and g > 195 and b > 185) or (r > 150 and 100 < g < 215 and b < 100 and r - b > 70):
                n += 1
    return n


def scan(film, fps):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", film, "-vf", f"fps={fps},scale={W}:{H}",
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    y0 = int(H * 0.58)
    out = []
    while True:
        buf = p.stdout.read(FRAME)
        if len(buf) < FRAME:
            break
        out.append(_ink(buf, y0))
    p.stdout.close()
    p.wait()
    return out


def peak_in(film, t0, t1, fps):
    dur = max(0.2, t1 - t0)
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", str(t0), "-t", str(dur), "-i", film,
                          "-vf", f"fps={fps},scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         stdout=subprocess.PIPE)
    y0 = int(H * 0.58)
    best = 0
    frames = 0
    while True:
        buf = p.stdout.read(FRAME)
        if len(buf) < FRAME:
            break
        frames += 1
        best = max(best, _ink(buf, y0))
    p.stdout.close()
    p.wait()
    return best, frames


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 2
    ep = json.load(open(argv[1]))
    film = argv[2]
    fps = 4
    confirm = 10
    for a in argv[3:]:
        if a.startswith("--fps="):
            fps = int(a.split("=")[1])
        if a.startswith("--confirm-fps="):
            confirm = int(a.split("=")[1])
    rows = []
    for b in ep.get("blocks", []):
        a0 = float(b.get("audioStart") or 0)
        for t in b.get("titles", []):
            rows.append((b.get("id"), t.get("text", ""), a0 + float(t.get("in") or 0), a0 + float(t.get("out") or 0)))
    counts = scan(film, fps)
    base = statistics.median(counts) if counts else 0
    present, missing = [], []
    for bid, text, t0, t1 in rows:
        lo, hi = max(0, int(t0 * fps)), min(len(counts) - 1, int(t1 * fps) + 1)
        v = max(counts[lo:hi + 1]) if hi > lo else -1
        (present if v > base + 25 else missing).append((bid, text, round(t0, 2), round(t1, 2), v))
    confirmed = []
    for bid, text, t0, t1, _ in missing:
        v, frames = peak_in(film, t0, t1, confirm)
        confirmed.append({"block": bid, "text": text, "from": t0, "to": t1, "frames": frames,
                          "peak_ink": v, "drawn": v > 25})
    result = {
        "film": film,
        "fps_scanned": fps,
        "frames_scanned": len(counts),
        "baseline_median_ink": base,
        "declared": len(rows),
        "present": len(present),
        "missing": len(missing),
        "confirmed_missing": [c for c in confirmed if not c["drawn"]],
        "appeared_on_recheck": [c for c in confirmed if c["drawn"]],
    }
    print(json.dumps(result, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
