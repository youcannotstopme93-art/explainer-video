#!/usr/bin/env python3
"""Remove an engraved key letter by continuing the plate's own hatching.

A blur or a plain fill cannot pass on an engraving: the shading is a set of
continuous strokes, and anything smooth reads as a smudge. This finds the stroke
period next to the letter, copies a patch from a whole number of periods away
(so the strokes line up), matches the local tone, feathers the edge wide and adds
the plate's own grain. No fill, no interpolation across the strokes.

    python3 tools/inpaint_hatch.py <image> <x%> <y%> [radius_px] [--axis y|x]

Prints the stroke period, the offset used and the tone correction, so the
decision can be checked again later.
"""
import sys, json
import cv2
import numpy as np
from PIL import Image


def annulus(r, s, pad):
    rr = s + pad
    yy, xx = np.mgrid[-rr:rr, -rr:rr]
    return (xx * xx + yy * yy) > s * s


def stroke_period(gray, cx, cy, s, pad, axis):
    rr = s + pad
    H, W = gray.shape
    a = gray[max(0, cy - rr):cy + rr, max(0, cx - rr):cx + rr].astype(np.float32)
    if a.shape[0] != 2 * rr or a.shape[1] != 2 * rr:
        return None
    ann = annulus(rr, s, pad)
    best = None
    for d in range(3, 26):
        if axis == "y":
            b = gray[max(0, cy - rr + d):cy + rr + d, max(0, cx - rr):cx + rr].astype(np.float32)
        else:
            b = gray[max(0, cy - rr):cy + rr, max(0, cx - rr + d):cx + rr + d].astype(np.float32)
        if b.shape != a.shape:
            continue
        v = float(((a - b)[ann] ** 2).mean())
        if best is None or v < best[1]:
            best = (d, v)
    return best[0] if best else None


def remove(img, cx, cy, s, pad=None, axis="y"):
    H, W = img.shape[:2]
    pad = pad or max(10, int(s * 0.9))
    rr = s + pad
    if not (rr <= cx < W - rr and rr <= cy < H - rr):
        return None
    gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
    p = stroke_period(gray, cx, cy, s, pad, axis)
    if p is None:
        return None
    k = max(2, int(np.ceil(2.2 * s / p)))
    off = k * p
    if axis == "y":
        dx, dy = 0, off
        if cy + dy + rr >= H:
            dy = -off
    else:
        dx, dy = off, 0
        if cx + dx + rr >= W:
            dx = -off
    src = img[cy + dy - rr:cy + dy + rr, cx + dx - rr:cx + dx + rr].astype(np.float32)
    tgt_region = img[cy - rr:cy + rr, cx - rr:cx + rr].astype(np.float32)
    ann = annulus(rr, s, pad)
    tone = float(tgt_region[ann].mean() - src[ann].mean())
    src = src + tone
    mask = np.zeros((2 * rr, 2 * rr), np.float32)
    cv2.ellipse(mask, (rr, rr), (s, s), 0, 0, 360, 1.0, -1)
    alpha = cv2.GaussianBlur(mask, (0, 0), max(2.0, s * 0.55))
    alpha = np.clip(alpha, 0, 1)[..., None]
    base = img[cy - rr:cy + rr, cx - rr:cx + rr].astype(np.float32)
    med = cv2.medianBlur(gray[max(0, cy - rr):cy + rr, max(0, cx - rr):cx + rr], 3).astype(np.float32)
    sigma = float(np.std(gray[max(0, cy - rr):cy + rr, max(0, cx - rr):cx + rr].astype(np.float32) - med))
    noise = np.random.default_rng(11).normal(0, sigma * 0.85, (2 * rr, 2 * rr, 1))
    blended = base * (1 - alpha) + (src + noise) * alpha
    out = img.copy()
    out[cy - rr:cy + rr, cx - rr:cx + rr] = np.clip(blended, 0, 255).astype(np.uint8)
    return out, {"period": p, "offset": [dx, dy], "tone": round(tone, 2), "grain_sigma": round(sigma, 2)}


if __name__ == "__main__":
    path = sys.argv[1]
    fx, fy = float(sys.argv[2]), float(sys.argv[3])
    radius = int(sys.argv[4]) if len(sys.argv) > 4 else 24
    axis = "y"
    if "--axis" in sys.argv:
        axis = sys.argv[sys.argv.index("--axis") + 1]
    img = np.array(Image.open(path).convert("RGB"))
    H, W = img.shape[:2]
    res = remove(img, int(fx * W), int(fy * H), radius, axis=axis)
    if res is None:
        print("could not find a stroke period"); sys.exit(1)
    out, info = res
    Image.fromarray(out).save(path, quality=95)
    print(json.dumps(info))
