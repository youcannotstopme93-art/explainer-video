#!/usr/bin/env python3
"""Take an engraved key letter out by continuing the plate's own strokes.

Engraved shading is a set of continuous strokes. Smoothing or a fill breaks them
and reads as a smudge at 100%. This walks the strokes through the letter: for
every row inside the mark it takes the stroke tone on the left and on the right
of the mark and carries it across, then adds grain measured on the plate. Rows
whose two sides disagree are carried from the nearer side only, so a stroke that
stops at the mark does not bleed into the next one.

    python3 tools/inpaint_strokes.py <image> <x%> <y%> [radius_px] [--axis y|x]
"""
import sys, json
import cv2
import numpy as np
from PIL import Image


def remove(img, cx, cy, s, axis="y", edge=3, gap=2):
    H, W = img.shape[:2]
    mask = np.zeros((H, W), np.uint8)
    cv2.ellipse(mask, (cx, cy), (s, int(s * 0.95)), 0, 0, 360, 255, -1)
    ys, xs = np.where(mask > 0)
    if len(ys) == 0:
        return None
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    out = img.astype(np.float32).copy()
    gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY).astype(np.float32)
    med = cv2.medianBlur(gray.astype(np.uint8), 3).astype(np.float32)
    sigma = float(np.std(gray[max(0, y0 - 20):y1 + 20, max(0, x0 - 20):x1 + 20] - med[max(0, y0 - 20):y1 + 20, max(0, x0 - 20):x1 + 20]))
    rng = np.random.default_rng(5)
    rows = range(y0, y1 + 1) if axis == "y" else range(x0, x1 + 1)
    for i in rows:
        if axis == "y":
            m = np.where(mask[i, :] > 0)[0]
            if len(m) == 0:
                continue
            a, b = m.min(), m.max()
            left = img[i, max(0, a - gap - edge):max(0, a - gap)].reshape(-1, 3)
            right = img[i, min(W, b + 1 + gap):min(W, b + 1 + gap + edge)].reshape(-1, 3)
            lv = left.mean(axis=0) if len(left) else None
            rv = right.mean(axis=0) if len(right) else None
            if lv is None and rv is None:
                continue
            for x in range(a, b + 1):
                t = (x - a) / max(1, (b - a))
                v = (lv * (1 - t) + rv * t) if (lv is not None and rv is not None) else (lv if lv is not None else rv)
                out[i, x] = v + rng.normal(0, sigma * 0.8, 3)
        else:
            m = np.where(mask[:, i] > 0)[0]
            if len(m) == 0:
                continue
            a, b = m.min(), m.max()
            top = img[max(0, a - gap - edge):max(0, a - gap), i].reshape(-1, 3)
            bot = img[min(H, b + 1 + gap):min(H, b + 1 + gap + edge), i].reshape(-1, 3)
            tv = top.mean(axis=0) if len(top) else None
            bv = bot.mean(axis=0) if len(bot) else None
            if tv is None and bv is None:
                continue
            for y in range(a, b + 1):
                t = (y - a) / max(1, (b - a))
                v = (tv * (1 - t) + bv * t) if (tv is not None and bv is not None) else (tv if tv is not None else bv)
                out[y, i] = v + rng.normal(0, sigma * 0.8, 3)
    # soften only the mask border, never the strokes inside
    soft = cv2.GaussianBlur(mask, (0, 0), 1.2).astype(np.float32)[..., None] / 255.0
    res = img.astype(np.float32) * (1 - soft) + out * soft
    return np.clip(res, 0, 255).astype(np.uint8), {"grain_sigma": round(sigma, 2), "radius": s, "axis": axis}


if __name__ == "__main__":
    path = sys.argv[1]
    fx, fy = float(sys.argv[2]), float(sys.argv[3])
    radius = int(sys.argv[4]) if len(sys.argv) > 4 else 24
    axis = sys.argv[sys.argv.index("--axis") + 1] if "--axis" in sys.argv else "y"
    img = np.array(Image.open(path).convert("RGB"))
    H, W = img.shape[:2]
    res = remove(img, int(fx * W), int(fy * H), radius, axis)
    if res is None:
        print("nothing to do"); sys.exit(1)
    out, info = res
    Image.fromarray(out).save(path, quality=95)
    print(json.dumps(info))
