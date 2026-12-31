#!/usr/bin/env python3
"""Find the engraved key letters (A, B, C ...) drawn inside a de Bry plate crop.

A key letter is a thick, isolated, dark glyph roughly 38-80 px tall at the
1920-wide asset size. Figures, birds and shoreline marks are rejected by an
isolation test (little ink around the glyph) and a thickness test.
"""
import sys, json
import numpy as np, cv2
from PIL import Image


def find_letters(path, hmin=36, hmax=82, min_area=260, min_extent=0.34, ring_max=0.10):
    g = np.array(Image.open(path).convert('L'))
    H, W = g.shape
    thr = (g < 80).astype(np.uint8) * 255
    n, lab, st, ce = cv2.connectedComponentsWithStats(thr, 8)
    out = []
    for i in range(1, n):
        x, y, w, h, area = st[i]
        if not (hmin <= h <= hmax and 20 <= w <= 62 and area >= min_area):
            continue
        if area / (w * h) < min_extent:
            continue
        if area / (2.0 * h) < 2.6:          # mean stroke thickness
            continue
        pad = int(max(w, h) * 0.45)
        y0, y1 = max(0, y - pad), min(H, y + h + pad)
        x0, x1 = max(0, x - pad), min(W, x + w + pad)
        ring = thr[y0:y1, x0:x1].copy()
        ry, rx = y - y0, x - x0
        ring[max(0, ry - 2):ry + h + 2, max(0, rx - 2):rx + w + 2] = 0
        dens = float((ring > 0).mean()) if ring.size else 1.0
        if dens > ring_max:
            continue
        out.append({"cx": int(ce[i][0]), "cy": int(ce[i][1]), "w": int(w), "h": int(h),
                    "area": int(area), "ring": round(dens, 3)})
    out.sort(key=lambda d: -d["area"])
    return out


if __name__ == "__main__":
    for p in sys.argv[1:]:
        print(p.split('/')[-1], json.dumps(find_letters(p)))
