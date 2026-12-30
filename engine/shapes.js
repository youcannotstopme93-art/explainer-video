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
const GROUND = 560; // the shared ground line, so every scene stands on the same floor

const line = (ctx, x1, y1, x2, y2, w = 3, color = GOLD) => {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
};
const box = (ctx, x, y, w, h, fill, stroke) => {
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h); }
};
/* the contact shadow every object casts, so it sits on the ground and not in
 * front of it */
const shadow = (ctx, cx, y, rx, k = 1, ry = 16) => {
  ctx.save(); ctx.globalAlpha *= 0.45 * k;
  ctx.fillStyle = "rgba(6,10,14,1)";
  ctx.beginPath(); ctx.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
};

/* one post, tapered, with a pointed top: a palisade reads as a palisade */
function post(ctx, x, base, h, w, k = 1) {
  if (h < 4 || k <= 0) return;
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
  // two grain lines, and the cut face catching the light
  line(ctx, x - w * 0.18, base - 6, x - w * 0.18, base - h + w * 1.4, 1.4, "rgba(40,28,16,0.55)");
  line(ctx, x + w * 0.22, base - 10, x + w * 0.22, base - h + w * 1.6, 1.2, "rgba(40,28,16,0.4)");
  line(ctx, x, base - h + 2, x, base - h + w * 0.7, 1.6, "rgba(232,198,90,0.35)");
  ctx.restore();
}

export const SCENES = {
  /* a single heavy post, grain and shadow: the thing the settlers found */
  post(ctx, T, prog) {
    const k = Math.min(1, prog * 1.4);
    const P = (x, y) => T(x, y);
    const [gx, gy] = P(500, GROUND);
    shadow(ctx, gx + 26, gy + 6, 118 * k, 1, 13);
    if (k <= 0) return;
    const [x, y] = P(500, GROUND);
    const h = 400 * k, wTop = 74, wBase = 96;
    // the trunk: wider at the base, so it stands in perspective
    const grad = ctx.createLinearGradient(x - wBase / 2, 0, x + wBase / 2, 0);
    grad.addColorStop(0, "rgba(58,40,24,0.98)");
    grad.addColorStop(0.42, "rgba(104,76,46,0.98)");
    grad.addColorStop(1, "rgba(44,30,18,0.98)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - wBase / 2, y);
    ctx.lineTo(x - wTop / 2, y - h);
    ctx.lineTo(x + wTop / 2, y - h);
    ctx.lineTo(x + wBase / 2, y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(232,198,90,0.55)"; ctx.lineWidth = 2.4; ctx.stroke();
    // grain: curved lines that follow the trunk, thicker near the base
    for (let i = 0; i < 7; i++) {
      const t = (i - 3) / 3.2;
      const x0 = x + t * wBase * 0.42, x1 = x + t * wTop * 0.40;
      ctx.strokeStyle = `rgba(34,22,12,${0.18 + (i % 3) * 0.09})`;
      ctx.lineWidth = 1.2 + (i % 3) * 0.7;
      ctx.beginPath();
      ctx.moveTo(x0, y - 6);
      ctx.bezierCurveTo(x0 + 5, y - h * 0.4, x1 - 4, y - h * 0.7, x1, y - h + 8);
      ctx.stroke();
    }
    // a chiselled notch: the face cut into the post, with its own shadow
    const [nx, ny] = P(500, 372);
    ctx.fillStyle = "rgba(20,13,7,0.92)";
    ctx.beginPath();
    ctx.moveTo(nx - 30, ny - 34); ctx.lineTo(nx + 26, ny - 30);
    ctx.lineTo(nx + 30, ny + 32); ctx.lineTo(nx - 26, ny + 36);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(232,198,90,0.45)"; ctx.lineWidth = 1.6; ctx.stroke();
    // the light that falls on the left edge of the cut
    line(ctx, nx - 30, ny - 34, nx - 26, ny + 36, 2, "rgba(255,224,150,0.35)");
  },

  /* the palisade: posts go up one after another, then the rails tie them */
  fence(ctx, T, prog) {
    const n = 9;
    const [gx, gy] = T(500, GROUND);
    shadow(ctx, gx, gy + 8, 400, Math.min(1, prog * 2), 12);
    for (let i = 0; i < n; i++) {
      const k = Math.max(0, Math.min(1, prog * n - i));
      if (k <= 0) continue;
      const [x, y] = T(140 + i * 90, GROUND);
      post(ctx, x, y, 280 * k, 62, 1);
    }
    const rail = Math.max(0, Math.min(1, prog * 1.6 - 0.6));
    if (rail > 0) {
      const [x1, y1] = T(140, 350), [x2] = T(860, 350);
      line(ctx, x1, y1, x1 + (x2 - x1) * rail, y1, 11, WOOD_D);
      line(ctx, x1, y1 - 5, x1 + (x2 - x1) * rail, y1 - 5, 2, "rgba(232,198,90,0.45)");
    }
    const rail2 = Math.max(0, Math.min(1, prog * 1.6 - 0.9));
    if (rail2 > 0) {
      const [x1, y1] = T(140, 448), [x2] = T(860, 448);
      line(ctx, x1, y1, x1 + (x2 - x1) * rail2, y1, 9, WOOD_D);
    }
  },

  /* a colony house: frame, then gabled roof, then door and windows */
  house(ctx, T, prog) {
    const P = (x, y) => T(x, y);
    const [wx0, wy0] = P(352, 428), [wx1, wy1] = P(648, GROUND);
    const [gx, gy] = P(500, GROUND);
    shadow(ctx, gx, gy + 6, 200, Math.min(1, prog * 2), 14);

    // walls: upright planks, so the wall is timber and not a slab
    const wallK = Math.min(1, prog * 1.6);
    if (wallK > 0) {
      ctx.save(); ctx.globalAlpha *= wallK;
      ctx.fillStyle = "rgba(112,86,56,0.96)";
      ctx.fillRect(wx0, wy0, wx1 - wx0, (wy1 - wy0) * wallK);
      ctx.strokeStyle = WOOD_D; ctx.lineWidth = 3;
      ctx.strokeRect(wx0, wy0, wx1 - wx0, (wy1 - wy0) * wallK);
      for (let x = wx0 + 24; x < wx1 - 8; x += 26) {
        line(ctx, x, wy0 + 6, x, wy0 + (wy1 - wy0) * wallK - 6, 1.4, "rgba(50,34,20,0.5)");
      }
      ctx.restore();
    }

    // the roof: a filled gable with an overhang and shingle courses
    const roof = Math.max(0, Math.min(1, prog * 1.5 - 0.35));
    if (roof > 0) {
      const [ax, ay] = P(322, 438), [bx, by] = P(500, 322), [cx2, cy2] = P(678, 438);
      ctx.save(); ctx.globalAlpha *= Math.min(1, roof * 1.6);
      ctx.fillStyle = "rgba(70,50,32,0.98)";
      ctx.beginPath();
      const midL = [ax + (bx - ax) * Math.min(1, roof * 2), ay + (by - ay) * Math.min(1, roof * 2)];
      ctx.moveTo(ax, ay); ctx.lineTo(midL[0], midL[1]);
      if (roof > 0.5) {
        const f = (roof - 0.5) * 2;
        ctx.lineTo(bx + (cx2 - bx) * f, by + (cy2 - by) * f);
        if (f >= 1) ctx.lineTo(cx2, cy2 + 26);
      }
      ctx.lineTo(ax, ay + 26);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3.5; ctx.stroke();
      if (roof >= 1) {
        // shingle courses running down the slope
        for (let i = 1; i <= 3; i++) {
          const t = i / 4;
          line(ctx, ax + (bx - ax) * t, ay + (by - ay) * t + 6, cx2 + (bx - cx2) * t, cy2 + (by - cy2) * t + 6, 1.4, "rgba(232,198,90,0.28)");
        }
        // the eave shadow the roof throws on the wall
        ctx.fillStyle = "rgba(10,10,12,0.5)";
        ctx.fillRect(wx0, wy0, wx1 - wx0, 16);
      }
      ctx.restore();
    }

    // the chimney on the right slope
    if (roof >= 1) {
      const [cx0, cy0] = P(590, 372);
      box(ctx, cx0, cy0 - 58, 34, 62, "rgba(96,74,58,0.98)", GOLD_D);
      line(ctx, cx0 - 4, cy0 - 58, cx0 + 38, cy0 - 58, 5, GOLD_D);
    }

    // the door, and the two lit windows either side of it
    if (prog > 0.62) {
      const [dx, dy] = P(500, GROUND);
      box(ctx, dx - 30, dy - 92, 60, 92, "rgba(28,20,13,0.96)", GOLD);
      ctx.fillStyle = "rgba(232,198,90,0.85)";
      ctx.beginPath(); ctx.arc(dx + 17, dy - 46, 4, 0, Math.PI * 2); ctx.fill();
      for (const wx of [404, 596]) {
        const [x, y] = P(wx, 470);
        box(ctx, x - 26, y - 26, 52, 52, "rgba(246,206,110,0.72)", GOLD);
        line(ctx, x, y - 26, x, y + 26, 2, "rgba(70,50,30,0.9)");
        line(ctx, x - 26, y, x + 26, y, 2, "rgba(70,50,30,0.9)");
      }
    }
  },

  /* the ship: a hull that rises at the stern, three masts, square sails bellied
   * by the wind, a bowsprit and rigging. It has to read as a ship before any
   * label says so. */
  ship(ctx, T, prog) {
    const P = (x, y) => T(x, y);
    const hullK = Math.max(0, Math.min(1, prog * 1.5));
    const deckY = 452;

    // water
    if (prog > 0.2) {
      const [w0, wy] = P(150, 585), [w1] = P(860, 585);
      ctx.save(); ctx.globalAlpha *= Math.min(1, (prog - 0.2) * 3);
      line(ctx, w0, wy, w1, wy, 3, "rgba(232,198,90,0.45)");
      for (let i = 0; i < 6; i++) {
        const [dx0, dy0] = P(210 + i * 110, 600 + (i % 2) * 8);
        line(ctx, dx0, dy0, dx0 + 46, dy0, 2, "rgba(232,198,90,0.25)");
      }
      ctx.restore();
    }

    // the hull: one closed profile, deck line on top, keel under the waterline
    if (hullK > 0) {
      const [sx, sy] = P(206, deckY + 4);      // stern, top
      const [kx, ky] = P(232, 520);            // stern, waterline
      const [qx, qy] = P(500, 576);            // keel
      const [jx, jy] = P(768, 520);            // bow, waterline
      const [ex, ey] = P(792, deckY - 6);      // bow, top
      ctx.save();
      ctx.globalAlpha *= hullK;
      ctx.fillStyle = "rgba(84,58,34,0.97)";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(500, deckY + 22, ex, ey);   // the deck, slightly hogged
      ctx.lineTo(jx, jy);
      ctx.quadraticCurveTo(qx, qy, kx, ky);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3.5; ctx.stroke();
      // the wale: a second strake line, what makes it a hull and not a shape
      ctx.beginPath();
      ctx.moveTo(kx + 10, ky - 16);
      ctx.quadraticCurveTo(qx, qy - 30, jx - 10, jy - 16);
      ctx.strokeStyle = "rgba(232,198,90,0.55)"; ctx.lineWidth = 2.5; ctx.stroke();
      // the transom at the stern and the stem post at the bow
      line(ctx, sx, sy, kx, ky, 5, "rgba(232,198,90,0.85)");
      line(ctx, ex, ey, jx, jy, 5, "rgba(232,198,90,0.85)");
      // gunports
      for (let i = 0; i < 4; i++) {
        const [px, py] = P(320 + i * 110, deckY + 52);
        ctx.fillStyle = "rgba(16,10,6,0.9)";
        ctx.fillRect(px - 9, py - 9, 18, 18);
        ctx.strokeStyle = "rgba(232,198,90,0.6)"; ctx.lineWidth = 1.6; ctx.strokeRect(px - 9, py - 9, 18, 18);
      }
      ctx.restore();
    }

    // three masts, each with a yard and a square sail bellied forward
    const masts = [[330, 300], [500, 360], [662, 320]];
    for (let i = 0; i < masts.length; i++) {
      const [mx0, mh] = masts[i];
      const k = Math.max(0, Math.min(1, prog * 1.9 - 0.25 - i * 0.1));
      if (k <= 0) continue;
      const [mx, my] = P(mx0, deckY + 6);
      const [mtx, mty] = P(mx0, deckY + 6 - mh);
      line(ctx, mx, my, mx, my + (mty - my) * k, 6, GOLD);
      // the sail: a curved rectangle hanging from a yard, bellying to the right
      if (k > 0.7) {
        const sk = (k - 0.7) / 0.3;
        const sw = 74 + i * 6;
        const top = deckY + 6 - mh + 34;
        const bot = top + mh * 0.52;
        const [y0x, y0y] = P(mx0 - sw, top), [y1x, y1y] = P(mx0 + sw, top);
        const [b0x, b0y] = P(mx0 - sw + 8, bot), [b1x, b1y] = P(mx0 + sw + 8, bot);
        ctx.save(); ctx.globalAlpha *= sk;
        line(ctx, y0x, y0y - 4, y1x, y1y - 4, 4, GOLD_D);      // the yard
        ctx.fillStyle = "rgba(242,234,212,0.9)";
        ctx.beginPath();
        ctx.moveTo(y0x, y0y);
        ctx.quadraticCurveTo((y0x + y1x) / 2 + 26, (y0y + y1y) / 2 + 10, y1x, y1y);
        ctx.lineTo(b1x, b1y);
        ctx.quadraticCurveTo((b0x + b1x) / 2 + 26, (b0y + b1y) / 2 - 6, b0x, b0y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = GOLD_D; ctx.lineWidth = 2; ctx.stroke();
        // the reef band across the sail
        line(ctx, (y0x + b0x) / 2 + 12, (y0y + b0y) / 2, (y1x + b1x) / 2 + 12, (y1y + b1y) / 2, 1.6, "rgba(160,120,50,0.5)");
        ctx.restore();
      }
    }

    // bowsprit and the rigging that holds the masts up
    if (prog > 0.55) {
      const rk = Math.min(1, (prog - 0.55) / 0.3);
      const [px, py] = P(786, deckY - 4), [qx, qy] = P(912, deckY - 74);
      line(ctx, px, py, px + (qx - px) * rk, py + (qy - py) * rk, 5, GOLD);
      const [sx0, sy0] = P(206, deckY + 4), [sx1, sy1] = P(792, deckY - 6);
      const [m1x, m1y] = P(500, deckY - 354);
      ctx.save(); ctx.globalAlpha *= rk;
      line(ctx, sx0, sy0, m1x, m1y, 1.4, "rgba(232,198,90,0.5)");
      line(ctx, sx1, sy1, m1x, m1y, 1.4, "rgba(232,198,90,0.5)");
      // the ensign at the main masthead
      const [fx, fy] = P(500, deckY - 354);
      ctx.fillStyle = "rgba(232,198,90,0.85)";
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 40, fy + 12); ctx.lineTo(fx, fy + 24); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  },

  /* the workshop oven: a brick beehive, an arched mouth, fire inside it */
  oven(ctx, T, prog) {
    const P = (x, y) => T(x, y);
    const k = Math.min(1, prog * 1.5);
    const [gx, gy] = P(500, GROUND);
    shadow(ctx, gx, gy + 6, 190, k, 14);
    const [bx0, by0] = P(346, GROUND);
    const [cx, cy] = P(500, 512);
    const r = 156 * k;
    if (r > 2) {
      // the plinth, then the dome
      ctx.fillStyle = "rgba(78,52,36,0.98)";
      ctx.fillRect(cx - r, cy - 10, r * 2, 58 * k);
      for (let i = 0; i < 9; i++) {           // stone joints in the plinth
        const px = cx - r + (i + 0.5) * (r * 2 / 9);
        line(ctx, px, cy - 8, px, cy + 44 * k, 1.3, "rgba(20,14,9,0.45)");
      }
      const dome = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.55, r * 0.15, cx, cy - 10, r * 1.15);
      dome.addColorStop(0, "rgba(150,102,70,0.98)");
      dome.addColorStop(0.62, "rgba(112,74,50,0.98)");
      dome.addColorStop(1, "rgba(64,42,28,0.98)");
      ctx.fillStyle = dome;
      ctx.beginPath(); ctx.arc(cx, cy - 10, r, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD_D; ctx.lineWidth = 3; ctx.stroke();
      // courses of brick: staggered, so it reads as masonry
      for (let i = 1; i <= 4; i++) {
        const rr = r * (0.24 + i * 0.19);
        ctx.beginPath(); ctx.arc(cx, cy - 10, rr, Math.PI, 0);
        ctx.strokeStyle = "rgba(232,198,90,0.3)"; ctx.lineWidth = 1.8; ctx.stroke();
        const n = 5 + i * 2;
        for (let j = 0; j <= n; j++) {
          const a = Math.PI + (j / n) * Math.PI + (i % 2 ? Math.PI / n / 2 : 0);
          const ax = cx + Math.cos(a) * rr, ay = cy - 10 + Math.sin(a) * rr;
          const bx = cx + Math.cos(a) * (rr + r * 0.19), by = cy - 10 + Math.sin(a) * (rr + r * 0.19);
          line(ctx, ax, ay, bx, by, 1.2, "rgba(60,40,26,0.45)");
        }
      }
      // soot above the mouth: where the smoke has been going for years
      const sg = ctx.createRadialGradient(cx, cy - 20, 8, cx, cy - 20, r * 0.72);
      sg.addColorStop(0, "rgba(14,9,5,0.55)");
      sg.addColorStop(1, "rgba(14,9,5,0)");
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(cx, cy - 20, r * 0.72, Math.PI, 0); ctx.fill();
      // the chimney stub on the crown
      const [chx, chy] = P(500, 366);
      box(ctx, chx - 20, chy - 46, 40, 52, "rgba(108,74,50,0.98)", GOLD_D);
    }
    // the mouth: an arch, with the fire behind it
    if (prog > 0.4) {
      const [mx, my] = P(500, GROUND - 10);
      const mw = 96, mh = 118;
      ctx.fillStyle = "rgba(22,14,8,0.97)";
      ctx.beginPath();
      ctx.moveTo(mx - mw / 2, my);
      ctx.lineTo(mx - mw / 2, my - mh + mw / 2);
      ctx.arc(mx, my - mh + mw / 2, mw / 2, Math.PI, 0);
      ctx.lineTo(mx + mw / 2, my);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.stroke();
    }
    if (prog > 0.6) {
      const f = (prog - 0.6) / 0.4;
      const [fx, fy] = P(500, GROUND - 42);
      const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 90 * f);
      g.addColorStop(0, "rgba(255,220,130,0.95)"); g.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, 90 * f, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 3; i++) {
        const tx = fx + (i - 1) * 24, th = (52 - Math.abs(i - 1) * 16) * f;
        ctx.fillStyle = "rgba(255,178,70,0.9)";
        ctx.beginPath();
        ctx.moveTo(tx - 12, fy + 30);
        ctx.quadraticCurveTo(tx - 6, fy - th * 0.4, tx, fy - th);
        ctx.quadraticCurveTo(tx + 6, fy - th * 0.4, tx + 12, fy + 30);
        ctx.closePath(); ctx.fill();
      }
    }
  },

  /* fire: a dark silhouette, five lit tongues inside it, a hotter core and a
   * bed of embers, with the glow kept at the source. Layers, not a flat icon:
   * the silhouette gives it a body, the tongues give it movement, the embers
   * put it on the ground. */
  fire(ctx, T, prog) {
    const k = Math.min(1, prog * 1.4);
    const [cx, cy] = T(500, 548);
    const S = 1; // sizes are in viewBox units; the scene fit scales the whole thing

    // 1 the light: a warm pool at the base only, never a halo around the drawing
    const glow = ctx.createRadialGradient(cx, cy - 40 * S, 6, cx, cy - 40 * S, 150 * S * k);
    glow.addColorStop(0, "rgba(255,186,86,0.34)");
    glow.addColorStop(0.55, "rgba(255,130,44,0.14)");
    glow.addColorStop(1, "rgba(255,110,30,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy - 40 * S, 150 * S * k, 0, Math.PI * 2); ctx.fill();

    // 2 the silhouette: one dark flame body, wider than the tongues
    ctx.save(); ctx.globalAlpha *= 0.92 * k;
    const sil = ctx.createLinearGradient(cx, cy, cx, cy - 300 * S);
    sil.addColorStop(0, "rgba(96,32,10,0.95)");
    sil.addColorStop(0.6, "rgba(140,54,14,0.9)");
    sil.addColorStop(1, "rgba(90,30,8,0.25)");
    ctx.fillStyle = sil;
    ctx.beginPath();
    ctx.moveTo(cx - 120 * S, cy);
    ctx.bezierCurveTo(cx - 140 * S, cy - 90 * S, cx - 70 * S, cy - 150 * S, cx - 52 * S, cy - 226 * S);
    ctx.bezierCurveTo(cx - 30 * S, cy - 160 * S, cx - 14 * S, cy - 250 * S, cx + 4 * S, cy - 300 * S);
    ctx.bezierCurveTo(cx + 22 * S, cy - 236 * S, cx + 30 * S, cy - 168 * S, cx + 58 * S, cy - 210 * S);
    ctx.bezierCurveTo(cx + 96 * S, cy - 130 * S, cx + 132 * S, cy - 80 * S, cx + 118 * S, cy);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha *= 0.5;
    ctx.strokeStyle = "rgba(150,58,16,0.55)";
    ctx.lineWidth = 10; ctx.lineJoin = "round"; ctx.stroke();
    ctx.restore();

    // 3 the tongues inside the silhouette
    for (let i = 0; i < 5; i++) {
      const w = (76 - Math.abs(i - 2) * 12) * S;
      const h = (196 - Math.abs(i - 2) * 44) * S * k;
      const x = cx + (i - 2) * 40 * S;
      const g = ctx.createLinearGradient(x, cy, x, cy - h);
      g.addColorStop(0, "rgba(255,152,44,0.95)");
      g.addColorStop(0.5, "rgba(255,208,104,0.9)");
      g.addColorStop(1, "rgba(255,246,206,0.06)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, cy);
      ctx.bezierCurveTo(x - w * 0.58, cy - h * 0.42, x - w * 0.16, cy - h * 0.72, x, cy - h);
      ctx.bezierCurveTo(x + w * 0.16, cy - h * 0.72, x + w * 0.58, cy - h * 0.42, x + w / 2, cy);
      ctx.closePath(); ctx.fill();
    }

    // 3b texture: a few darker streaks inside the body, so the fill is not flat
    if (k > 0.6) {
      ctx.save(); ctx.globalAlpha *= 0.28 * Math.min(1, (k - 0.6) / 0.4);
      for (let i = 0; i < 6; i++) {
        const x0 = cx + (-96 + i * 38) * S, y0 = cy - 14 * S;
        const x1 = cx + (-70 + i * 30) * S, y1 = cy - (120 + (i % 3) * 40) * S;
        ctx.strokeStyle = "rgba(70,22,6,0.9)"; ctx.lineWidth = 7; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2 + 10, (y0 + y1) / 2, x1, y1); ctx.stroke();
      }
      ctx.restore();
    }

    // 4 the hotter core, low and small: what makes it read as heat, not paper
    if (k > 0.5) {
      const ck = Math.min(1, (k - 0.5) * 2);
      ctx.save(); ctx.globalAlpha *= ck;
      for (let i = 0; i < 3; i++) {
        const h = (96 - Math.abs(i - 1) * 30) * S;
        const x = cx + (i - 1) * 30 * S;
        const g2 = ctx.createLinearGradient(x, cy - 10, x, cy - h);
        g2.addColorStop(0, "rgba(255,246,214,0.95)");
        g2.addColorStop(1, "rgba(255,222,150,0)");
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.moveTo(x - 20 * S, cy - 6);
        ctx.quadraticCurveTo(x - 6 * S, cy - h * 0.6, x, cy - h);
        ctx.quadraticCurveTo(x + 6 * S, cy - h * 0.6, x + 20 * S, cy - 6);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    // 5 the ground: a log and the embers it is burning down to
    if (prog > 0.5) {
      /* two logs crossed under the fire, not a bar: a bar reads as a shelf */
      const [a0x, a0y] = T(352, 560), [a1x, a1y] = T(648, 542);
      const [b0x, b0y] = T(372, 542), [b1x, b1y] = T(628, 562);
      line(ctx, a0x, a0y, a1x, a1y, 15, "rgba(46,30,18,0.97)");
      line(ctx, b0x, b0y, b1x, b1y, 13, "rgba(34,22,13,0.97)");
      line(ctx, a0x, a0y - 7, a1x, a1y - 7, 3, "rgba(255,150,60,0.30)");
      line(ctx, b0x, b0y - 6, b1x, b1y - 6, 2.4, "rgba(255,140,54,0.22)");
      for (let i = 0; i < 7; i++) {
        const [ex, ey] = T(392 + i * 36, 550 - (i % 2) * 4);
        const r = (7 + (i % 3) * 3) * k;
        const eg = ctx.createRadialGradient(ex, ey, 1, ex, ey, r * 2.4);
        eg.addColorStop(0, "rgba(255,214,130,0.95)");
        eg.addColorStop(1, "rgba(255,110,40,0)");
        ctx.fillStyle = eg;
        ctx.beginPath(); ctx.arc(ex, ey, r * 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 6 a few sparks, so the top of the flame is not a cut edge
    if (prog > 0.75) {
      ctx.save(); ctx.globalAlpha *= (prog - 0.75) / 0.25;
      for (let i = 0; i < 5; i++) {
        const [sx, sy] = T(452 + i * 24, 300 - (i % 3) * 26);
        ctx.fillStyle = "rgba(255,206,120,0.85)";
        ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  },

  /* a grave: a headstone with a cut cross, the mound of turned earth in front,
   * and a wooden marker beside it */
  grave(ctx, T, prog) {
    const P = (x, y) => T(x, y);
    const k = Math.min(1, prog * 1.6);
    const [gx, gy] = P(500, GROUND);
    shadow(ctx, gx, gy + 8, 210, k, 14);
    // the mound first, so the stone stands in front of it
    if (prog > 0.5) {
      const mk = Math.min(1, (prog - 0.5) * 2.4);
      const [ex, ey] = P(500, GROUND + 2);
      ctx.save(); ctx.globalAlpha *= mk;
      ctx.fillStyle = "rgba(62,44,30,0.96)";
      ctx.beginPath(); ctx.ellipse(ex, ey, 190, 40 * mk, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(232,198,90,0.35)"; ctx.lineWidth = 2; ctx.stroke();
      for (let i = 0; i < 7; i++) {
        const [tx, ty] = P(340 + i * 54, GROUND - 6 - (i % 2) * 6);
        line(ctx, tx, ty, tx + 12, ty - 14, 1.6, "rgba(120,150,90,0.7)");
      }
      ctx.restore();
    }
    // the headstone
    const [x, y] = P(500, GROUND - 8);
    ctx.save(); ctx.globalAlpha *= k;
    ctx.fillStyle = "rgba(122,124,128,0.98)";
    ctx.beginPath();
    ctx.moveTo(x - 76, y);
    ctx.lineTo(x - 76, y - 168 * k);
    ctx.arc(x, y - 168 * k, 76, Math.PI, 0);
    ctx.lineTo(x + 76, y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD_D; ctx.lineWidth = 3; ctx.stroke();
    // the stone is stone: mottling, a chipped corner and a shadow side
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - 76, y); ctx.lineTo(x - 76, y - 168 * k);
    ctx.arc(x, y - 168 * k, 76, Math.PI, 0); ctx.lineTo(x + 76, y); ctx.closePath();
    ctx.clip();
    for (let i = 0; i < 26; i++) {
      const sx2 = x - 76 + ((i * 37) % 152), sy2 = y - ((i * 53) % (168 * k));
      ctx.fillStyle = `rgba(${i % 2 ? 40 : 190},${i % 2 ? 44 : 192},${i % 2 ? 46 : 196},0.10)`;
      ctx.beginPath(); ctx.ellipse(sx2, sy2, 9 + (i % 5) * 4, 5 + (i % 4) * 3, i, 0, Math.PI * 2); ctx.fill();
    }
    const sh = ctx.createLinearGradient(x + 20, 0, x + 80, 0);
    sh.addColorStop(0, "rgba(10,10,12,0)"); sh.addColorStop(1, "rgba(10,10,12,0.45)");
    ctx.fillStyle = sh; ctx.fillRect(x, y - 250, 80, 250);
    ctx.restore();
    // a chipped corner, so it is not a clean vector rectangle
    ctx.fillStyle = "rgba(24,26,28,0.9)";
    ctx.beginPath();
    ctx.moveTo(x - 76, y - 40); ctx.lineTo(x - 60, y - 52); ctx.lineTo(x - 62, y - 30); ctx.closePath(); ctx.fill();
    // a cut cross, so it reads as a grave and not a standing stone
    if (prog > 0.7) {
      const ck = Math.min(1, (prog - 0.7) / 0.2);
      ctx.save(); ctx.globalAlpha *= ck;
      const [ccx, ccy] = P(500, 372);
      line(ctx, ccx, ccy - 46, ccx, ccy + 46, 9, "rgba(60,58,56,0.95)");
      line(ctx, ccx - 30, ccy - 14, ccx + 30, ccy - 14, 9, "rgba(60,58,56,0.95)");
      ctx.restore();
    }
    // the wooden marker leaning at the side
    if (prog > 0.85) {
      const mk = Math.min(1, (prog - 0.85) / 0.15);
      ctx.save(); ctx.globalAlpha *= mk;
      const [ax, ay] = P(690, GROUND - 6), [bx, by] = P(676, GROUND - 156);
      line(ctx, ax, ay, bx, by, 12, WOOD_D);
      line(ctx, bx - 34, by + 34, bx + 34, by + 46, 9, WOOD_D);
      ctx.restore();
    }
    ctx.restore();
  },

  /* a barrel: staves, two hoops, and the stave ends visible on the head */
  barrel(ctx, T, prog) {
    const P = (x, y) => T(x, y);
    const k = Math.min(1, prog * 1.5);
    const [cx, cy] = P(500, 430);
    const h = 270 * k, w = 152, bulge = 28;
    const [gx, gy] = P(500, GROUND);
    shadow(ctx, gx, gy + 4, 120, k, 12);
    ctx.save(); ctx.globalAlpha *= k;
    ctx.fillStyle = "rgba(110,80,48,0.98)";
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy - h / 2);
    ctx.quadraticCurveTo(cx - w / 2 - bulge, cy, cx - w / 2, cy + h / 2);
    ctx.lineTo(cx + w / 2, cy + h / 2);
    ctx.quadraticCurveTo(cx + w / 2 + bulge, cy, cx + w / 2, cy - h / 2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD_D; ctx.lineWidth = 3; ctx.stroke();
    // staves: vertical seams that follow the bulge
    for (let i = -2; i <= 2; i++) {
      const t = i / 2.6;
      const off = Math.sin((t + 1) * Math.PI / 2) * bulge * 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + t * w / 2, cy - h / 2);
      ctx.quadraticCurveTo(cx + t * w / 2 + off, cy, cx + t * w / 2, cy + h / 2);
      ctx.strokeStyle = "rgba(52,34,20,0.55)"; ctx.lineWidth = 1.8; ctx.stroke();
    }
    // the two iron hoops, hugging the staves at their own height
    const halfAt = (u) => {
      const a = -w / 2, c = -w / 2 - bulge;
      return Math.abs((1 - u) * (1 - u) * a + 2 * u * (1 - u) * c + u * u * a);
    };
    for (const t of [0.24, 0.76]) {
      const yy = cy - h / 2 + h * t;
      const wide = halfAt(t) + 1.5;
      ctx.beginPath(); ctx.ellipse(cx, yy, wide, 13, 0, 0, Math.PI * 2);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.stroke();
    }
    // the head: the ends of the staves in a ring
    ctx.beginPath(); ctx.ellipse(cx, cy - h / 2, w / 2, 15, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(138,102,62,0.98)"; ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      line(ctx, cx + Math.cos(a) * 12, cy - h / 2 + Math.sin(a) * 4, cx + Math.cos(a) * (w / 2 - 4), cy - h / 2 + Math.sin(a) * 12, 1.4, "rgba(52,34,20,0.6)");
    }
    ctx.restore();
  },

  /* a stand of pines, for a place that is a forest and nothing else */
  treeline(ctx, T, prog) {
    const [gx, gy] = T(500, GROUND);
    shadow(ctx, gx, gy + 6, 420, Math.min(1, prog * 2), 12);
    for (let i = 0; i < 7; i++) {
      const k = Math.max(0, Math.min(1, prog * 7 - i));
      if (k <= 0) continue;
      const [x, y] = T(120 + i * 128, GROUND);
      const h = (200 + (i % 3) * 40) * k;
      // trunk
      line(ctx, x, y, x, y - h * 0.28, 7, WOOD_D);
      // three tiers of boughs, so it reads as a pine and not a triangle
      ctx.fillStyle = "rgba(34,52,40,0.96)";
      for (let t = 0; t < 3; t++) {
        const ty = y - h * (0.24 + t * 0.26);
        const tw = h * (0.30 - t * 0.06);
        const th = h * 0.36;
        ctx.beginPath();
        ctx.moveTo(x, ty - th); ctx.lineTo(x - tw, ty); ctx.lineTo(x + tw, ty);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(232,198,90,0.4)"; ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
  },
};

export const SCENE_NAMES = Object.keys(SCENES);
