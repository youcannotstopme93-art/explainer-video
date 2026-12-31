import sys, os, math, json, hashlib, urllib.request
import numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor

TILE_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
CACHE = "/tmp/terrarium"

def tile_xy(lon, lat, z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n
    lat_r = math.radians(max(-85.05, min(85.05, lat)))
    y = (1.0 - math.log(math.tan(lat_r) + 1 / math.cos(lat_r)) / math.pi) / 2.0 * n
    return x, y

def fetch(z, x, y):
    p = os.path.join(CACHE, f"{z}_{x}_{y}.png")
    if not os.path.exists(p):
        with urllib.request.urlopen(TILE_URL.format(z=z, x=x, y=y), timeout=30) as r:
            open(p, "wb").write(r.read())
    return p

def build(west, south, east, north, W, H, z, out_png, out_json, title):
    x0, y0 = tile_xy(west, north, z); x1, y1 = tile_xy(east, south, z)
    tx0, ty0 = int(math.floor(x0)), int(math.floor(y0))
    tx1, ty1 = int(math.floor(x1)), int(math.floor(y1))
    jobs = [(tx, ty) for tx in range(tx0, tx1 + 1) for ty in range(ty0, ty1 + 1)]
    with ThreadPoolExecutor(max_workers=12) as ex:
        list(ex.map(lambda a: fetch(z, a[0], a[1]), jobs))
    cols, rows = tx1 - tx0 + 1, ty1 - ty0 + 1
    mos = np.zeros((rows * 256, cols * 256, 3), np.float64)
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            im = np.asarray(Image.open(os.path.join(CACHE, f"{z}_{tx}_{ty}.png")).convert("RGB"), np.float64)
            mos[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = im
    elev_mos = mos[:, :, 0] * 256.0 + mos[:, :, 1] + mos[:, :, 2] / 256.0 - 32768.0

    # output grid in web mercator y, linear in x
    xs = np.linspace(x0, x1, W)
    ys = np.linspace(y0, y1, H)
    X = (xs - tx0) * 256.0
    Y = (ys - ty0) * 256.0
    Xi = np.clip(X.astype(int), 0, cols * 256 - 1)
    Yi = np.clip(Y.astype(int), 0, rows * 256 - 1)
    elev = elev_mos[np.ix_(Yi, Xi)]

    # metres per output pixel, from the tile grid geometry
    n = 2 ** z
    lon_per_px = 360.0 / (n * 256.0)
    m_lon = lon_per_px * 111320.0 * math.cos(math.radians((south + north) / 2))
    y_merc_px = (y1 - y0) / H * 256.0  # mosaic px per output px
    m_lat = y_merc_px * 156543.03392 * math.cos(math.radians((south + north) / 2)) / n * (256.0 / 256.0)
    m_lat = (north - south) / H * 110540.0

    # hillshade, north-west sun at 45 deg, with a light blur so 30 m noise does not glitter
    zf = elev.astype(np.float64)
    zf = np.where(zf < 0, 0.0, zf)
    dzdx = np.gradient(zf, axis=1) / m_lon * 2.2   # vertical exaggeration: the
    dzdy = np.gradient(zf, axis=0) / m_lat * 2.2   # coastal plain has to read
    az = math.radians(315.0); alt = math.radians(45.0)
    slope = np.arctan(np.hypot(dzdx, dzdy))
    aspect = np.arctan2(-dzdx, dzdy)
    hs = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect)
    hs = np.clip(hs, 0, 1)
    hs2 = np.clip((hs - 0.18) / 0.82, 0, 1)
    hs = 0.46 + 0.92 * hs2          # relief lives between 0.46 and 1.38

    land = elev > 0.5
    # hypsometric ramp (metres -> RGB), coastal pale to upland gold to pale summits
    stops = [(0, (96, 92, 66)), (8, (112, 104, 72)), (60, (132, 112, 70)),
             (180, (150, 118, 66)), (340, (178, 138, 76)), (700, (208, 166, 102)), (1600, (236, 210, 158))]
    e = np.clip(zf, 0, 1600)
    tint = np.zeros((H, W, 3))
    for i in range(3):
        tint[:, :, i] = np.interp(e, [s[0] for s in stops], [s[1][i] for s in stops])
    land_rgb = np.clip(tint * hs[:, :, None], 0, 255)

    # sea: a shelf gradient from the land mask, not from the tiles. Terrarium
    # carries bathymetry only where a tile exists, so a missing tile reads as a
    # black square in open water; a distance field has no tile edges at all.
    m = (~land).astype(np.float64)
    d = m.copy()
    for _ in range(240):
        d = (d + np.roll(d, 1, 0) + np.roll(d, -1, 0) + np.roll(d, 1, 1) + np.roll(d, -1, 1)) / 5.0
    shelf = np.clip(d / 0.97, 0, 1)
    deep = np.array([7, 18, 32], float)
    shallow = np.array([26, 62, 88], float)
    t = (shelf ** 1.7)[:, :, None]
    sea_rgb = shallow * (1 - t) + deep * t
    sea_rgb = np.clip(sea_rgb, 0, 255)

    out = np.where(land[:, :, None], land_rgb, sea_rgb)
    # a soft shore line so the coast reads at a glance
    edge = land ^ np.roll(land, 1, 0) | land ^ np.roll(land, 1, 1)
    out[edge] = out[edge] * 0.35 + np.array([232, 198, 122]) * 0.65

    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")
    img.save(out_png, optimize=True)
    sha = hashlib.sha256(open(out_png, "rb").read()).hexdigest()
    meta = {"file": os.path.basename(out_png), "bounds": [west, south, east, north], "size": [W, H],
            "tile_zoom": z, "tiles": len(jobs), "source": "Mapzen terrarium elevation tiles (S3, public)",
            "elevation": "RGB-encoded metres", "shade": "north-west, 45 deg, hypsometric tint, sea shelf",
            "title": title, "sha256": sha,
            "elev_range": [float(zf.min()), float(zf.max())], "bathy": bool((-elev).max() >= 5)}
    json.dump(meta, open(out_json, "w"), indent=1)
    print(json.dumps(meta))
    return meta

if __name__ == "__main__":
    a = json.loads(sys.argv[1])
    build(**a)
