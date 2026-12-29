import sys, os, json, math
import numpy as np
SPEC=json.load(open(sys.argv[1]))
IMGDIR=SPEC['imgdir']; DUR=SPEC['dur']
head=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mk_head.py')).read().replace("'__IMGDIR__/'", repr(IMGDIR.rstrip("/")+"/"))
head=head.replace("DUR = 48.52","DUR = %r"%DUR)
exec(compile(head,'mk_head','exec'))
SHOTS=SPEC['shots']; TITLES=SPEC.get('titles',[]); NUMS=SPEC.get('nums',[]); CAPS=SPEC.get('caps',[]); GFX=SPEC.get('gfx',[])

def _has_ar(txt):
    return any('\u0600' <= ch <= '\u06FF' or '\u0750' <= ch <= '\u077F' for ch in str(txt))

# ---- tofu gate: never render a spec with a missing glyph -------------------
def _tofu_gate():
    from PIL import Image as _I, ImageDraw as _D, ImageFont as _F
    paths = {'ar_b': 'fonts/Amiri-Bold.ttf', 'num': 'fonts/ArchivoBlack-Regular.ttf',
             'ar_k': 'fonts/NotoKufiArabic-Black.ttf'}
    cache = {}
    def _gb(fp, ch):
        if fp not in cache:
            cache[fp] = _F.truetype(fp, 64)
        im = _I.new('L', (96, 96), 0)
        _D.Draw(im).text((12, 12), ch, font=cache[fp], fill=255)
        return im.tobytes()
    def _miss(fp, txt):
        nd = _gb(fp, '\uffff')
        return [ch for ch in str(txt) if not ch.isspace() and _gb(fp, ch) == nd]
    bad = []
    def _chk(tag, txt, fp):
        if txt is None or str(txt) == '':
            return
        m = _miss(fp, txt)
        if m:
            bad.append((tag, str(txt), ''.join(m)))
    for t in TITLES: _chk('title', t.get('txt'), paths['ar_b'])
    for n in NUMS: _chk('nums.label', n.get('label'), paths['ar_b'])
    for cp in CAPS: _chk('cap', cp.get('txt'), paths['ar_b'])
    for g in GFX:
        k = g.get('kind')
        if k in ('counter', 'bar', 'bars2', 'vdepth'): _chk(k + '.label', g.get('label'), paths['ar_b'])
        if k in ('bar', 'vdepth') and g.get('value'):
            _chk(k + '.value', g['value'], paths['ar_b'] if _has_ar(g['value']) else paths['num'])
        if k == 'bars2':
            for row in g.get('rows', []):
                _chk('bars2.row', row[0], paths['ar_b'])
                if len(row) > 2 and row[2]:
                    _chk('bars2.num', row[2], paths['ar_b'] if _has_ar(row[2]) else paths['num'])
        if k == 'line':
            for lb in g.get('labels', []): _chk('line.label', lb[0], paths['ar_b'])
    if bad:
        sys.stderr.write('TOFU GATE: refusing to render, missing glyphs:\n')
        for b in bad:
            sys.stderr.write('   %s  %r  ->  %s\n' % b)
        raise SystemExit(2)

_tofu_gate()

ST=SPEC.get('stinger',{'value':2019,'label':''})
OFF=3.0
CUTS=[s['t0'] for s in SHOTS[1:]]
def shot_at(t):
    for s in SHOTS:
        if s['t0'] <= t < s['t1']: return s
    return SHOTS[-1]

def _fk(txt, k):
    """never draw Arabic with the Latin numeral font (that is what made tofu boxes)"""
    return 'ar_b' if (k == 'num' and _has_ar(txt)) else k

def draw_ring(c, cx, cy, r, prog, alpha):
    if alpha<=0.004: return
    n=max(2,int(140*prog))
    th=np.linspace(-math.pi/2, -math.pi/2+2*math.pi*prog, n)
    xs=(cx+r*np.cos(th)).astype(int); ys=(cy+r*np.sin(th)).astype(int)
    for k in range(len(xs)-1):
        R.line(c, int(xs[k]), int(ys[k]), int(xs[k+1]), int(ys[k+1]), (255,196,96), alpha, 5)
def stinger(t):
    c=np.zeros((H,W,3),np.float32)
    if t<1.0:
        p=clamp01(t/0.85)
        v=int(ST['value'])
        a=min(1.0,seg(t,0.05,0.2))
        S.text(c, f"{v:,}", 'num', 300, W//2, 900, (255,196,96), a, rtl=False, max_w=W-80)
        if ST.get('label'):
            S.text(c, ST['label'], 'ar_b', 72, W//2, 1130, (255,255,255), a, max_w=800)
        if t>0.86:
            fl=0.30*math.exp(-(t-0.86)*7)
            yy,xx=np.mgrid[0:H,0:W]
            g=np.exp(-(((xx-W//2)**2+(yy-900)**2)/(2*(220**2)))).astype(np.float32)
            c=c+fl*g[...,None]
    elif t<2.0:
        q=(t-1.0)/1.0
        fade=1-clamp01((t-1.72)/0.26)
        draw_ring(c, W//2, 900, 150+40*q, clamp01(q/0.8), min(1.0, q*2.2))
    else:
        q=clamp01((t-2.0)/0.85)
        r=180+1100*ease_out(q)
        yy,xx=np.mgrid[0:H,0:W]
        m=(((xx-W//2)**2+(yy-900)**2)<=r*r).astype(np.float32)
        c=c*(1-m[...,None])+ST['_img']*m[...,None]
        a=1-clamp01((t-2.45)/0.5)
        draw_ring(c, W//2, 900, r, 1.0, max(0.0,a))
    return c
def first_frame():
    s0=SHOTS[0]; p=s0.get('cam',{})
    cam_p=dict(z=tuple(p.get('z',(1.12,1.02))), a=tuple(p.get('a',(0.5,0.5))), b=tuple(p.get('b',(0.5,0.5))))
    c=base_shot(s0['img'], 0.0, cam_p, s0['t0'], s0['t1'], dict(expo=s0.get('expo',0.7), sat=s0.get('sat',0.4), warm=s0.get('warm',0.0), con=s0.get('con',0.24)))
    vignette(c, s0.get('vig',0.7)); return c
ST['_img']=None
def proc_shot(kind,t,t0,t1):
    c=np.zeros((H,W,3),np.float32)
    if kind=='stars':
        rng=np.random.default_rng(5); n=260
        xs=rng.integers(0,W,n); ys=rng.integers(0,H,n); ph=rng.random(n)*6.28
        br=0.35+0.65*(0.5+0.5*np.sin(ph+t*1.6))
        for i in range(n):
            y=int((ys[i]+t*8)%H)
            c[max(0,y-1):y+2, max(0,xs[i]-1):xs[i]+2]+=br[i]*0.9
    elif kind=='grid':
        for y in range(0,H,120):
            R.line(c,0,y,W,y,(255,196,96),0.12,2)
        for x in range(0,W,120):
            R.line(c,x,0,x,H,(255,196,96),0.12,2)
        cx,cy=W//2,900
        for k in range(3):
            R.ring(c,cx,cy,120+k*140,0.5,(255,196,96),3)
    return c

def _band(c,y0,y1,a=0.45,fe=40):
    h=c.shape[0]; ys=np.arange(h)[:,None]
    m=np.clip((ys-y0)/fe,0,1)*np.clip((y1-ys)/fe,0,1)
    c*= (1-a*m)[...,None]
def render_frame(t):
    if ST['_img'] is None: ST['_img']=first_frame()
    if t < 2.0 and not ST.get('off'):
        c=np.clip(stinger(t),0,1)
        R.put_logo(c)
        return c
    t=t
    s=shot_at(t)
    p=s.get('cam',{})
    cam_p=dict(z=tuple(p.get('z',(1.12,1.02))), a=tuple(p.get('a',(0.5,0.5))), b=tuple(p.get('b',(0.5,0.5))))
    if s['img'] in ('stars','grid'):
        c=proc_shot(s['img'],t,s['t0'],s['t1'])
    else:
        c=base_shot(s['img'], t, cam_p, s['t0'], s['t1'], dict(expo=s.get('expo',0.7), sat=s.get('sat',0.4), warm=s.get('warm',0.0), con=s.get('con',0.24)))
    if s.get('src',True) and s['img'] not in ('stars','grid'):
        tw=int(W*0.015); R.line(c, W-60-tw*3, 74, W-60, 74, (255,255,255), 0.55, max(2,tw//2))
        S.text(c, s.get('src_txt','Wikimedia Commons'), 'ar_b', 34, W-60-tw, 108, (255,255,255), 0.55, max_w=520)
    dust(c, t, s.get('seed',11), 120, 0.3, 0.5)
    vignette(c, s.get('vig',0.7))
    for _i,tt in enumerate(TITLES):
        _nx=TITLES[_i+1]['t0'] if _i+1<len(TITLES) else 1e9
        if tt['t0'] <= t <= min(tt['t1']+0.28, _nx-0.02):
            _ty=tt.get('y',1310); _al=min(1.0,(t-tt['t0'])/0.25)
            title(c, tt['txt'], tt['t0'], tt['t1'], t, size=tt.get('size',112), y=_ty, color=tuple(tt.get('color',[255,255,255])))
    for nn in NUMS:
        if nn['t0'] <= t <= nn['t1']:
            p_=seg(t, nn.get('c0',nn['t0']), nn.get('c1',nn['t0']+1.4))
            v=nn['to'] if p_>=0.999 else int(round(nn['to']*ease_out(p_)))
            S.text(c, f"{v:,}", 'num', nn.get('size',240), W//2, nn.get('y',940), tuple(nn.get('color',[255,196,96])), 1.0, rtl=False, max_w=W-60)
            if nn.get('label'):
                S.text(c, nn['label'], 'ar_b', nn.get('lsize',88), W//2, nn.get('y',940)+180, (255,255,255), 1.0, max_w=700)
    for g in GFX:
        if g['t0'] <= t <= g['t1']:
            p=clamp01((t-g['t0'])/max(0.4,g.get('dur',1.6)))
            if g['kind']=='counter':
                v=g['to'] if p>=0.999 else int(round(g['to']*ease_out(p)))
                S.text(c, f"{v:,}", 'num', g.get('size',200), W//2, g.get('y',900), (255,196,96), 1.0, rtl=False, max_w=W-70)
                if g.get('label'):
                    S.text(c, g['label'], 'ar_b', g.get('lsize',74), W//2, g.get('y',900)+150, (255,255,255), 1.0, max_w=760)
            elif g['kind']=='bar':
                bx,by,bw,bh=140,g.get('y',900),800,26
                R.line(c,bx,by,bx+bw,by,(255,255,255),0.35,3)
                R.line(c,bx,by,bx+max(6,int(bw*g.get('frac',1.0)*ease_out(p))),by,(255,196,96),1.0,bh)
                if g.get('label'):
                    S.text(c, g['label'], 'ar_b', g.get('lsize',64), W//2, by-70, (255,255,255), 1.0, max_w=860)
                if g.get('value'):
                    S.text(c, g['value'], _fk(g['value'],'num'), g.get('size',86), W//2, by+78, (255,196,96), 1.0, rtl=_has_ar(g['value']), max_w=560)
            elif g['kind']=='bars2':
                if g.get('label'):
                    S.text(c, g['label'], 'ar_b', g.get('usize',52), W//2, g.get('y',860)-150, (255,255,255), min(1,p*2), max_w=800)
                bx,bw=150,780
                for k,row in enumerate(g['rows']):
                    by=g.get('y',860)+k*210
                    R.line(c,bx,by,bx+bw,by,(255,255,255),0.30,3)
                    R.line(c,bx,by,bx+max(8,int(bw*row[1]*ease_out(p))),by,(255,196,96),1.0,36)
                    S.text(c, row[0], 'ar_b', g.get('lsize',56), W//2, by-64, (255,255,255), 1.0, max_w=620)
                    S.text(c, row[2], _fk(row[2],'num'), g.get('size',62), W//2, by+66, (255,196,96), 1.0, rtl=_has_ar(row[2]), max_w=620)
            elif g['kind']=='vdepth':
                x=g.get('x',W//2); y0=g.get('y0',1200); y1=g.get('y1',700)
                yy=int(y0+(y1-y0)*ease_out(p))
                R.line(c,x,y0,x,yy,(255,255,255),0.40,4)
                R.ring(c,x,yy,15,1.0,(255,196,96),5)
                if g.get('label'):
                    S.text(c, g['label'], 'ar_b', g.get('lsize',64), x, yy-90, (255,255,255), min(1,p*2), max_w=620)
                if g.get('value'):
                    S.text(c, g.get('value'), _fk(g.get('value'),'num'), g.get('size',74), x+180, yy, (255,196,96), min(1,p*2), rtl=_has_ar(g.get('value')), max_w=280)
            elif g['kind']=='line':
                p0=g.get('p0',[200,1300]); p1=g.get('p1',[880,760])
                x0,y0=p0; x1,y1=p1
                R.line(c,x0,y0,x0+(x1-x0)*ease_out(p),y0+(y1-y0)*ease_out(p),(255,196,96),0.95,5)
                R.ring(c,x0,y0,12,1.0,(255,255,255),4)
                if p>0.85: R.ring(c,x1,y1,16,1.0,(255,196,96),5)
                for lb in g.get('labels',[]):
                    S.text(c, lb[0], 'ar_b', 54, lb[1], lb[2], (255,255,255), min(1,p*1.6), max_w=400)
    for cp in CAPS:
        if cp['t0'] <= t <= cp['t1']:
            S.text(c, cp['txt'], 'ar_b', cp.get('size',64), W//2, cp.get('y',1500), tuple(cp.get('color',[255,196,96])), min(1, seg(t, cp['t0'], cp['t0']+0.25)), max_w=940)
    for cut in CUTS:
        dt=t-cut
        if -0.10 <= dt <= 0.10:
            amp=math.sin(math.pi*((dt+0.10)/0.20))*0.20
            c=c*(1+amp)
    R.put_logo(c)
    return np.clip(c,0,1)
def main():
    i0=int(sys.argv[2]); i1=int(sys.argv[3]); out=sys.stdout.buffer
    for i in range(i0,i1):
        out.write((np.clip(render_frame(i/FPS),0,1)*255).astype(np.uint8).tobytes())
if __name__=='__main__': main()
