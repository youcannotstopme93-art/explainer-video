/* Basira — three motion templates adapted from explainer-video styles, in Basira
 * identity (gold + white, no red, no boxes behind text).
 *
 *   styles/lemmino-noir-dossier   -> dossier()
 *   styles/spotlight-map-flyover  -> spotlight()
 *   styles/magnates-corkboard     -> corkboard()
 *
 * Each painter takes (ctx, t, p, o) where p is 0..1 progress and o carries the
 * slot geometry. They draw only into the given rect and never into the last
 * 80 px of the frame.
 */
const GOLD = "#c9a227", GOLD2 = "#e8c964", PAPER = "#EAE9E5", INK = "#101010";

function torn(ctx, x, y, w, h, seed) {
  let s = seed || 7;
  const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  ctx.beginPath();
  ctx.moveTo(x, y);
  const steps = 26;
  for (let i = 0; i <= steps; i++) ctx.lineTo(x + (w * i) / steps, y + (rnd() - 0.5) * 7);
  for (let i = 0; i <= steps; i++) ctx.lineTo(x + w + (rnd() - 0.5) * 7, y + (h * i) / steps);
  for (let i = steps; i >= 0; i--) ctx.lineTo(x + (w * i) / steps, y + h + (rnd() - 0.5) * 7);
  for (let i = steps; i >= 0; i--) ctx.lineTo(x + (rnd() - 0.5) * 7, y + (h * i) / steps);
  ctx.closePath();
}

/* dark dossier: a paper print on a near-black field, gold subject line */
export function dossier(ctx, t, p, o) {
  const { x, y, w, h } = o;
  const a = Math.min(1, p * 2);
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = "rgba(16,16,16,0.55)";
  ctx.fillRect(x - 26, y - 26, w + 52, h + 52);
  torn(ctx, x, y, w, h, o.seed || 7);
  ctx.fillStyle = PAPER; ctx.fill();
  ctx.clip();
  if (o.image) { ctx.globalAlpha = a * 0.92; ctx.drawImage(o.image, x, y, w, h); }
  ctx.globalAlpha = a * 0.06; ctx.fillStyle = "#000";
  for (let i = 0; i < 90; i++) ctx.fillRect(x + ((i * 97) % w), y + ((i * 53) % h), 1, 1);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = a * 0.9;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + 22, y + h - 26);
  ctx.lineTo(x + 22 + (w - 44) * Math.min(1, p * 1.6), y + h - 26); ctx.stroke();
  ctx.restore();
}

/* dark topographic spotlight: soft light pool over the map, dotted route */
export function spotlight(ctx, t, p, o) {
  const { x, y, w, h } = o;
  ctx.save();
  const g = ctx.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.10,
    x + w / 2, y + h / 2, Math.max(w, h) * 0.62);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.55, "rgba(4,8,12,0.55)");
  g.addColorStop(1, "rgba(4,8,12,0.92)");
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  const rp = Math.min(1, p * 1.5);
  if (rp > 0) {
    ctx.strokeStyle = GOLD2; ctx.lineWidth = 4; ctx.setLineDash([12, 14]);
    ctx.shadowColor = "rgba(232,201,100,0.7)"; ctx.shadowBlur = 16;
    ctx.beginPath();
    const pts = [[x + w * 0.22, y + h * 0.72], [x + w * 0.44, y + h * 0.46], [x + w * 0.68, y + h * 0.34]];
    for (let i = 0; i < 60 * rp; i++) {
      const u = i / 60 * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(u)), f = u - k;
      const px = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f;
      const py = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke(); ctx.setLineDash([]);
    const end = pts[pts.length - 1];
    ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(end[0], end[1], 8 * rp, 0, 7); ctx.fill();
  }
  ctx.restore();
}

/* evidence board: pinned paper cards joined by gold strings */
export function corkboard(ctx, t, p, o) {
  const { x, y, w, h } = o;
  const cards = o.cards || 3;
  ctx.save();
  ctx.fillStyle = "rgba(12,10,8,0.45)"; ctx.fillRect(x, y, w, h);
  const pts = [];
  for (let i = 0; i < cards; i++) {
    const cx = x + w * (0.16 + 0.34 * (i % 2));
    const cy = y + h * (0.24 + 0.42 * Math.floor(i / 2));
    pts.push([cx, cy]);
    const cw = w * 0.26, ch = h * 0.30;
    const q = Math.min(1, Math.max(0, p * cards - i));
    if (q <= 0) continue;
    ctx.save(); ctx.globalAlpha = q;
    ctx.translate(cx, cy); ctx.rotate(((i % 2) ? 1 : -1) * 0.03);
    ctx.fillStyle = PAPER; ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
    ctx.fillStyle = "rgba(0,0,0,0.06)"; ctx.fillRect(-cw / 2, -ch / 2, cw, 10);
    ctx.restore();
    ctx.save(); ctx.globalAlpha = q;
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(cx, cy - ch / 2 + 8, 5, 0, 7); ctx.fill();
    ctx.restore();
  }
  const lp = Math.min(1, Math.max(0, p * 1.4 - 0.4));
  if (lp > 0) {
    ctx.strokeStyle = "rgba(201,162,39,0.85)"; ctx.lineWidth = 2;
    for (let i = 1; i < pts.length; i++) {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[0][0] + (pts[i][0] - pts[0][0]) * lp, pts[0][1] + (pts[i][1] - pts[0][1]) * lp);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export const TEMPLATES = { dossier, spotlight, corkboard };
