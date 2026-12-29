// The map element: a real coastline drawn from Natural Earth vectors, a route
// that draws itself in the channel's gold, place names in Arabic, and a camera
// that starts wide and closes on the route. It is a layer over the plate — the
// sea is never filled, so the picture underneath keeps showing through.
//
// drawMap(ctx, t, opts) is pure: give it a time and a spec, it paints the frame.

const GOLD = "#c9a227";
const GOLD_LIGHT = "#e8c964";
const INK = "#f5f1e6";

// equirectangular with a cosine correction at the centre latitude: cheap, stable,
// and close enough at 1:110m for a 1591 chart
const proj = (lon, lat, c) => {
  const k = Math.cos((c.lat * Math.PI) / 180);
  return [c.x + (lon - c.lon) * k * c.scale, c.y - (lat - c.lat) * c.scale];
};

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

  // camera: wide first, then close on the route
  const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  const cp = ease(Math.max(0, Math.min(1, (p - 0.15) / 0.7)));
  // a bounded panel: the map lives inside a rectangle, never over the whole
  // frame, with a soft local scrim under it so the plate darkens only there
  const P = o.panel || null;
  const fit = P ? P.h / 1080 : 1;
  const effW = P ? P.w : 1920, effH = P ? P.h : 1080;

  const from = o.camera.from;
  let to = o.camera.to;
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
    to = { lon: cLon, lat: cLat, scale: Math.min(scale, from.scale * 40) };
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
    // the sea: the panel carries its own dark ground, the plate is not read through it
    ctx.save();
    ctx.fillStyle = `rgba(4,10,17,${0.97 * fade})`;
    panelPath();
    ctx.fill();
    ctx.restore();
    // everything the map draws stays inside the panel, cut far enough in that
    // the cut lands under the feathered edge
    const inset = (P.feather ?? 28) * 1.3;
    const ir = P.radius ?? 28;
    const ix = x0 + inset, iy = y0 + inset, iw = P.w - inset * 2, ih = P.h - inset * 2;
    ctx.beginPath();
    ctx.moveTo(ix + ir, iy);
    ctx.arcTo(ix + iw, iy, ix + iw, iy + ih, ir);
    ctx.arcTo(ix + iw, iy + ih, ix, iy + ih, ir);
    ctx.arcTo(ix, iy + ih, ix, iy, ir);
    ctx.arcTo(ix, iy, ix + iw, iy, ir);
    ctx.closePath();
    ctx.clip();
  }

  // land: a dark wash, so the plate still shows through; coastline: a fine line
  const land = rings(o.geo);
  ctx.save();
  ctx.globalAlpha = P ? 0.97 * fade : 0.28;
  ctx.fillStyle = P ? "rgba(17,38,58,0.98)" : "rgba(10,26,40,0.95)";
  for (const r of land) {
    ctx.beginPath();
    for (let i = 0; i < r.length; i++) {
      const [x, y] = proj(r[i][0], r[i][1], cam);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = (P ? 0.95 : 0.62) * fade;
  ctx.strokeStyle = P ? "rgba(233,203,110,0.92)" : "rgba(232,201,100,0.78)";
  ctx.lineWidth = P ? 2.2 : 1.3;
  for (const r of rings(o.coast)) {
    ctx.beginPath();
    for (let i = 0; i < r.length; i++) {
      const [x, y] = proj(r[i][0], r[i][1], cam);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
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
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(201,162,39,0.65)";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(route[0][0], route[0][1]);
    let acc = 0;
    for (let i = 1; i < route.length; i++) {
      const seg = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
      if (acc + seg <= L * draw) { ctx.lineTo(route[i][0], route[i][1]); acc += seg; }
      else { ctx.lineTo(head[0], head[1]); break; }
    }
    ctx.stroke();
    // the head of the route
    if (draw > 0.02) {
      ctx.fillStyle = GOLD_LIGHT;
      ctx.beginPath();
      ctx.arc(head[0], head[1], 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // labels: each appears as the route reaches it, never before
  for (const lb of o.labels || []) {
    const [px0, py0] = proj(lb.lon, lb.lat, cam);
    let x = px0 + (lb.dx || 0), y = py0 + (lb.dy || 0);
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
    ctx.font = "700 42px AmiriX, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const m = ctx.measureText(lb.text);
    const descent = m.actualBoundingBoxDescent || 12;
    const ty = y - 26 + descent;          // one baseline for the whole name
    ctx.lineWidth = 8;
    ctx.strokeStyle = "rgba(6,12,20,0.92)";
    ctx.strokeText(lb.text, x, ty);
    ctx.fillStyle = INK;
    ctx.fillText(lb.text, x, ty);
    // the gold rule sits under the deepest descender, never through it,
    // and it is shorter than the name so the name reads as ruled, not crossed
    const rw = (m.width * (lb.rule ?? 0.74)) / 2;
    const ry = ty + descent + 9;
    ctx.strokeStyle = GOLD_LIGHT;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - rw, ry);
    ctx.lineTo(x + rw, ry);
    ctx.stroke();
    ctx.restore();
  }
  if (P && fade > 0) {
    ctx.restore();
    // a feathered mask: the layer fades out over the last stretch of the panel,
    // so there is no cut edge where the chart meets the picture
    const feather = P.feather ?? 28;
    octx.save();
    octx.globalCompositeOperation = "destination-in";
    octx.filter = `blur(${feather}px)`;
    octx.fillStyle = `rgba(255,255,255,${fade})`;
    octx.beginPath();
    const rr = P.radius ?? 28;
    const bx = P.cx - P.w / 2, by = P.cy - P.h / 2;
    octx.moveTo(bx + rr, by);
    octx.arcTo(bx + P.w, by, bx + P.w, by + P.h, rr);
    octx.arcTo(bx + P.w, by + P.h, bx, by + P.h, rr);
    octx.arcTo(bx, by + P.h, bx, by, rr);
    octx.arcTo(bx, by, bx + P.w, by, rr);
    octx.closePath();
    octx.fill();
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
export const MAP_PANEL = { cx: 960, cy: 636, w: 1536, h: 792, radius: 30, scrim: 0.97, blur: 0, feather: 26 };

export const MAP_DEFAULTS = {
  duration: 5,
  camera: { from: { lon: 0, lat: 20, scale: 9 }, to: { lon: 0, lat: 20, scale: 30 } },
  route: [],
  labels: [],
};
