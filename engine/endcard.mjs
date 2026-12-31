/* endcard — which file is the approved end card.
 *
 * settings_v2 already accepts either form ("the episode may use either"), but the
 * assemble stage read only ep.endCard. An episode that declared its card as
 * endcards.used — the form the fixture uses — lost the card silently: the picture
 * stopped where the recording stopped, the film came out 3.008s short, and only
 * FILM_LENGTH_MATCHES_AUDIO noticed.
 */
export function resolveEndCard(ep = {}) {
  const raw = (ep && (ep.endCard || (ep.endcards && (ep.endcards.used || ep.endcards.file)))) || null;
  if (typeof raw !== "string") return null;
  const p = raw.trim();
  return p ? p : null;
}
