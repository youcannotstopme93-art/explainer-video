#!/usr/bin/env python3
"""Carry an engraved key letter out along the plate's own strokes (structure-keeping).

Like inpaint_strokes2.py the patch is rotated so the hatching runs horizontally,
but the fill is not a flat interpolation: it copies the same stroke rows from a
clean offset along the stroke direction and then re-levels each row to the
darkness its own two ends imply, so lines keep their positions, their dash
rhythm and their ink density.

    python3 tools/inpaint_strokes3.py <image> <x_px> <y_px> <radius> [--angle DEG] [--dry]
"""
import sys, json
import cv2
import numpy as np
from PIL import Image

from inpaint_strokes2 import dominant_angle


def _density(g, m):
    v = g[m > 0]
    return float((v < 110).mean()) if v.size else 0.0


def remove(img, cx, cy, s, angle=None):
    H, W = img.shape[:2]
    R = int(s * 3.2)
    if not (R <= cx < W - R and R <= cy < H - R):
        return None
    gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
    ang = dominant_angle(gray, cx, cy, s) if angle is None else angle
    crop = img[cy - R:cy + R, cx - R:cx + R]
    M = cv2.getRotationMatrix2D((R, R), ang, 1.0)
    rot = cv2.warpAffine(crop, M, (2 * R, 2 * R), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    g = cv2.cvtColor(rot, cv2.COLOR_RGB2GRAY).astype(np.float32)
    mask = np.zeros((2 * R, 2 * R), np.uint8)
    cv2.ellipse(mask, (R, R), (s, int(s * 0.95)), 0, 0, 360, 255, -1)
    ring = cv2.dilate(mask, np.ones((9, 9), np.uint8)) - cv2.erode(mask, np.ones((7, 7), np.uint8))
    ring = cv2.dilate(mask, np.ones((int(s * 1.1) * 2 + 1,) * 2, np.uint8)) & (ring == 0)
    ring = ring & (mask == 0)
    d_ring = _density(g, ring)

    # rows: the hatching runs horizontally here, so a horizontal offset keeps
    # every stroke row exactly where it is. Pick the offset whose row darkness
    # profile matches the darkness the mask's own two ends imply.
    ys, xs = np.where(mask > 0)
    rows = range(ys.min(), ys.max() + 1)
    tgt = {}
    for i in rows:
        m = np.where(mask[i, :] > 0)[0]
        if len(m) == 0:
            continue
        a, b = m.min(), m.max()
        left = g[i, max(0, a - 6):max(1, a - 2)]
        right = g[i, min(2 * R - 1, b + 3):min(2 * R, b + 8)]
        tv = [v for v in (left.mean() if left.size else None, right.mean() if right.size else None) if v is not None]
        if tv:
            tgt[i] = float(np.mean(tv))
    best = None
    cands = []
    for k in (1.2, 1.6, 2.0, 2.6, 3.2):
        cands += [int(k * s), -int(k * s)]
    for dx in cands:
        if dx < 0 and xs.min() + dx < 0:
            continue
        if dx > 0 and xs.max() + dx >= 2 * R:
            continue
        src_rows = g[ys.min():ys.max() + 1, xs.min() + dx:xs.max() + 1 + dx]
        sm = mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        prof = np.array([src_rows[i - ys.min()][sm[i - ys.min()] > 0].mean() for i in tgt])
        tv = np.array(list(tgt.values()))
        if prof.std() < 1e-6 or tv.std() < 1e-6:
            continue
        corr = float(np.corrcoef(prof, tv)[0, 1])
        d = abs(float((src_rows[sm > 0] < 110).mean()) - d_ring)
        score = -corr + 2.0 * d + 0.0004 * abs(dx)
        if best is None or score < best[0]:
            best = (score, dx, corr, d)
    if best is None:
        return None
    dx, corr = best[1], best[2]

    src = np.roll(rot, dx, axis=1).astype(np.float32)
    assert abs(dx) < 2 * R
    filled = rot.astype(np.float32).copy()
    for i in range(ys.min(), ys.max() + 1):
        m = np.where(mask[i, :] > 0)[0]
        if len(m) == 0 or i not in tgt:
            continue
        a, b = m.min(), m.max()
        row_src = src[i, a:b + 1]
        filled[i, a:b + 1] = row_src + (tgt[i] - row_src.mean())

    sig = float(np.std(g - cv2.medianBlur(g.astype(np.uint8), 3).astype(np.float32)))
    rng = np.random.default_rng(7)
    noise = rng.normal(0, sig * 0.45, (ys.max() - ys.min() + 1, xs.max() - xs.min() + 1, 3))
    filled[ys.min():ys.max() + 1, xs.min():xs.max() + 1] += noise * (mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1][..., None] > 0)

    Minv = cv2.invertAffineTransform(M)
    back = cv2.warpAffine(np.clip(filled, 0, 255).astype(np.uint8), Minv, (2 * R, 2 * R),
                          flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    mback = cv2.warpAffine(mask, Minv, (2 * R, 2 * R), flags=cv2.INTER_NEAREST)
    alpha = cv2.GaussianBlur(mback, (0, 0), 1.4).astype(np.float32)[..., None] / 255.0
    out = img.copy()
    base = out[cy - R:cy + R, cx - R:cx + R].astype(np.float32)
    out[cy - R:cy + R, cx - R:cx + R] = np.clip(base * (1 - alpha) + back.astype(np.float32) * alpha, 0, 255).astype(np.uint8)
    return out, {"angle": round(float(ang), 1), "dx": dx, "corr": round(corr, 3), "ring_density": round(d_ring, 3), "sigma": round(sig, 2)}


if __name__ == "__main__":
    path = sys.argv[1]
    cx, cy, s = int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    angle = None
    if "--angle" in sys.argv:
        angle = float(sys.argv[sys.argv.index("--angle") + 1])
    img = np.array(Image.open(path).convert("RGB"))
    res = remove(img, cx, cy, s, angle)
    if res is None:
        print("mark too close to the edge"); sys.exit(1)
    out, info = res
    if "--dry" not in sys.argv:
        Image.fromarray(out).save(path, quality=95)
    print(json.dumps(info))
