/* title_timeline — the title layer's timeline, computed in one place.
 *
 * The owner's law (1 Jan 2027): at most 5 seconds from one title's end to the
 * next title's start, measured on the episode's real timeline, and no two titles
 * on screen at the same moment. The numbers live in config/constitution.json
 * (rule TITLE_GAP); this module is the only place that builds the timeline the
 * rule is measured on, so the constitution check, the gate and the tests all
 * measure the same thing.
 *
 * Times here are absolute seconds from the start of the episode: a title's
 * declared in/out are relative to its block, and a block starts at audioStart.
 */
export const MAX_TITLE_GAP_SECONDS = 5;
export const MAX_TITLE_OVERLAP_SECONDS = 0;

export function titleTimeline(ep = {}) {
  const rows = [];
  for (const b of ep.blocks || []) {
    const a0 = Number(b.audioStart) || 0;
    for (const t of b.titles || []) {
      rows.push({
        block: b.id,
        text: t.text,
        in: +(a0 + Number(t.in)).toFixed(3),
        out: +(a0 + Number(t.out)).toFixed(3),
      });
    }
  }
  rows.sort((x, y) => x.in - y.in);
  const gaps = [], overlaps = [];
  for (let i = 0; i + 1 < rows.length; i++) {
    const p = rows[i], c = rows[i + 1];
    const d = +(c.in - p.out).toFixed(3);
    if (d < 0) overlaps.push({ prev: p, next: c, overlap: -d });
    else gaps.push({ prev: p, next: c, gap: d });
  }
  const max_gap = gaps.length ? Math.max(...gaps.map((g) => g.gap)) : 0;
  const max_overlap = overlaps.length ? Math.max(...overlaps.map((o) => o.overlap)) : 0;
  return { titles: rows, gaps, overlaps, max_gap, max_overlap };
}
