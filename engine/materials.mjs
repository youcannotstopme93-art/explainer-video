/* materials — one shape for a declared material.
 *
 * A project may declare its materials in episode.json or in the manifest named by
 * materialsSource, and the two use different field names: the manifest writes
 * `src`, the gate reads `path`; the manifest writes `role`, the gate reads `kind`.
 * When the loader swapped the manifest in, every material lost the fields the
 * gate looks at, so NO_WEAK_VIDEO_FOR_RATIO reported "no video materials declared"
 * on a project that declares four 1080p clips, and the licence rules saw entries
 * with "missing information".
 *
 * The normaliser keeps whatever the project declared and fills the fields the
 * gate needs, deriving a kind from the role or the extension when none is given.
 */
const VIDEO = /\.(mp4|mov|m4v|webm|mkv|avi)$/i;
const AUDIO = /\.(mp3|wav|m4a|aac|flac|ogg|opus)$/i;
const IMAGE = /\.(jpg|jpeg|png|webp|tif|tiff|svg)$/i;

export function materialKind(m = {}) {
  if (m.kind) return String(m.kind).toLowerCase();
  const p = String(m.path || m.src || "");
  if (VIDEO.test(p)) return "video";
  if (AUDIO.test(p)) return "audio";
  if (IMAGE.test(p)) return "image";
  const role = String(m.role || "").toLowerCase();
  if (/video|clip|footage|stock/.test(role)) return "video";
  if (/record|audio|voice|music|sound/.test(role)) return "audio";
  if (/image|still|map|photo/.test(role)) return "image";
  return "other";
}

export function normaliseMaterials(list) {
  const rows = Array.isArray(list) ? list : [];
  return rows.filter((m) => m && typeof m === "object").map((m) => {
    const out = { ...m };
    if (!out.path && out.src) out.path = out.src;
    if (!out.kind) out.kind = materialKind(out);
    return out;
  });
}
