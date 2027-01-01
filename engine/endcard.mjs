/* endcard — which file is the approved end card, and is it the right bytes.
 *
 * History: settings_v2 accepts either declaration form ("the episode may use
 * either"), but the assemble stage read only ep.endCard. An episode that
 * declared its card as endcards.used lost the card silently: the picture
 * stopped where the recording stopped, the film came out 3.008s short, and only
 * FILM_LENGTH_MATCHES_AUDIO noticed. Then the stage logged
 * "endCard missing, skipped" and carried on with exit 0.
 *
 * The owner's rule (2027-01-01): the production path reads the authoritative
 * asset and nothing else. Missing, unregistered, superseded, wrong bytes or an
 * unreadable registry is an explicit FAIL with its own reason — never a silent
 * skip, never a fallback to a backup copy, never a substitution. Identity is the
 * file's own sha256 against the registry, not its name.
 */
import crypto from "node:crypto";

/* --- channel fixed assets: the twenty, chosen by subject and orientation -----
 * Owner, 1 Jan 2027: the twenty closers are the channel's permanent fixed assets.
 * A run picks the card from the episode's subject (playlist) and orientation —
 * wide (3 s) for the long episode, vertical (2 s) for the reel — without anyone
 * naming a path or uploading anything again. A subject that is not one of the ten
 * is not guessed at: the build refuses and says so, and the episode must declare
 * its own card.
 */
const ORIENTATION_OF = (filename) => /_vertical-/.test(String(filename)) ? "vertical" : (/_wide-/.test(String(filename)) ? "wide" : null);
const normSubject = (s) => String(s || "").trim().toLowerCase().replace(/[.\s\-]+/g, "_");
const subjectOf = (filename) => { const m = String(filename).match(/^basira_[hv]_\d+_(.+)_(?:wide|vertical)-[0-9a-f]{8}\.mp4$/); return m ? m[1] : null; };

export function selectChannelEndCard({ subject, orientation, registry } = {}) {
  const want = normSubject(subject);
  const dir = String(orientation || "").trim().toLowerCase();
  if (!want) return { ok: false, code: "ENDCARD_NO_SUBJECT", reason: "the episode declares no subject, so no fixed asset can be chosen" };
  if (dir !== "wide" && dir !== "vertical") return { ok: false, code: "ENDCARD_NO_ORIENTATION", reason: `orientation '${orientation}' is neither wide nor vertical` };
  const rows = ((registry && registry.assets) || []).filter((a) => a && a.authoritative === true);
  const matches = rows.filter((a) => subjectOf(a.filename) === want && ORIENTATION_OF(a.filename) === dir);
  if (matches.length === 1) return { ok: true, id: matches[0].id, filename: matches[0].filename, subject: want, orientation: dir };
  if (matches.length > 1) return { ok: false, code: "ENDCARD_AMBIGUOUS", reason: `${matches.length} fixed assets match ${want}/${dir}: ${matches.map((m) => m.id).join(", ")}` };
  const subjects = [...new Set(rows.map((a) => subjectOf(a.filename)).filter(Boolean))].sort();
  return { ok: false, code: "ENDCARD_NO_SUBJECT_MATCH",
    reason: `no fixed asset for subject '${want}' (${dir}). The channel's ten subjects are: ${subjects.join(", ")}. The episode must declare its own endCard.`,
    known_subjects: subjects };
}

export function resolveEndCard(ep = {}) {
  const raw = (ep && (ep.endCard || (ep.endcards && (ep.endcards.used || ep.endcards.file)))) || null;
  /* no declared card: the channel's fixed assets choose one, by subject and orientation */
  if (raw == null && ep && ep.subject) {
    const sel = selectChannelEndCard({ subject: ep.subject, orientation: ep.orientation, registry: ep.__registry });
    if (sel.ok) return sel.filename;
    const e = new Error(sel.reason); e.code = sel.code; e.known_subjects = sel.known_subjects || []; throw e;
  }
  if (typeof raw !== "string") return null;
  const p = raw.trim();
  return p ? p : null;
}

function fail(code, message, extra = {}) {
  const e = new Error(message);
  e.code = code;
  Object.assign(e, extra);
  return e;
}

/** Read and parse the registry, or throw ENDCARD_REGISTRY_UNREADABLE with the reason. */
export function readRegistry(registryPath, fsImpl) {
  if (!fsImpl) throw fail("ENDCARD_REGISTRY_UNREADABLE", "no filesystem implementation was supplied, so the registry cannot be read");
  let raw;
  try {
    raw = fsImpl.readFileSync(registryPath, "utf8");
  } catch (e) {
    throw fail("ENDCARD_REGISTRY_UNREADABLE", `the asset registry could not be read at ${registryPath} (${e.code || e.message})`);
  }
  let reg;
  try {
    reg = JSON.parse(raw);
  } catch (e) {
    throw fail("ENDCARD_REGISTRY_UNREADABLE", `the asset registry at ${registryPath} is not valid JSON (${e.message})`);
  }
  if (!reg || !Array.isArray(reg.assets)) {
    throw fail("ENDCARD_REGISTRY_UNREADABLE", `the asset registry at ${registryPath} has no assets[] array`);
  }
  return reg;
}

const sha256File = (fsImpl, p) => crypto.createHash("sha256").update(fsImpl.readFileSync(p)).digest("hex");

/** Entries whose filename matches, by name only — a name is not an identity. */
function entriesByName(registry, filename) {
  return registry.assets.filter((a) => a && a.filename === filename);
}

/**
 * resolveEndCardStrict — the production path's only way to an end card.
 * Returns { path, absPath, id, sha256 } where sha256 is measured from the file
 * on disk, not copied from the registry.
 */
export function resolveEndCardStrict(ep, opts = {}) {
  const { fsImpl, pathImpl, epDir } = opts;
  if (!fsImpl || !pathImpl) throw fail("ENDCARD_REGISTRY_UNREADABLE", "resolveEndCardStrict needs fsImpl and pathImpl");
  const registry = opts.registry || readRegistry(opts.registryPath, fsImpl);

  const raw = resolveEndCard({ ...(ep || {}), __registry: opts.registry });
  if (!raw) throw fail("ENDCARD_NOT_DECLARED",
    "episode.json declares no end card (endCard / endcards.used) — the film cannot be assembled without one");

  const absPath = pathImpl.resolve(epDir, raw);
  if (!fsImpl.existsSync(absPath)) throw fail("ENDCARD_MISSING",
    `the declared end card is not on disk: ${raw} (${absPath})`, { path: raw });

  const filename = pathImpl.basename(absPath);
  const matches = entriesByName(registry, filename);
  if (matches.length === 0) throw fail("ENDCARD_UNREGISTERED",
    `the declared end card is not in the registry: ${filename} — identity is id + sha256, and an unregistered file has neither`,
    { path: raw, filename });
  if (matches.length > 1) throw fail("ENDCARD_REGISTRY_DUPLICATE",
    `the registry lists ${matches.length} entries under the same filename ${filename} (${matches.map((m) => m.id).join(", ")}) — a duplicate name cannot identify an asset`,
    { path: raw, filename, ids: matches.map((m) => m.id) });

  const entry = matches[0];
  if (entry.superseded === true || entry.status === "superseded") {
    throw fail("ENDCARD_SUPERSEDED",
      `the declared end card ${entry.id} (${filename}) is superseded${entry.superseded_by ? ` by ${entry.superseded_by}` : ""} — the production path refuses it even though the file exists`,
      { path: raw, id: entry.id, superseded_by: entry.superseded_by || null });
  }
  if (entry.authoritative !== true) {
    throw fail("ENDCARD_NOT_AUTHORITATIVE",
      `the declared end card ${entry.id} (${filename}) is registered but not authoritative (status: ${entry.status}) — the production path reads the authoritative set only`,
      { path: raw, id: entry.id, status: entry.status });
  }

  const actual = sha256File(fsImpl, absPath);
  if (!entry.sha256 || typeof entry.sha256 !== "string") {
    throw fail("ENDCARD_SHA_UNVERIFIABLE",
      `the registry holds no sha256 for ${entry.id} (${filename}) — the file cannot be proven to be the approved bytes`,
      { path: raw, id: entry.id });
  }
  if (actual !== entry.sha256) {
    throw fail("ENDCARD_SHA_MISMATCH",
      `the file at ${raw} is not the registered ${entry.id}: measured ${actual}, registry says ${entry.sha256}`,
      { path: raw, id: entry.id, measured: actual, registered: entry.sha256 });
  }
  return { path: raw, absPath, id: entry.id, sha256: actual };
}

/**
 * verifyAuthoritativeSet — the build may not start until every authoritative
 * closer exists and matches its registered sha256. The registry's
 * `in_custody: true` is a claim, not evidence; this measures the files.
 *
 * searchDirs are the places a registered file may legitimately live.
 */
export function verifyAuthoritativeSet(registry, opts = {}) {
  const { fsImpl, pathImpl } = opts;
  const searchDirs = opts.searchDirs || [];
  const authoritative = registry.assets.filter((a) => a && a.authoritative === true);
  const rows = authoritative.map((a) => {
    let found = null;
    for (const d of searchDirs) {
      const candidate = pathImpl.join(d, a.filename);
      if (fsImpl.existsSync(candidate)) { found = candidate; break; }
    }
    if (!found) return { id: a.id, filename: a.filename, state: "missing" };
    const actual = sha256File(fsImpl, found);
    if (!a.sha256) return { id: a.id, filename: a.filename, state: "no-registered-sha", path: found, measured: actual };
    if (actual !== a.sha256) return { id: a.id, filename: a.filename, state: "sha-mismatch", path: found, measured: actual, registered: a.sha256 };
    return { id: a.id, filename: a.filename, state: "verified", path: found, measured: actual };
  });
  const bad = rows.filter((r) => r.state !== "verified");
  return {
    ok: authoritative.length > 0 && bad.length === 0,
    total: authoritative.length,
    verified: rows.length - bad.length,
    rows,
    bad,
    reason: authoritative.length === 0
      ? "the registry holds no authoritative closers, so there is no approved set to build with"
      : bad.length
        ? `${bad.length} of ${authoritative.length} authoritative closers cannot be verified: ` +
          bad.map((b) => `${b.id} (${b.state})`).join(", ")
        : null,
  };
}

/** The message a blocked build prints. One place, so both entry points agree. */
export function assertAuthoritativeSet(registry, opts = {}) {
  const v = verifyAuthoritativeSet(registry, opts);
  if (!v.ok) {
    throw fail("ENDCARD_SET_INCOMPLETE",
      `the build is blocked: ${v.reason} — ${v.verified} of ${v.total} authoritative closers verified`,
      { set: v });
  }
  return v;
}

/**
 * endcardCacheState — is OUT/endcard.mp4 still the normalised form of THIS
 * source file? The cache's existence proves nothing: it is only usable when a
 * stamp beside it names the same source sha256. A missing, corrupt or
 * disagreeing stamp means the cached file is not evidence and must be rebuilt.
 * Returns { state: "fresh" | "rebuild", why }.
 */
export function endcardCacheState(opts = {}) {
  const { fsImpl, normPath, stampPath, srcSha256 } = opts;
  if (!fsImpl) throw fail("ENDCARD_REGISTRY_UNREADABLE", "endcardCacheState needs fsImpl");
  if (!fsImpl.existsSync(normPath)) return { state: "rebuild", why: "no normalised card on disk" };
  if (!fsImpl.existsSync(stampPath)) return { state: "rebuild", why: "the cached card has no source stamp, so its source cannot be proven" };
  let stamp;
  try {
    stamp = JSON.parse(fsImpl.readFileSync(stampPath, "utf8"));
  } catch (e) {
    return { state: "rebuild", why: `the cached card's stamp is not readable JSON (${e.message})` };
  }
  if (!stamp || typeof stamp.src_sha256 !== "string") return { state: "rebuild", why: "the cached card's stamp names no source sha256" };
  if (stamp.src_sha256 !== srcSha256) return { state: "rebuild", why: `the cached card was built from ${stamp.src_sha256.slice(0, 12)}, the source is ${String(srcSha256).slice(0, 12)}` };
  return { state: "fresh", why: `cached card matches source ${srcSha256.slice(0, 12)}` };
}
