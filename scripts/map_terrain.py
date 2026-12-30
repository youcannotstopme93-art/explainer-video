#!/usr/bin/env python3
"""map_terrain — build a documentary terrain base for one map, at its own scale.

    map_terrain.py --bounds W,S,E,N --size 1920x1080 --out assets/map/x.png [--z 6]

Elevation comes from the Mapzen terrarium tiles on S3 (public, no key): each
pixel is RGB = (elevation + 32768) * 256. From that elevation grid this script
computes what the reference map shows: a hypsometric tint, a hillshade lit from
the north-west, and dark water, then writes the PNG plus a sidecar that records
the tiles, the bounds and the sha256 so a frame can be traced back to its data.

The point is resolution: the base is built for the map's own window, so a zoom
into it has real detail behind it instead of an upscaled world image.
"""
import argparse, hashlib, json, math, os, subprocess, sys

TILE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"

def lonlat_to_px(lon, lat, z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n
    lr = math.radians(lat)
    y = (1.0 - math.log(math.tan(lr) + 1.0 / math.cos(lr)) / math.pi) / 2.0 * n
    return x, y

def fetch(z, x, y, cache):
    p = os.path.join(cache, f"{z}_{x}_{y}.png")
    if not os.path.exists(p) or os.path.getsize(p) == 0:
        subprocess.run(["curl", "-s", "-m", "40", "-o", p, TILE.format(z=z, x=x, y=y)], check=True)
    return p

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bounds", required=True, help="west,south,east,north")
    ap.add_argument("--size", default="1920x1080")
    ap.add_argument("--out", required=True)
    ap.add_argument("--z", type=int, default=0, help="tile zoom; 0 = choose from the window")
    ap.add_argument("--cache", default="/tmp/terrarium")
    a = ap.parse_args()
    w, s, e, n = [float(v) for v in a.bounds.split(",")]
    W, H = [int(v) for v in a.size.lower().split("x")]
    os.makedirs(a.cache, exist_ok=True)
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)

    # a zoom that gives the window at least its own pixel size: never upscaled
    z = a.z
    if not z:
        z = 3
        while z < 11:
            x0, _ = lonlat_to_px(w, n, z); x1, _ = lonlat_to_px(e, n, z)
            if (x1 - x0) * 256 >= W * 1.6: break
            z += 1

    x0f, y0f = lonlat_to_px(w, n, z)
    x1f, y1f = lonlat_to_px(e, s, z)
    tx0, ty0 = int(math.floor(x0f)), int(math.floor(y0f))
    tx1, ty1 = int(math.floor(x1f)), int(math.floor(y1f))
    from PIL import Image
    mosaic = Image.new("RGB", ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    tiles = []
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            p = fetch(z, tx, ty, a.cache)
            tiles.append(f"{z}/{tx}/{ty}")
            try:
                mosaic.paste(Image.open(p).convert("RGB"), ((tx - tx0) * 256, (ty - ty0) * 256))
            except Exception:
                pass
    # crop the window, then resample to the frame
    cx0 = int((x0f - tx0) * 256); cy0 = int((y0f - ty0) * 256)
    cx1 = int((x1f - tx0) * 256); cy1 = int((y1f - ty0) * 256)
    win = mosaic.crop((cx0, cy0, max(cx0 + 2, cx1), max(cy0 + 2, cy1))).resize((W, H), Image.LANCZOS)

    px = win.load()
    # elevation grid + shade
    elev = [[0.0] * W for _ in range(H)]
    for y in range(H):
        for x in range(W):
            r, g, b = px[x, y]
            elev[y][x] = (r * 256 + g + b / 256.0) - 32768.0

    out = Image.new("RGB", (W, H))
    op = out.load()
    az = math.radians(315.0); alt = math.radians(45.0)
    lx, ly, lz = math.cos(alt) * math.sin(az), math.cos(alt) * math.cos(az), math.sin(alt)
    sea = (11, 26, 38)
    for y in range(H):
        for x in range(W):
            h = elev[y][x]
            if h <= 0:
                op[x, y] = sea
                continue
            # hypsometric tint: wet sand -> ochre -> stone -> pale summit
            t = min(1.0, h / 2600.0)
            if t < 0.25:  k = t / 0.25; c = (int(96 + 34 * k), int(82 + 26 * k), int(58 + 16 * k))
            elif t < 0.6: k = (t - 0.25) / 0.35; c = (int(130 + 40 * k), int(108 + 26 * k), int(74 + 10 * k))
            elif t < 0.85: k = (t - 0.6) / 0.25; c = (int(170 + 22 * k), int(134 + 22 * k), int(84 + 18 * k))
            else: k = (t - 0.85) / 0.15; c = (int(192 + 40 * k), int(156 + 40 * k), int(102 + 40 * k))
            xm, xp = max(0, x - 1), min(W - 1, x + 1)
            ym, yp = max(0, y - 1), min(H - 1, y + 1)
            dx = (elev[y][xp] - elev[y][xm]) * 0.5
            dy = (elev[yp][x] - elev[ym][x]) * 0.5
            nx, ny, nz = -dx / 90.0, -dy / 90.0, 1.0
            ln = math.sqrt(nx * nx + ny * ny + nz * nz)
            shade = max(0.0, (nx * lx + ny * ly + nz * lz) / ln)
            shade = 0.42 + 0.72 * shade
            op[x, y] = tuple(min(255, int(v * shade)) for v in c)
    out.save(a.out)
    side = {"file": os.path.basename(a.out), "bounds": [w, s, e, n], "size": [W, H], "tile_zoom": z,
            "tiles": len(tiles), "source": "Mapzen terrarium elevation tiles (S3, public)",
            "elevation": "RGB-encoded metres", "shade": "north-west, 45 deg",
            "sha256": hashlib.sha256(open(a.out, "rb").read()).hexdigest()}
    json.dump(side, open(os.path.splitext(a.out)[0] + ".json", "w"), indent=1)
    print(json.dumps({k: side[k] for k in ("file", "tile_zoom", "tiles", "sha256")}, ensure_ascii=False))

if __name__ == "__main__":
    main()
