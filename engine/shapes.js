/* shapes — the vector scenes an illustration draws when footage cannot show the
 * thing itself: an oven, a workshop, a palisade, a colony plan, a grave.
 *
 * Every scene is drawn in the element's own viewBox coordinates (1000 x 620 by
 * default) through the same T() mapping the shapes layer uses, so a scene and a
 * word live in one coordinate space. Each scene builds itself over `prog`
 * (0..1): posts go up one by one, a roof closes, a fire lights. A scene that is
 * only recognisable because a label names it has failed, so nothing here relies
 * on the caption.
 */
const GOLD = "#e8c65a";
const GOLD_D = "#b8892a";
const WOOD = "#8a6a44";
const WOOD_D = "#5d4529";
const INK = "rgba(8,12,16,0.85)";

const line = (ctx, x1, y1, x2, y2, w = 3, color = GOLD) => {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
};
const box = (ctx, x, y, w, h, fill, stroke) => {
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h); }
};

/* one post, tapered, with a pointed top: a palisade reads as a palisade */
function post(ctx, x, base, h, w, k = 1) {
  ctx.save(); ctx.globalAlpha *= k;
  ctx.fillStyle = WOOD;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, base);
  ctx.lineTo(x - w / 2, base - h + w);
  ctx.lineTo(x, base - h);
  ctx.lineTo(x + w / 2, base - h + w);
  ctx.lineTo(x + w / 2, base);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = WOOD_D; ctx.lineWidth = 2; ctx.stroke();
  line(ctx, x - w * 0.18, base - 6, x - w * 0.18, base - h + w * 1.4, 1.4, "rgba(40,28,16,0.55)");
  ctx.restore();
}

export const SCENES = {
  /* a single heavy post, grain and shadow: the thing the settlers found */
  post(ctx, T, prog) {
    const [x, y] = T(500, 560);
    post(ctx, x, y, 420 * Math.min(1, prog * 1.4), 96, 1);
  },

  /* the palisade: posts go up one after another, then the rail ties them */
  fence(ctx, T, prog) {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const k = Math.max(0, Math.min(1, prog * n - i));
      if (k <= 0) continue;
      const [x, y] = T(140 + i * 90, 540);
      post(ctx, x, y, 260 * k, 62, 1);
    }
    const rail = Math.max(0, Math.min(1, prog * 1.6 - 0.6));
    if (rail > 0) {
      const [x1, y1] = T(140, 330), [x2] = T(860, 330);
      line(ctx, x1, y1, x1 + (x2 - x1) * rail, y1, 10, WOOD_D);
    }
  },

  /* a colony house: walls, then roof, then door and window */
  house(ctx, T, prog) {
    const [x0, y0] = T(360, 430), [x1, y1] = T(640, 560);
    box(ctx, x0, y0, x1 - x0, y1 - y0, "rgba(120,92,58,0.92)", WOOD_D);
    const roof = Math.max(0, Math.min(1, prog * 1.6 - 0.35));
    if (roof > 0) {
      const [ax, ay] = T(330, 430), [bx, by] = T(500, 330), [cx2] = T(670, 430);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(ax, ay);
      ctx.lineTo(ax + (bx - ax) * Math.min(1, roof * 2), ay + (by - ay) * Math.min(1, roof * 2));
      if (roof > 0.5) ctx.lineTo(bx + (cx2 - bx) * (roof - 0.5) * 2, by + (ay - by) * (roof - 0.5) * 2);
      ctx.stroke();
    }
    if (prog > 0.6) {
      const [dx, dy] = T(478, 560);
      box(ctx, dx, dy - 74, 44, 74, "rgba(30,22,14,0.9)", GOLD_D);
      const [wx, wy] = T(580, 470);
      box(ctx, wx, wy, 42, 42, "rgba(240,206,104,0.75)", GOLD_D);
    }
  },

  /* the ship: hull, mast, sail — read as a ship before any label */
  ship(ctx, T, prog) {
    const hull = Math.max(0, Math.min(1, prog * 1.5));
    const [hx0, hy] = T(250, 470), [hx1] = T(750, 470), [hxb] = T(500, 545);
    if (hull > 0) {
      ctx.fillStyle = "rgba(96,70,42,0.95)";
      ctx.beginPath();
      ctx.moveTo(hx0, hy);
      ctx.lineTo(hx1, hy);
      ctx.lineTo(hx1 - (hx1 - hx0) * 0.22, hy + (hxb - hy) * hull);
      ctx.lineTo(hx0 + (hx1 - hx0) * 0.22, hy + (hxb - hy) * hull);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD_D; ctx.lineWidth = 3; ctx.stroke();
    }
    const mast = Math.max(0, Math.min(1, prog * 1.8 - 0.3));
    if (mast > 0) {
      const [mx, my] = T(500, 470), [mt] = T(500, 140);
      line(ctx, mx, my, mx, my + (mt - my) * mast, 7, GOLD);
      if (mast > 0.7) {
        const s = (mast - 0.7) / 0.3;
        const [sx0, sy0] = T(400, 200), [sx1, sy1] = T(600, 380);
        ctx.save(); ctx.globalAlpha *= s;
        ctx.fillStyle = "rgba(240,232,210,0.85)";
        ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(sx1, sy0);
        ctx.lineTo(sx1, sy0 + (sy1 - sy0) * 0.9); ctx.lineTo(sx0, sy0 + (sy1 - sy0) * 0.9);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = GOLD_D; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      }
    }
    if (prog > 0.55) {
      const [wx0, wy0] = T(250, 480), [wx1] = T(750, 480);
      line(ctx, wx0, wy0, wx1, wy0, 4, GOLD_D);
    }
  },

  /* the workshop oven: a brick dome, a mouth, and fire inside it */
  oven(ctx, T, prog) {
    const [cx, cy] = T(500, 470);
    const r = 150 * Math.min(1, prog * 1.5);
    if (r > 2) {
      ctx.fillStyle = "rgba(112,74,52,0.95)";
      ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD_D; ctx.lineWidth = 3; ctx.stroke();
      // courses of brick
      for (let i = 1; i <= 3; i++) {
        const rr = r * (0.35 + i * 0.2);
        ctx.beginPath(); ctx.arc(cx, cy, rr, Math.PI, 0);
        ctx.strokeStyle = "rgba(232,198,90,0.35)"; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    if (prog > 0.45) {
      const mw = 64, mh = 74;
      ctx.fillStyle = "rgba(24,16,10,0.95)";
      ctx.fillRect(cx - mw / 2, cy - mh, mw, mh);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.strokeRect(cx - mw / 2, cy - mh, mw, mh);
    }
    if (prog > 0.65) {
      const f = (prog - 0.65) / 0.35;
      const g = ctx.createRadialGradient(cx, cy - 30, 4, cx, cy - 30, 70 * f);
      g.addColorStop(0, "rgba(255,214,120,0.95)"); g.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy - 30, 70 * f, 0, Math.PI * 2); ctx.fill();
    }
  },

  /* fire: three flames that rise and settle */
  fire(ctx, T, prog) {
    const [cx, cy] = T(500, 520);
    const k = Math.min(1, prog * 1.5);
    for (let i = 0; i < 3; i++) {
      const w = 60 - i * 12, h = (150 - i * 26) * k;
      const x = cx + (i - 1) * 46;
      const g = ctx.createLinearGradient(x, cy, x, cy - h);
      g.addColorStop(0, "rgba(255,150,50,0.95)"); g.addColorStop(1, "rgba(255,230,150,0.15)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, cy);
      ctx.quadraticCurveTo(x - w / 2, cy - h * 0.6, x, cy - h);
      ctx.quadraticCurveTo(x + w / 2, cy - h * 0.6, x + w / 2, cy);
      ctx.closePath(); ctx.fill();
    }
    line(ctx, cx - 90, cy, cx + 90, cy, 5, WOOD_D);
  },

  /* a grave: a headstone and the turned earth in front of it */
  grave(ctx, T, prog) {
    const k = Math.min(1, prog * 1.6);
    const [x, y] = T(500, 500);
    ctx.fillStyle = "rgba(120,120,124,0.95)";
    ctx.beginPath();
    ctx.moveTo(x - 70, y); ctx.lineTo(x - 70, y - 150 * k);
    ctx.arc(x, y - 150 * k, 70, Math.PI, 0);
    ctx.lineTo(x + 70, y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD_D; ctx.lineWidth = 3; ctx.stroke();
    if (prog > 0.6) {
      const [ex, ey] = T(500, 545);
      ctx.fillStyle = "rgba(58,40,26,0.95)";
      ctx.beginPath(); ctx.ellipse(ex, ey, 150, 34, 0, 0, Math.PI * 2); ctx.fill();
    }
  },

  /* a barrel: staves and two hoops */
  barrel(ctx, T, prog) {
    const k = Math.min(1, prog * 1.5);
    const [cx, cy] = T(500, 430);
    const h = 260 * k, w = 150, bulge = 26;
    ctx.fillStyle = "rgba(110,80,48,0.95)";
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy - h / 2);
    ctx.quadraticCurveTo(cx - w / 2 - bulge, cy, cx - w / 2, cy + h / 2);
    ctx.lineTo(cx + w / 2, cy + h / 2);
    ctx.quadraticCurveTo(cx + w / 2 + bulge, cy, cx + w / 2, cy - h / 2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD_D; ctx.lineWidth = 3; ctx.stroke();
    for (const t of [0.3, 0.7]) {
      if (k < t) continue;
      ctx.beginPath();
      ctx.ellipse(cx, cy - h / 2 + h * t, w / 2 + bulge * 0.8, 12, 0, 0, Math.PI * 2);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.stroke();
    }
  },

  /* a stand of pines, for a place that is a forest and nothing else */
  treeline(ctx, T, prog) {
    for (let i = 0; i < 7; i++) {
      const k = Math.max(0, Math.min(1, prog * 7 - i));
      if (k <= 0) continue;
      const [x, y] = T(120 + i * 128, 540);
      const h = (200 + (i % 3) * 40) * k;
      ctx.fillStyle = "rgba(34,52,40,0.95)";
      ctx.beginPath();
      ctx.moveTo(x, y - h); ctx.lineTo(x - h * 0.24, y); ctx.lineTo(x + h * 0.24, y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(232,198,90,0.55)"; ctx.lineWidth = 1.6; ctx.stroke();
    }
  },
};

export const SCENE_NAMES = Object.keys(SCENES);
