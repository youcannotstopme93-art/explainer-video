#!/usr/bin/env python3
"""mapasset — a real map raster for one map element.

Fetches Sentinel-2 cloudless tiles (EOX, CC-BY 4.0; Copernicus data, free and
open) for a lon/lat window, assembles them, and writes a PNG plus a sidecar
that records the bounds and the licence. The engine draws this image with a
camera; it never draws a coastline itself.

  python3 scripts/mapasset.py --out assets/map/roanoke.png \
      --west -77.4 --south 35.2 --east -75.0 --north 37.6 --zoom 10

The image is Web Mercator, the same projection the tiles use. The sidecar
carries `mercator: true` so the engine can project markers exactly instead of
pretending the degrees are evenly spaced.
"""
import argparse, io, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
import numpy as np

TILE = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"
ATTRIB = "Sentinel-2 cloudless by EOX IT Services GmbH (CC BY 4.0); Copernicus Sentinel-2 data"

def ll2px(lon, lat, z):
    n = 2 ** z * 256
    x = (lon + 180.0) / 360.0 * n
    y = (1.0 - math.log(math.tan(math.radians(lat)) + 1.0 / math.cos(math.radians(lat))) / math.pi) / 2.0 * n
    return x, y

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "basira-mapasset"})
    for _ in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except Exception:
            pass
    return None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--west", type=float, required=True)
    ap.add_argument("--south", type=float, required=True)
    ap.add_argument("--east", type=float, required=True)
    ap.add_argument("--north", type=float, required=True)
    ap.add_argument("--zoom", type=int, default=10)
    a = ap.parse_args()

    x0, y0 = ll2px(a.west, a.north, a.zoom)
    x1, y1 = ll2px(a.east, a.south, a.zoom)
    tx0, tx1 = int(x0 // 256), int(x1 // 256)
    ty0, ty1 = int(y0 // 256), int(y1 // 256)
    jobs = [(tx, ty) for ty in range(ty0, ty1 + 1) for tx in range(tx0, tx1 + 1)]

    def work(j):
        tx, ty = j
        b = get(TILE.format(z=a.zoom, y=ty, x=tx))
        if not b:
            return tx, ty, None
        try:
            return tx, ty, np.array(Image.open(io.BytesIO(b)).convert("RGB")).astype(np.float32)
        except Exception:
            return tx, ty, None

    tiles = {}
    with ThreadPoolExecutor(max_workers=8) as ex:
        for tx, ty, arr in ex.map(work, jobs):
            if arr is not None:
                tiles[(tx, ty)] = arr
    if len(tiles) < len(jobs):
        print(f"WARN: {len(tiles)}/{len(jobs)} tiles", file=sys.stderr)

    cw, ch = (tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256
    canvas = np.zeros((ch, cw, 3), dtype=np.float32)
    for (tx, ty), arr in tiles.items():
        canvas[(ty - ty0) * 256:(ty - ty0) * 256 + 256, (tx - tx0) * 256:(tx - tx0) * 256 + 256] = arr
    ox, oy = int(x0 - tx0 * 256), int(y0 - ty0 * 256)
    crop = canvas[oy:int(y1 - ty0 * 256), ox:int(x1 - tx0 * 256)]
    img = Image.fromarray(np.clip(crop, 0, 255).astype(np.uint8))

    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    img.save(a.out)
    side = {
        "file": os.path.basename(a.out),
        "w": img.size[0], "h": img.size[1],
        "bounds": {"west": a.west, "south": a.south, "east": a.east, "north": a.north},
        "mercator": True, "zoom": a.zoom,
        "source": "sentinel-2-cloudless-eox",
        "license": "CC-BY-4.0",
        "attribution": ATTRIB,
    }
    with open(os.path.splitext(a.out)[0] + ".json", "w") as f:
        json.dump(side, f, indent=1)
    print(json.dumps({**side, "bytes": os.path.getsize(a.out)}))

if __name__ == "__main__":
    main()
