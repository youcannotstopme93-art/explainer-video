// The map element: a real coastline drawn from Natural Earth vectors, a route
// that draws itself in the channel's gold, place names in Arabic, and a camera
// that starts wide and closes on the route. It is a layer over the plate — the
// sea is never filled, so the picture underneath keeps showing through.
//
// drawMap(ctx, t, opts) is pure: give it a time and a spec, it paints the frame.

// The zoom ceiling is declared, not typed: config/map_zoom.json says a 256px
// tile at zoom 2 may be upscaled twice, so 2^2 = 4x. The renderer read a literal
// 40x here, which is ten times the declared ceiling — a map could be pushed to a
// scale the tile resolution cannot carry and nothing would stop it.
const MAP_ZOOM = { max_scale_ratio: 4 };
const PUSH_K = 1.7;  // a camera with no destination still pushes a little

const GOLD = "#c9a227";
const GOLD_LIGHT = "#e8c964";
const GOLD_DARK = "#c9a227";
const INK = "#f5f1e6";

// equirectangular with a cosine correction at the centre latitude: cheap, stable,
// and close enough at 1:110m for a 1591 chart
const proj = (lon, lat, c) => {
  const k = Math.cos((c.lat * Math.PI) / 180);
  return [c.x + (lon - c.lon) * k * c.scale, c.y - (lat - c.lat) * c.scale];
};


// Douglas-Peucker on projected pixels: at this scale a real map simplifies the
// shape instead of drawing every 10m wiggle, which is what turned the coast into
// a thorn branch.
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  let maxD = -1, idx = 0;
  const [x1, y1] = pts[0], [x2, y2] = pts[pts.length - 1];
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / len;
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD <= tol) return [pts[0], pts[pts.length - 1]];
  const left = simplify(pts.slice(0, idx + 1), tol);
  const right = simplify(pts.slice(idx), tol);
  return left.slice(0, -1).concat(right);
}
function smooth(pts, passes) {
  let p = pts;
  for (let k = 0; k < passes; k++) {
    if (p.length < 4) return p;
    const out = [];
    for (let i = 0; i < p.length - 1; i++) {
      const [x1, y1] = p[i], [x2, y2] = p[i + 1];
      out.push([x1 * 0.75 + x2 * 0.25, y1 * 0.75 + y2 * 0.25]);
      out.push([x1 * 0.25 + x2 * 0.75, y1 * 0.25 + y2 * 0.75]);
    }
    p = out;
  }
  return p;
}

function projected(ring, cam, tol) {
  const closed = ring.length > 2 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
  const src = closed ? ring.slice(0, -1) : ring;
  const pts = src.map(([lon, lat]) => proj(lon, lat, cam));
  const span = pts.reduce((m, q) => Math.max(m, Math.abs(q[0]), Math.abs(q[1])), 0);
  const passes = span > 2000 ? 2 : 0;
  return simplify(smooth(pts, passes), tol);
}

function rings(geo) {
  const out = [];
  for (const f of geo.features || []) {
    const g = f.geometry;
    if (!g) continue;
    if (g.type === "Polygon") out.push(...g.coordinates);
    else if (g.type === "MultiPolygon") for (const poly of g.coordinates) out.push(...poly);
    else if (g.type === "LineString") out.push(g.coordinates);
    else if (g.type === "MultiLineString") out.push(...g.coordinates);
  }
  return out;
}

function pathLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return L;
}

function pointAt(pts, d) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc + seg >= d) {
      const f = seg ? (d - acc) / seg : 0;
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
    }
    acc += seg;
  }
  return pts[pts.length - 1];
}

/**
 * @param ctx 2d context, already sized 1920x1080
 * @param t seconds into the element
 * @param o {duration, geo, coast, camera:{from,to}, route:[[lon,lat]], labels:[{lon,lat,text,at}]}
 */
export function drawMap(ctx, t, o) {
  const D = o.duration || 5;
  const p = Math.max(0, Math.min(1, t / D));

  /* camera: wide first, then close on the route — and moving for the whole life
   * of the element. It used to be clamped to the middle 70% with a smoothstep on
   * top, which froze the camera for the first and last 15% of every map: measured
   * on the film, that produced 320 identical frames inside map windows (20.9% of
   * them, one run of 41 frames in b12). A documentary camera does not stop in the
   * middle of a move; it keeps a constant speed, so the projection changes on
   * every frame. */
  const cp = Math.max(0, Math.min(1, p));
  // a bounded panel: the map lives inside a rectangle, never over the whole
  // frame, with a soft local scrim under it so the plate darkens only there
  /* A panel may be declared as a rectangle (x, y, w, h) or with its centre
   * (cx, cy). Reading cx from a rectangle gave NaN, and the soft pool under the
   * chart then called createRadialGradient with a non-finite value, which threw
   * and killed the whole chunk — the render stopped on the map's last five
   * seconds for three attempts in a row. */
  const P = o.panel ? (() => {
    const q = o.panel;
    const w = Number(q.w), h = Number(q.h);
    const x = Number(q.x ?? q.x0 ?? 0), y = Number(q.y ?? q.y0 ?? 0);
    return { ...q, x0: x, y0: y, x1: x + w, y1: y + h, w, h,
      cx: Number.isFinite(Number(q.cx)) ? Number(q.cx) : x + w / 2,
      cy: Number.isFinite(Number(q.cy)) ? Number(q.cy) : y + h / 2 };
  })() : null;
  /* Two styles, one geometry. "satellite" is the warm sepia land on a dark sea
   * that the first cuts used; "contour" is the same coastline drawn as a dark
   * chart with a pale graticule and a cold coast line, so two maps in one film
   * do not look like the same map twice. Both keep the gold route and markers:
   * the type layer stays gold whatever the chart does. */
  const ST = o.style === "contour"
    ? { land: "rgba(9,20,30,1)", landAlpha: P ? 0.78 : 0.70, coast: "rgba(158,206,232,0.95)",
        river: "rgba(126,182,220,1)", grid: "rgba(150,200,225,0.16)" }
    : { land: "rgba(104,84,52,1)", landAlpha: P ? 0.40 : 0.36, coast: "rgba(240,212,122,1)",
        river: "rgba(120,196,238,1)", grid: null };
  const fit = P ? P.h / 1080 : 1;
  const effW = P ? P.w : 1920, effH = P ? P.h : 1080;

  /* A map with no `from` used to throw and take the whole block down (b24:
   * camera {fill: 0.36}). The frame it needs is already in the data: the imagery
   * bounds give the centre, and the panel width over the window's span gives the
   * scale, so a camera that names no start still resolves. */
  let from = o.camera && o.camera.from;
  if (!from) {
    const b = (o.imagery && o.imagery.bounds) || null;
    if (!b) throw new Error("map element names no camera and carries no imagery bounds");
    const spanLon = Math.max(1e-6, Number(b.east) - Number(b.west));
    from = { lon: (Number(b.west) + Number(b.east)) / 2, lat: (Number(b.south) + Number(b.north)) / 2,
      scale: ((P ? P.w : 1200) / spanLon) * (Number((o.camera || {}).fill) || 1) };
  }
  let to = o.camera.to || {};
  // a camera that names no destination still has to resolve: falling back to
  // the start point with a slow push keeps a map on screen instead of NaN.
  if (to.lon == null || to.lat == null || to.scale == null) {
    to = { lon: to.lon ?? from.lon, lat: to.lat ?? from.lat, scale: to.scale ?? from.scale * PUSH_K, auto: to.auto };
  }
  // auto framing: close in on the route but keep the whole of it on screen, so
  // the story never runs off the edge of the panel
  if (to.auto && (o.route || []).length > 1) {
    const lons = o.route.map((r) => r[0]), lats = o.route.map((r) => r[1]);
    const minLon = Math.min(...lons), maxLon = Math.max(...lons);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const cLon = (minLon + maxLon) / 2, cLat = (minLat + maxLat) / 2;
    const k = Math.cos((cLat * Math.PI) / 180);
    const spanX = Math.max(1e-3, (maxLon - minLon) * k), spanY = Math.max(1e-3, maxLat - minLat);
    const fill = o.camera.fill ?? 0.74;
    const scale = Math.min((fill * effW) / spanX, (fill * effH) / spanY) / fit;
    to = { lon: cLon, lat: cLat, scale: Math.min(scale, from.scale * MAP_ZOOM.max_scale_ratio) };
  }
  const cam = {
    lon: from.lon + (to.lon - from.lon) * cp,
    lat: from.lat + (to.lat - from.lat) * cp,
    scale: (from.scale + (to.scale - from.scale) * cp) * fit,
    x: P ? P.cx : 960, y: P ? P.cy : 540,
  };
  // the panel opens and closes with the map: 0.4 s in, 0.4 s out, together
  const fade = P ? Math.max(0, Math.min(1, t / 0.4, (D - t) / 0.4)) : 1;
  const frame = ctx;
  let off = null, octx = null;
  if (P && fade > 0) {
    off = layerFor(frame.canvas.width, frame.canvas.height);
    octx = off.getContext("2d");
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, off.width, off.height);
    ctx = octx;
  }
  if (P && fade > 0) {
    const r = P.radius ?? 28;
    const x0 = P.cx - P.w / 2, y0 = P.cy - P.h / 2;
    const panelPath = () => {
      ctx.beginPath();
      ctx.moveTo(x0 + r, y0);
      ctx.arcTo(x0 + P.w, y0, x0 + P.w, y0 + P.h, r);
      ctx.arcTo(x0 + P.w, y0 + P.h, x0, y0 + P.h, r);
      ctx.arcTo(x0, y0 + P.h, x0, y0, r);
      ctx.arcTo(x0, y0, x0 + P.w, y0, r);
      ctx.closePath();
    };
    ctx.save();
    // the plate inside the panel is softened, so the chart sits on quiet ground
    if (P.blur) {
      ctx.filter = `blur(${P.blur}px)`;
      ctx.drawImage(frame.canvas, 0, 0);
      ctx.filter = "none";
    }
    // the ground under the chart is a soft pool, not a plate: it fades to nothing
    // before the panel edge, so the clip reads through and no border is visible
    ctx.save();
    const gx = P.cx, gy = P.cy;
    const gr = Math.max(P.w, P.h) * 0.60;
    // a geometry that cannot be drawn is skipped, never thrown: one bad number
    // must not cost the film a chunk
    const drawable = [gx, gy, gr, Math.min(P.w, P.h) * 0.12].every((v) => Number.isFinite(v)) && gr > 0;
    if (!drawable) { ctx.restore(); return; }
    const g = ctx.createRadialGradient(gx, gy, Math.min(P.w, P.h) * 0.12, gx, gy, gr);
    g.addColorStop(0, `rgba(4,10,17,${0.40 * fade})`);
    g.addColorStop(0.55, `rgba(4,10,17,${0.28 * fade})`);
    g.addColorStop(1, "rgba(4,10,17,0)");
    ctx.fillStyle = g;
    panelPath();
    ctx.fill();
    ctx.restore();
    // no box, no cut edge: the chart is drawn on the footage and faded out
    // radially at its extremes, so it never reads as a pasted panel
    ctx.save();
  }

  // the river: it is what says where, not the detail of the bay
  if (o.river && o.river.length > 1) {
    ctx.save();
    ctx.globalAlpha = (P ? 0.92 : 0.85) * fade;
    ctx.strokeStyle = ST.river;
    ctx.lineWidth = P ? 3.4 : 3.0;
    ctx.lineCap = "round";
    ctx.beginPath();
    o.river.forEach(([lo, la], i) => { const q = proj(lo, la, cam); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
    ctx.stroke();
    ctx.restore();
  }

  /* the contour style's graticule: a pale lattice under the coastline, drawn on
     the same projection so it moves with the camera and never slides */
  if (ST.grid) {
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = ST.grid;
    ctx.lineWidth = 1;
    const span = 12;
    for (let lon = -180; lon <= 180; lon += span) {
      ctx.beginPath();
      for (let lat = -80; lat <= 80; lat += 4) { const q = proj(lon, lat, cam); lat === -80 ? ctx.moveTo(q[0], q[1]) : ctx.lineTo(q[0], q[1]); }
      ctx.stroke();
    }
    for (let lat = -80; lat <= 80; lat += span) {
      ctx.beginPath();
      for (let lon = -180; lon <= 180; lon += 4) { const q = proj(lon, lat, cam); lon === -180 ? ctx.moveTo(q[0], q[1]) : ctx.lineTo(q[0], q[1]); }
      ctx.stroke();
    }
    ctx.restore();
  }

  const TOL = 2.0;
  // the land: the polygon itself in a muted sepia, so the eye has figure and ground
  ctx.save();
  ctx.globalAlpha = ST.landAlpha * fade;
  ctx.fillStyle = ST.land;
  for (const r of rings(o.geo)) {
    const pts = projected(r, cam, TOL);
    if (pts.length < 3) continue;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fill("evenodd");
  }
  ctx.restore();

  // one plain gold line: the shape carries the map, not the glow
  ctx.save();
  ctx.globalAlpha = (P ? 0.95 : 0.88) * fade;
  ctx.strokeStyle = ST.coast;
  ctx.lineWidth = P ? 1.8 : 1.5;
  const coastRings = rings(o.coast);
  for (const r of coastRings) {
    const pts = projected(r, cam, 2.2);
    if (pts.length < 2) continue;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }
  ctx.restore();

  // the route draws itself: from 25% to 85% of the element's life
  const route = (o.route || []).map(([lon, lat]) => proj(lon, lat, cam));
  if (route.length > 1) {
    const draw = Math.max(0, Math.min(1, (p - 0.25) / 0.6));
    const L = pathLength(route);
    const head = pointAt(route, L * draw);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = GOLD_LIGHT;
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(201,162,39,0.65)";
    ctx.shadowBlur = 14;
    const traceRoute = () => {
      ctx.beginPath();
      ctx.moveTo(route[0][0], route[0][1]);
      let acc = 0;
      for (let i = 1; i < route.length; i++) {
        const seg = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
        if (acc + seg <= L * draw) { ctx.lineTo(route[i][0], route[i][1]); acc += seg; }
        else { ctx.lineTo(head[0], head[1]); break; }
      }
    };
    /* a route that would cross the title block is held out of the block's own
     * rectangle and drawn around it, so the map still shows the whole journey */
    if (Array.isArray(o.routeGap) && o.routeGap.length >= 2) {
      const [gTop, gBot] = o.routeGap;
      const gL = o.routeGap.length > 3 ? o.routeGap[2] : 0;
      const gR = o.routeGap.length > 3 ? o.routeGap[3] : 1920;
      for (const [rx, ry, rw, rh] of [[0, 0, 1920, gTop], [0, gBot, 1920, 1080 - gBot],
                                      [0, gTop, gL, gBot - gTop], [gR, gTop, 1920 - gR, gBot - gTop]]) {
        if (rw < 2 || rh < 2) continue;
        ctx.save();
        ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
        traceRoute(); ctx.stroke();
        ctx.restore();
      }
    } else { traceRoute(); ctx.stroke(); }
    // the head of the route
    if (draw > 0.02) {
      ctx.fillStyle = GOLD_LIGHT;
      ctx.beginPath();
      ctx.arc(head[0], head[1], 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // a marked point: the thing that makes it a map and not a drawing
  for (const mk of o.markers || []) {
    const [mx2, my2] = proj(mk.lon, mk.lat, cam);
    const on = Math.min(1, Math.max(0, (p - (mk.at || 0.2)) / 0.18));
    if (on <= 0) continue;
    ctx.save(); ctx.globalAlpha = on;
    ctx.beginPath(); ctx.arc(mx2, my2, 9, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(240,206,104,1)"; ctx.fill();
    ctx.beginPath(); ctx.arc(mx2, my2, 20, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(240,206,104,0.9)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  // labels: each appears as the route reaches it, never before
  for (const lb of o.labels || []) {
    const [px0, py0] = proj(lb.lon, lb.lat, cam);
    let x = px0 + (lb.dx || 0), y = py0 + (lb.dy || 0);
    /* the title band is off limits and so is the frame edge: a name that lands
     * in either is moved, never cut and never left on top of the type. The band
     * starts at 740 on a 1080 frame — the title's own ink begins at 773. */
    const TITLE_TOP = 740;
    if (y > TITLE_TOP) y = TITLE_TOP;
    if (y < 62) y = 62;
    x = Math.max(70, Math.min(1850, x));
    // a name never runs under the panel's soft edge
    if (P) {
      const pad = (P.feather ?? 26) + 78;
      x = Math.max(P.cx - P.w / 2 + pad, Math.min(P.cx + P.w / 2 - pad, x));
      y = Math.max(P.cy - P.h / 2 + pad, Math.min(P.cy + P.h / 2 - pad, y));
    }
    const at = lb.at != null ? lb.at : 0.5;
    const a = Math.max(0, Math.min(1, (p - at) / 0.08));
    if (a <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = a * fade;
    ctx.font = "700 28px AmiriX, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const m = ctx.measureText(lb.text);
    const descent = m.actualBoundingBoxDescent || 12;
    const ty = y - 12 + descent;          // one baseline for the whole name
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(0,0,0,0.95)";
    ctx.strokeText(lb.text, x, ty);
    /* D15 reaches the map too: a place name is gold like every other string on
     * screen. It was the last white ink in the film, and the gold check only
     * read elements.js, so no test ever saw it. */
    const gw = Math.max(60, ctx.measureText(lb.text).width / 2);
    const lg = ctx.createLinearGradient(x - gw, ty, x + gw, ty);
    lg.addColorStop(0, GOLD_DARK); lg.addColorStop(1, GOLD_LIGHT);
    ctx.fillStyle = lg;
    ctx.fillText(lb.text, x, ty);
    // the gold rule sits under the deepest descender, never through it,
    // and it is shorter than the name so the name reads as ruled, not crossed

    // the name is tied to its point by a thin rule, never floating loose
    const ax = proj(lb.lon, lb.lat, cam);
    ctx.strokeStyle = "rgba(232,198,90,0.95)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ax[0], ax[1]);
    ctx.lineTo(x + (x < ax[0] ? m.width / 2 : -m.width / 2), ty - 4);
    ctx.stroke();
    ctx.restore();
  }
  if (P && fade > 0) {
    ctx.restore();
    // a feathered mask: the layer fades out over the last stretch of the panel,
    // so there is no cut edge where the chart meets the picture
    const feather = P.feather ?? 110;
    octx.save();
    octx.globalCompositeOperation = "destination-in";
    octx.filter = `blur(${feather}px)`;
    const cxp = P.cx, cyp = P.cy;
    const rx = P.w * 0.52, ry = P.h * 0.58;
    const gm = null;
    octx.save();
    octx.globalCompositeOperation = "destination-in";
    octx.filter = `blur(${feather}px)`;
    octx.fillStyle = `rgba(255,255,255,${fade})`;
    octx.fillRect(P.cx - P.w / 2 + feather, P.cy - P.h / 2 + feather, P.w - 2 * feather, P.h - 2 * feather);
    octx.filter = "none";
    octx.restore();
    octx.filter = "none";
    octx.restore();
    frame.drawImage(off, 0, 0);
    ctx = frame;
  }
}

// one reusable layer canvas per size, so a 30 fps render is not allocating
let LAYER = null;
function layerFor(w, h) {
  if (!LAYER || LAYER.width !== w || LAYER.height !== h) {
    LAYER = (typeof OffscreenCanvas !== "undefined")
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement("canvas"), { width: w, height: h });
  }
  return LAYER;
}

// where the chart sits when nothing else says: 80% of the frame's width, low
// enough to clear the title band, softened so the plate does not fight it
export const MAP_PANEL = { cx: 960, cy: 560, w: 1440, h: 720, radius: 34, scrim: 0.97, blur: 0, feather: 72 };

export const MAP_DEFAULTS = {
  duration: 5,
  camera: { from: { lon: 0, lat: 20, scale: 9 }, to: { lon: 0, lat: 20, scale: 30 } },
  route: [],
  labels: [],
};
