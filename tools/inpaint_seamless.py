#!/usr/bin/env python3
"""Take an engraved key letter out of a plate by cloning the plate's own hatching.

A fill cannot pass on an engraving: the shading is directional hatching, so any
smoothed patch reads as a smudge. Instead this copies a patch of the same plate
from a nearby place whose surrounding hatching matches best, blends it in with
Poisson seamless cloning, and adds grain measured from the untouched plate.

    python3 tools/inpaint_seamless.py <image> <x%> <y%> [--radius PX] [--out PATH]

x%,y% are fractions of the image. The script prints the chosen source offset and
the residual grain it added, so the decision can be rechecked.
"""
import sys, json
import cv2
import numpy as np
from PIL import Image


def ring_ssd(img, cx, cy, s, pad, dx, dy):
    """SSD between the annulus around the target and the annulus around a candidate."""
    H, W = img.shape[:2]
    r = s + pad
    if not (r <= cx < W - r and r <= cy < H - r and r <= cx + dx < W - r and r <= cy + dy < H - r):
        return None
    a = img[cy - r:cy + r, cx - r:cx + r].astype(np.float32)
    b = img[cy + dy - r:cy + dy + r, cx + dx - r:cx + dx + r].astype(np.float32)
    yy, xx = np.mgrid[-r:r, -r:r]
    annulus = (xx * xx + yy * yy) > s * s
    return float(((a - b)[annulus] ** 2).mean())


def grain_sigma(img, cx, cy, s, pad):
    H, W = img.shape[:2]
    r = s + pad
    y0, y1 = max(0, cy - r), min(H, cy + r)
    x0, x1 = max(0, cx - r), min(W, cx + r)
    reg = img[y0:y1, x0:x1]
    med = cv2.medianBlur(reg, 3)
    return float(np.std(reg.astype(np.float32) - med.astype(np.float32)))


def remove(img, cx, cy, s, pad=14, search=(40, 90, 140, 190, 240), forced=None):
    """Clone the best-matching nearby patch over the mark at (cx, cy)."""
    H, W = img.shape[:2]
    best = None
    if forced is not None:
        v = ring_ssd(img, cx, cy, s, pad, forced[0], forced[1])
        best = (v if v is not None else 0.0, forced[0], forced[1])
    for dist in ([] if forced is not None else search):
        for ang in range(0, 360, 15):
            dx = int(dist * np.cos(np.radians(ang)))
            dy = int(dist * np.sin(np.radians(ang)))
            v = ring_ssd(img, cx, cy, s, pad, dx, dy)
            if v is not None and (best is None or v < best[0]):
                best = (v, dx, dy)
        if best is not None and dist >= 140:
            break
    if best is None:
        return None
    _, dx, dy = best
    r = s + pad
    src = img[cy + dy - r:cy + dy + r, cx + dx - r:cx + dx + r].copy()
    mask = np.zeros((2 * r, 2 * r), np.uint8)
    cv2.ellipse(mask, (r, r), (s, s), 0, 0, 360, 255, -1)
    mask = cv2.GaussianBlur(mask, (0, 0), s * 0.18)
    dst = img.copy()
    out = cv2.seamlessClone(src, dst, mask, (cx, cy), cv2.NORMAL_CLONE)
    # grain measured on the plate itself, added only inside the patched ellipse
    sigma = grain_sigma(img, cx, cy, s * 2, pad)
    noise = np.random.default_rng(7).normal(0, sigma * 0.9, (2 * r, 2 * r, 1))
    alpha = (mask.astype(np.float32) / 255.0)[..., None]
    patch = out[cy - r:cy + r, cx - r:cx + r].astype(np.float32) + noise * alpha
    out[cy - r:cy + r, cx - r:cx + r] = np.clip(patch, 0, 255).astype(np.uint8)
    return out, dx, dy, sigma


if __name__ == "__main__":
    path = sys.argv[1]
    fx, fy = float(sys.argv[2]), float(sys.argv[3])
    radius = int(sys.argv[4]) if len(sys.argv) > 4 else 16
    forced = None
    if len(sys.argv) > 6 and sys.argv[5] == "--source":
        forced = (int(sys.argv[6]), int(sys.argv[7]))
    img = np.array(Image.open(path).convert("RGB"))
    H, W = img.shape[:2]
    cx, cy = int(fx * W), int(fy * H)
    res = remove(img, cx, cy, radius, forced=forced)
    if res is None:
        print("no source patch found"); sys.exit(1)
    out, dx, dy, sigma = res
    Image.fromarray(out).save(path, quality=95)
    print(json.dumps({"mark": [round(fx, 4), round(fy, 4)], "px": [cx, cy],
                      "clone_offset": [dx, dy], "grain_sigma": round(sigma, 2)}))
