#!/usr/bin/env python3
"""Carry an engraved key letter out along the plate's strokes, at any angle.

Same idea as inpaint_strokes.py, but the strokes are found first: the dominant
gradient direction around the letter gives the angle of the hatching, the patch
is rotated so the strokes run horizontally, they are carried across the letter,
and the patch is rotated back and feathered in. Works on diagonal and vertical
hatching as well as horizontal.

    python3 tools/inpaint_strokes2.py <image> <x%> <y%> [radius_px] [--angle DEG]
"""
import sys, json
import cv2
import numpy as np
from PIL import Image


def dominant_angle(gray, cx, cy, s):
    R = int(s * 2.6)
    y0, y1 = max(0, cy - R), cy + R
    x0, x1 = max(0, cx - R), cx + R
    g = gray[y0:y1, x0:x1].astype(np.float32)
    gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)
    mag = np.hypot(gx, gy)
    yy, xx = np.mgrid[0:g.shape[0], 0:g.shape[1]]
    cyy, cxx = g.shape[0] / 2, g.shape[1] / 2
    ring = ((xx - cxx) ** 2 + (yy - cyy) ** 2) > (s * 1.5) ** 2
    gx, gy, mag = gx[ring], gy[ring], mag[ring]
    keep = mag > np.percentile(mag, 60)
    ang = (np.degrees(np.arctan2(gy[keep], gx[keep])) + 90.0) % 180.0  # stroke direction
    hist, edges = np.histogram(ang, bins=36, range=(0, 180))
    a = (edges[hist.argmax()] + edges[hist.argmax() + 1]) / 2
    if a > 90:
        a -= 180
    return a


def carry_rows(region, cx, cy, s, gap=2, edge=3):
    """Carry the strokes across the mark in a horizontally hatched region."""
    H, W = region.shape[:2]
    mask = np.zeros((H, W), np.uint8)
    cv2.ellipse(mask, (cx, cy), (s, int(s * 0.95)), 0, 0, 360, 255, -1)
    gray = cv2.cvtColor(region, cv2.COLOR_RGB2GRAY).astype(np.float32)
    med = cv2.medianBlur(gray.astype(np.uint8), 3).astype(np.float32)
    sigma = float(np.std(gray - med))
    out = region.astype(np.float32).copy()
    rng = np.random.default_rng(3)
    ys, xs = np.where(mask > 0)
    for i in range(ys.min(), ys.max() + 1):
        m = np.where(mask[i, :] > 0)[0]
        if len(m) == 0:
            continue
        a, b = m.min(), m.max()
        left = region[i, max(0, a - gap - edge):max(0, a - gap)].reshape(-1, 3)
        right = region[i, min(W, b + 1 + gap):min(W, b + 1 + gap + edge)].reshape(-1, 3)
        lv = left.mean(axis=0) if len(left) else None
        rv = right.mean(axis=0) if len(right) else None
        if lv is None and rv is None:
            continue
        for x in range(a, b + 1):
            t = (x - a) / max(1, (b - a))
            v = (lv * (1 - t) + rv * t) if (lv is not None and rv is not None) else (lv if lv is not None else rv)
            out[i, x] = v + rng.normal(0, sigma * 0.8, 3)
    return out, mask, sigma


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
    filled, mask, sigma = carry_rows(rot, R, R, s)
    Minv = cv2.invertAffineTransform(M)
    back = cv2.warpAffine(np.clip(filled, 0, 255).astype(np.uint8), Minv, (2 * R, 2 * R),
                          flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    mback = cv2.warpAffine(mask, Minv, (2 * R, 2 * R), flags=cv2.INTER_NEAREST)
    alpha = cv2.GaussianBlur(mback, (0, 0), 1.5).astype(np.float32)[..., None] / 255.0
    out = img.copy()
    base = out[cy - R:cy + R, cx - R:cx + R].astype(np.float32)
    out[cy - R:cy + R, cx - R:cx + R] = np.clip(base * (1 - alpha) + back.astype(np.float32) * alpha, 0, 255).astype(np.uint8)
    return out, {"angle": round(float(ang), 1), "grain_sigma": round(float(sigma), 2), "radius": s}


if __name__ == "__main__":
    path = sys.argv[1]
    fx, fy = float(sys.argv[2]), float(sys.argv[3])
    radius = int(sys.argv[4]) if len(sys.argv) > 4 else 20
    angle = None
    if "--angle" in sys.argv:
        angle = float(sys.argv[sys.argv.index("--angle") + 1])
    img = np.array(Image.open(path).convert("RGB"))
    H, W = img.shape[:2]
    res = remove(img, int(fx * W), int(fy * H), radius, angle)
    if res is None:
        print("mark too close to the edge"); sys.exit(1)
    out, info = res
    Image.fromarray(out).save(path, quality=95)
    print(json.dumps(info))
