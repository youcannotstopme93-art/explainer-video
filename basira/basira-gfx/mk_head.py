import sys, os, math, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.chdir(os.path.dirname(os.path.abspath(__file__)))
import style2 as S
import reelshots as R
from gfx import W, H, ease_out, ease_in_out, clamp01, seg, radial, add_patch, vignette

GOLD = (255, 196, 96)
out_wd, out_ht = W, H
WHITE = (255, 255, 255)
FPS = 30
DUR = 48.52
CUTS = [2.13, 4.27, 6.86, 8.33, 11.97, 15.80, 19.22, 24.97, 29.43, 33.33, 37.10, 39.18]

# ---------------- image helpers ----------------
_cache = {}
def load(name, mw=1274, mh=2266):
    key = (name, mw, mh)
    if key in _cache: return _cache[key]
    if name == 'board':
        rng = np.random.RandomState(7)
        yy, xx = np.mgrid[0:mh, 0:mw].astype(np.float32)
        base = 0.052 + 0.028 * (yy / mh) + 0.010 * np.sin(xx / 97.0)
        r = 1.0 - 0.72 * np.sqrt(((xx - mw * 0.5) / (mw * 0.78)) ** 2 + ((yy - mh * 0.44) / (mh * 0.74)) ** 2)
        base = base * np.clip(r, 0.22, 1.0) + rng.normal(0, 0.005, (mh, mw))
        a = np.dstack([base * 0.97, base * 0.99, base * 1.07]).astype(np.float32)
        _cache[key] = a
        return a
    im = Image.open('__IMGDIR__/' + name).convert('RGB')
    iw, ih = im.size
    sc = max(mw / iw, mh / ih)
    im = im.resize((max(mw, int(iw * sc + 0.5)), max(mh, int(ih * sc + 0.5))), Image.LANCZOS)
    im = im.filter(ImageFilter.UnsharpMask(radius=2.2, percent=85, threshold=2))
    iw, ih = im.size
    left = (iw - mw) // 2; top = (ih - mh) // 2
    im = im.crop((left, top, left + mw, top + mh))
    a = np.array(im, np.float32) / 255.0
    _cache[key] = a
    return a

_VID={}
def vframe(path, t, out_w=W, out_h=H, fps=30, vlen=None):
    key=(path,out_w,out_h,fps,vlen)
    if key not in _VID:
        raw='/tmp/vdec_%d_%d_%d_%s.raw'%(abs(hash(path))%99991,out_w,fps,('x%s'%vlen) if vlen else 'full')
        if (not os.path.exists(raw)) or os.path.getsize(raw)<out_w*out_h*3*10:
            import subprocess
            _pre=['-ss','0']+ (['-t',str(vlen)] if vlen else [])
            subprocess.run(['ffmpeg','-v','error','-y']+_pre+['-i',path,'-vf',
                            'scale=%d:%d:flags=lanczos,fps=%d'%(out_w,out_h,fps),
                            '-f','rawvideo','-pix_fmt','rgb24',raw],check=True)
        n=os.path.getsize(raw)//(out_w*out_h*3)
        _VID[key]=(np.memmap(raw,dtype=np.uint8,mode='r',shape=(n,out_h,out_w,3)),n)
    arr,n=_VID[key]
    f=int(round(t*fps))
    f=max(0,min(n-1,f))
    return np.asarray(arr[f],np.float32)/255.0

def cam(name, t, p, out_w=W, out_h=H):
    """crop a moving window out of the prepped image"""
    _pre = float(p.get('pre', 0))
    if _pre > 0:
        a = load(name, int(out_w * _pre), int(out_h * _pre))
    else:
        a = load(name)
    ah, aw = a.shape[:2]
    z0, z1 = p.get('z', (1.0, 1.06))
    z0 = min(z0, 1.40); z1 = min(z1, 1.40)
    z = z0 + (z1 - z0) * (t if p.get('lz') else ease_in_out(t))
    cw = int(out_w * z); ch = int(out_h * z)
    cw = min(cw, aw); ch = min(ch, ah)
    ax0, ay0 = p.get('a', (0.5, 0.5)); ax1, ay1 = p.get('b', (0.5, 0.5))
    k = p.get('ease', 0)
    tt = ease_in_out(t) if k else t
    fx = ax0 + (ax1 - ax0) * tt; fy = ay0 + (ay1 - ay0) * tt
    x0 = int((aw - cw) * fx); y0 = int((ah - ch) * fy)
    x0 = max(0, min(aw - cw, x0)); y0 = max(0, min(ah - ch, y0))
    sub = a[y0:y0 + ch, x0:x0 + cw]
    im = Image.fromarray((np.clip(sub, 0, 1) * 255).astype(np.uint8)).resize((out_w, out_h), Image.BILINEAR)
    return np.array(im, np.float32) / 255.0

def grade(c, expo=1.0, sat=1.0, warm=0.0, lift=0.0, con=0.0):
    c = c * expo
    if con:
        c = np.clip(c, 0, 1)
        c = 0.42 + (c - 0.42) * (1 + con)
    if sat != 1.0:
        g = c.mean(axis=2, keepdims=True)
        c = g + (c - g) * sat
    if warm:
        c[..., 0] *= (1 + warm * 0.16); c[..., 1] *= (1 + warm * 0.03); c[..., 2] *= (1 - warm * 0.10)
    if lift:
        c = c * (1 - lift) + lift
    return np.clip(c, 0, 1)

def scrim(c, a, top=None, power=1.5, tint=(0.02, 0.02, 0.03)):
    if a <= 0.004: return
    if top is None: top = int(H*0.42)
    ys = np.linspace(0.0, 1.0, H - top, dtype=np.float32)[:, None] ** power
    m = (ys * a)[..., None]
    c[top:, :, :] = c[top:, :, :] * (1 - m) + np.array(tint, np.float32) * m

# ---------------- particles (basira signature) ----------------
_VM = {}
def vignette(c, strength=0.55):
    key = round(strength, 3)
    if key not in _VM:
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        dx = (xx - W / 2) / (W / 2); dy = (yy - H / 2) / (H / 2)
        d = np.sqrt(dx * dx * 0.75 + dy * dy * 0.75)
        _VM[key] = np.clip(1 - strength * np.clip(d - 0.35, 0, 1) ** 1.6, 0, 1)[..., None]
    c *= _VM[key]

def dust(c, t, seed, n=170, alpha=0.5, drift=1.0, size=(1, 3), col=(1.0, 0.88, 0.7)):
    rng = np.random.default_rng(seed)
    xs = rng.uniform(0, W, n); ys = rng.uniform(0, H, n)
    sp = rng.uniform(12, 70, n) * drift
    rr = rng.uniform(size[0], size[1], n); ph = rng.uniform(0, 6.28, n)
    xx = ((xs + sp * t * 0.9 + 26 * np.sin(t * 0.8 + ph)) % W).astype(np.int32)
    yy = ((ys - sp * t * 0.35 + 18 * np.cos(t * 0.55 + ph)) % H).astype(np.int32)
    a = alpha * (0.35 + 0.65 * np.abs(np.sin(t * 0.7 + ph))) * 0.10
    colv = np.array(col, np.float32)
    np.add.at(c, (yy, xx), a[:, None] * colv)
    big = rr > 1.9
    if big.any():
        np.add.at(c, (np.clip(yy[big] + 1, 0, H - 1), xx[big]), a[big, None] * colv * 0.7)

def flash(c, a, col=(1.0, 0.82, 0.6)):
    if a > 0: c += np.array(col, np.float32) * a

# ---------------- titles ----------------
_TM = {}
def _tmask(txt, k, size, max_w):
    key = (txt, k, size, max_w)
    if key in _TM: return _TM[key]
    f = S.fnt(k, size); tw = f.getlength(txt)
    while tw > max_w and size > 10:
        size = int(size * 0.94); f = S.fnt(k, size); tw = f.getlength(txt)
    w = int(tw) + 160; h = int(size * 2.4)
    img = Image.new('L', (w, h), 0); d = ImageDraw.Draw(img)
    d.text((w / 2, h / 2), txt, font=f, fill=255, anchor='mm', direction='rtl', language='ar')
    b = max(3, size // 14)
    sh = np.array(img.filter(ImageFilter.GaussianBlur(b)), np.float32) / 255.0
    arr = np.array(img, np.float32) / 255.0
    _TM[key] = (arr, sh, b)
    return _TM[key]

def ctext(c, txt, k, size, cx, cy, color=(255, 255, 255), alpha=1.0, rtl=True, max_w=None, shadow=0.85):
    if alpha <= 0.004: return
    if max_w is None: max_w = W - 110
    arr, sh, b = _tmask(txt, k, size, max_w)
    h, w = arr.shape
    from gfx import _blend
    if max(color) > 1.0: color = tuple(v / 255.0 for v in color)
    _blend(c, sh * shadow * alpha, int(cx - w / 2), int(cy - h / 2 + b * 0.30), (0, 0, 0))
    _blend(c, arr * alpha, int(cx - w / 2), int(cy - h / 2), color)

S.text = ctext

def title(c, txt, t0, t1, t, size=124, y=1272, color=WHITE, sub=None, subsize=80, suby=None,
          align='c', alpha=1.0, k='ar_b'):
    if not (t0 <= t <= t1 + 0.28): return
    a = alpha * min(1.0, seg(t, t0, t0 + 0.18)) * (1 - seg(t, t1, t1 + 0.28))
    if a <= 0.004: return
    scrim(c, 0.62 * a, top=980)
    dy = int(26 * (1 - ease_out(seg(t, t0, t0 + 0.42))))
    S.text(c, txt, k, size, W // 2, y + dy, color, a, max_w=W - 96)
    if sub:
        S.text(c, sub, 'ar_b', subsize, W // 2, (suby or (y + size * 0.86)) + dy, GOLD, a, max_w=W - 120)

def num(c, txt, t0, t1, t, size=250, y=980, color=GOLD, a_mul=1.0):
    if not (t0 <= t <= t1 + 0.2): return
    a = a_mul * min(1.0, seg(t, t0, t0 + 0.14)) * (1 - seg(t, t1, t1 + 0.2))
    if a <= 0.004: return
    scrim(c, 0.45 * a, top=820)
    sc = 1.0 + 0.06 * (1 - ease_out(seg(t, t0, t0 + 0.5)))
    S.text(c, txt, 'num', int(size * sc), W // 2, y, color, a, rtl=False, max_w=W - 60)

# ---------------- route map ----------------
# schematic: Thebes (bottom right) -> Kharga (middle) -> Siwa (upper left)


def src_frame(c, t, t0, t1, caption, x=90, y=250, w=900, h=1140, alpha=1.0):
    """thin clean source frame around an inset image area"""
    if not (t0 <= t <= t1 + 0.25): return 0.0
    a = alpha * min(1.0, seg(t, t0, t0 + 0.3)) * (1 - seg(t, t1, t1 + 0.25))
    if a <= 0.004: return 0.0
    ln = ease_out(seg(t, t0, t0 + 0.55))
    col = np.array(GOLD, np.float32) / 255.0
    # four thin lines drawing outward from corners
    lw = 3
    for (cx, cy, sx, sy) in ((x, y, 1, 1), (x + w, y, -1, 1), (x, y + h, 1, -1), (x + w, y + h, -1, -1)):
        L = 70 * ln
        xs = int(cx); ys = int(cy)
        xe = int(cx + sx * L); ye = int(cy + sy * L)
        c[min(ys, ys + lw):max(ys, ys + lw), min(xs, xe):max(xs, xe)] += col * a
        c[min(ys, ye):max(ys, ye), min(xs, xs + lw):max(xs, xs + lw)] += col * a
    S.text(c, caption, 'ar_b', 44, x + w // 2, y + h + 54, GOLD, a, max_w=w)
    return a

def _par(name, tt, p):
    """two-layer parallax: plate (slow, wide) + ink (fast, tighter), ink keyed by detail."""
    z0, z1 = p.get('z', (1.0, 1.06))
    a0, a1 = p.get('a', (0.5, 0.5)); b0, b1 = p.get('b', (0.5, 0.5))
    k = 0.40
    pf = {'z': (z0 * 1.20, z1 * 1.20), 'a': (a0, a1), 'b': (b0, b1), 'ease': p.get('ease', 0)}
    pb = {'z': (max(1.0, z0 * 0.99), max(1.0, z1 * 0.99)),
          'a': (0.5 + (a0 - 0.5) * k, 0.5 + (a1 - 0.5) * k),
          'b': (0.5 + (b0 - 0.5) * k, 0.5 + (b1 - 0.5) * k), 'ease': p.get('ease', 0)}
    bg = cam(name, tt, pb); fg = cam(name, tt, pf)
    g = np.maximum(np.abs(np.diff(fg, axis=1))[:-1, :], np.abs(np.diff(fg, axis=0))[:, :-1]).mean(axis=2)
    m = np.clip((g - 0.008) * 16.0, 0, 1)
    mi = Image.fromarray((m * 255).astype(np.uint8)).resize((480, 270), Image.BILINEAR)
    mi = mi.filter(ImageFilter.GaussianBlur(2.2)).resize((out_wd, out_ht), Image.BILINEAR)
    m = np.clip(np.asarray(mi, np.float32) / 255.0 * 1.45, 0, 1)[..., None]
    return bg * (1 - m) + fg * m

def base_shot(name, t, p, t0, t1, g=None, alpha=1.0):
    tt = clamp01((t - t0) / max(0.001, (t1 - t0)))
    if p.get('par'):
        c = _par(name, tt, p)
    else:
        c = cam(name, tt, p)
    if g: c = grade(c, **g)
    _m = float(c.mean())
    if 0.004 < _m < 0.340:
        _gm = max(0.24, math.log(0.340) / math.log(max(_m, 1e-4)))
        c = np.clip(c, 0, 1) ** _gm
    return c

