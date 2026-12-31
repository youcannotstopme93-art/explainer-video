#!/usr/bin/env python3
"""Remove the engraved key letters from a plate, without cutting the picture.

The 1590 de Bry plates letter their scenes (A, B, C ... K) so the caption can
name each part. On screen those letters read as dirt on the image. Cropping
cannot remove the ones drawn inside the scene, so each is inpainted out of the
engraving's own texture.

    python3 tools/delogo_letters.py <image> <x%,y%> [<x%,y%> ...]

Marks are fractions of the image, the same grid the inspection uses. The output
replaces the file in place; the caller re-records the sha256.
"""
import sys
import cv2
import numpy as np
from PIL import Image

def delogo(path, marks, box_pct=1.3, radius=3):
    arr = np.array(Image.open(path).convert("RGB"))
    H, W = arr.shape[:2]
    mask = np.zeros((H, W), np.uint8)
    s = max(10, int(W * box_pct / 100.0))
    for fx, fy in marks:
        cx, cy = int(fx * W), int(fy * H)
        cv2.rectangle(mask, (max(0, cx - s), max(0, cy - s)),
                      (min(W - 1, cx + s), min(H - 1, cy + s)), 255, -1)
    fixed = cv2.inpaint(cv2.cvtColor(arr, cv2.COLOR_RGB2BGR), mask, radius, cv2.INPAINT_NS)
    Image.fromarray(cv2.cvtColor(fixed, cv2.COLOR_BGR2RGB)).save(path, quality=94)
    return len(marks), s

if __name__ == "__main__":
    img = sys.argv[1]
    pts = [tuple(float(v) for v in a.split(",")) for a in sys.argv[2:]]
    n, s = delogo(img, pts)
    print(f"{img}: {n} marks removed, mask half-width {s}px")
