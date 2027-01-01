/* Synced is not the same as useful.
 *
 * A title that lands exactly on its word but repeats, word for word, something
 * already written on the screen at the same moment makes the viewer read the
 * same sentence twice: the sync is perfect and the title is still useless
 * (owner, 1 Jan 2027). This finds those. It does not judge style, and it does
 * not reject repetition over time — only the same words on screen twice.
 */
const norm = (s) => String(s == null ? "" : s)
  .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
  .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647")
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[^\p{L}\p{N}]+/gu, " ")
  .trim();

const label = (e) => norm(e.label || e.text || e.title || (e.data && (e.data.label || e.data.text || e.data.value)) || "");

/* returns the titles that duplicate an element's own words while both are on
 * screen at the same moment */
export function redundantTitles(block) {
  const out = [];
  const els = block.elements || [];
  for (const t of block.titles || []) {
    const nt = norm(t.text);
    if (!nt) continue;
    for (const e of els) {
      const ne = label(e);
      if (!ne) continue;
      const overlaps = (t.in ?? 0) < (e.out ?? 0) && (e.in ?? 0) < (t.out ?? 0);
      if (!overlaps) continue;
      if (ne === nt || (nt.length > 3 && (ne.includes(nt) || nt.includes(ne)))) {
        out.push({ block: block.id, title: t.text, element: e.id || e.svg || e.type || "?", words: nt });
        break;
      }
    }
  }
  return out;
}
