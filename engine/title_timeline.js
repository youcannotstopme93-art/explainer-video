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

/* A gap is measured on the spoken words: a stretch with no narration has no word
 * for a title to land on, so it is silence, not a gap (owner, 1 Jan 2027). Pass
 * the alignment's tokens to measure that; without them every second counts. */
export function titleTimeline(ep = {}, tokens = null) {
  /* how many seconds of speech sit inside a window: the words themselves plus the
   * short pauses between them, never a silence longer than 0.35 s */
  const narratedSeconds = (a, b) => {
    if (!tokens) return b - a;
    const inWin = tokens.filter((t) => Number.isFinite(t.start) && t.start >= a - 0.05 && t.start <= b + 0.05);
    if (!inWin.length) return 0;
    let s = 0, prevEnd = null;
    for (const t of inWin) {
      const e = Number.isFinite(t.end) ? t.end : t.start;
      s += Math.max(0, e - t.start);
      if (prevEnd != null) s += Math.min(0.35, Math.max(0, t.start - prevEnd));
      prevEnd = e;
    }
    return +s.toFixed(3);
  };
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
    else gaps.push({ prev: p, next: c, gap: d, narrated: narratedSeconds(p.out, c.in) });
  }
  /* measured on the clock: the longest real silence in the recording is 1.5 s
   * (measured on the clean VO, 1 Jan 2027), so a stretch with no title and no
   * words is a real gap, not an exception. */
  /* the law is the clock. `narrated` rides beside every gap as a diagnostic —
   * how much of that stretch was speech — and never decides the verdict, so a
   * silent stretch or a short break inside one cannot excuse a gap over 5 s. */
  const max_gap = gaps.length ? Math.max(...gaps.map((g) => g.gap)) : 0;
  const max_narrated_gap = gaps.length ? Math.max(...gaps.map((g) => g.narrated || 0)) : 0;
  const max_overlap = overlaps.length ? Math.max(...overlaps.map((o) => o.overlap)) : 0;
  return { titles: rows, gaps, overlaps, max_gap, max_overlap, max_narrated_gap };
}
