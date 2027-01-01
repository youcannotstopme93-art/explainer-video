/* endcard_strict_tests — the production path's end card, tested on synthetic assets.
 *
 * Owner, 2027-01-01: the primary copy in the repo is the only authoritative
 * source; the backup is for recovery only; there is no automatic fallback; a
 * missing, unregistered, superseded, duplicated or wrong-bytes card is an
 * explicit FAIL. Identity is the file's own sha256, not its name. Every case
 * below uses files this test creates and deletes — no real asset is touched.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import {
  resolveEndCardStrict, readRegistry, verifyAuthoritativeSet, assertAuthoritativeSet, endcardCacheState,
} from "../engine/endcard.mjs";

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "endcard-strict-"));
let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name}${detail ? " — " + detail : ""}`); }
};
const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const caught = (fn) => { try { fn(); return null; } catch (e) { return e; } };

function fixture(name, { cardBytes = "AUTHORITATIVE-CARD", backupBytes = "AUTHORITATIVE-CARD", register = true, status = "approved", authoritative = true, superseded = false, declare = true, shaOverride = null, duplicate = false, corruptRegistry = false } = {}) {
  const dir = path.join(ROOT, name);
  const repo = path.join(dir, "project", "public");
  const store = path.join(dir, "store_backup_A");
  fs.mkdirSync(repo, { recursive: true });
  fs.mkdirSync(store, { recursive: true });
  const primary = path.join(repo, "card_test_01.mp4");
  const backup = path.join(store, "card_test_01.mp4");
  fs.writeFileSync(primary, cardBytes);
  fs.writeFileSync(backup, backupBytes);
  const entry = { id: "test.card01", filename: "card_test_01.mp4", sha256: shaOverride || sha(primary), status };
  if (authoritative) entry.authoritative = true;
  if (superseded) { entry.superseded = true; entry.status = "superseded"; entry.superseded_by = "test.cand01"; }
  const assets = register ? [entry] : [];
  if (duplicate) assets.push({ ...entry, id: "test.card01_dup" });
  const registryPath = path.join(dir, "registry.json");
  fs.writeFileSync(registryPath, corruptRegistry ? "{ this is not json" : JSON.stringify({ assets }));
  const ep = declare ? { endCard: "public/card_test_01.mp4" } : {};
  return { dir, repo, store, primary, backup, registryPath, ep, epDir: path.join(dir, "project") };
}

const call = (f) => resolveEndCardStrict(f.ep, { fsImpl: fs, pathImpl: path, epDir: f.epDir, registryPath: f.registryPath });

// 1 — the six production-path cases the owner asked for
{
  const f = fixture("case_match");
  const r = caught(() => call(f));
  ok("1a matching sha256 -> PASS", r === null, r && r.code);
  const got = call(f);
  ok("1a resolves to the primary copy, not the backup", got.absPath === f.primary, got.absPath);
  ok("1a the sha it returns is measured from the file", got.sha256 === sha(f.primary), got.sha256);
}
{
  const f = fixture("case_shamismatch", { shaOverride: "0".repeat(64) });
  const e = caught(() => call(f));
  ok("1b same filename, different bytes -> FAIL ENDCARD_SHA_MISMATCH", e && e.code === "ENDCARD_SHA_MISMATCH", e && e.code);
  ok("1b the refusal prints both shas", !!e && e.message.includes(sha(f.primary)) && e.message.includes("0".repeat(64)));
}
{
  const f = fixture("case_duplicate", { duplicate: true });
  const e = caught(() => call(f));
  ok("1c duplicate filename in the registry -> FAIL ENDCARD_REGISTRY_DUPLICATE", e && e.code === "ENDCARD_REGISTRY_DUPLICATE", e && e.code);
}
{
  const f = fixture("case_corrupt", { corruptRegistry: true });
  const e = caught(() => call(f));
  ok("1d corrupt registry -> FAIL ENDCARD_REGISTRY_UNREADABLE", e && e.code === "ENDCARD_REGISTRY_UNREADABLE", e && e.code);
  ok("1d the message is readable, not 'undefined'", !!e && !/undefined/.test(e.message) && e.message.includes("not valid JSON"), e && e.message);
}
{
  const f = fixture("case_missing");
  fs.rmSync(f.primary);
  const e = caught(() => call(f));
  ok("1e missing card, backup present -> FAIL ENDCARD_MISSING", e && e.code === "ENDCARD_MISSING", e && e.code);
  ok("1e the backup was not substituted", !(e && String(e.absPath || "").includes("store_backup_A")));
}
{
  const f = fixture("case_superseded", { superseded: true });
  ok("1f the superseded file does exist", fs.existsSync(f.primary));
  const e = caught(() => call(f));
  ok("1f superseded card on disk -> FAIL ENDCARD_SUPERSEDED", e && e.code === "ENDCARD_SUPERSEDED", e && e.code);
}

// 2 — registry reading is itself a failure path, never an empty list
{
  const e1 = caught(() => readRegistry(path.join(ROOT, "no-such-registry.json"), fs));
  ok("2 a missing registry file -> ENDCARD_REGISTRY_UNREADABLE", e1 && e1.code === "ENDCARD_REGISTRY_UNREADABLE", e1 && e1.code);
  const bad = path.join(ROOT, "noassets.json");
  fs.writeFileSync(bad, JSON.stringify({ nope: true }));
  const e2 = caught(() => readRegistry(bad, fs));
  ok("2 a registry without assets[] -> ENDCARD_REGISTRY_UNREADABLE", e2 && e2.code === "ENDCARD_REGISTRY_UNREADABLE", e2 && e2.code);
}

// 3 — the authoritative set gate: the build may not start on an unverified set
{
  const dir = path.join(ROOT, "set");
  const cards = path.join(dir, "cards");
  fs.mkdirSync(cards, { recursive: true });
  const mk = (id, body) => {
    const p = path.join(cards, `${id}.mp4`);
    fs.writeFileSync(p, body);
    return { id, filename: `${id}.mp4`, sha256: sha(p), authoritative: true };
  };
  const a = mk("cand.t01", "one"), b = mk("cand.t02", "two");
  const full = { assets: [a, b] };
  const v = verifyAuthoritativeSet(full, { fsImpl: fs, pathImpl: path, searchDirs: [cards] });
  ok("3 a complete verified set passes", v.ok === true && v.verified === 2, JSON.stringify({ ok: v.ok, verified: v.verified }));
  fs.rmSync(path.join(cards, "cand.t02.mp4"));
  const v2 = verifyAuthoritativeSet(full, { fsImpl: fs, pathImpl: path, searchDirs: [cards] });
  ok("3 one missing closer blocks the set", v2.ok === false && v2.verified === 1, v2.reason || "");
  ok("3 the reason names the missing closer", /cand\.t02/.test(v2.reason || ""), v2.reason || "");
  fs.writeFileSync(path.join(cards, "cand.t02.mp4"), "different bytes");
  const v3 = verifyAuthoritativeSet(full, { fsImpl: fs, pathImpl: path, searchDirs: [cards] });
  ok("3 one wrong-bytes closer blocks the set", v3.ok === false && v3.bad.some((b) => b.state === "sha-mismatch"), v3.reason || "");
  const e = caught(() => assertAuthoritativeSet(full, { fsImpl: fs, pathImpl: path, searchDirs: [cards] }));
  ok("3 assertAuthoritativeSet throws ENDCARD_SET_INCOMPLETE", e && e.code === "ENDCARD_SET_INCOMPLETE", e && e.code);
  const empty = caught(() => assertAuthoritativeSet({ assets: [] }, { fsImpl: fs, pathImpl: path, searchDirs: [cards] }));
  ok("3 a registry with no authoritative closer throws", empty && empty.code === "ENDCARD_SET_INCOMPLETE", empty && empty.code);
}

// 4 — the real registry, measured: how many of the 20 authoritative closers exist and verify
{
  const repoRoot = path.resolve(new URL("..", import.meta.url).pathname);
  const reg = readRegistry(path.join(repoRoot, "registry/ASSET_REGISTRY_v2.8.json"), fs);
  const v = verifyAuthoritativeSet(reg, {
    fsImpl: fs, pathImpl: path,
    searchDirs: [path.join(repoRoot, "assets/fixed/cards"), path.join(repoRoot, "assets/fixed"), path.join(repoRoot, "projects/roanoke_v6/public")],
  });
  console.log(`   4 real registry: ${v.verified} of ${v.total} authoritative closers verified`);
  /* the state changed on 2027-01-01: the owner's twenty cards are now on disk and
   * verify. The assertion follows the measured state, not the old one; the refusal
   * for an incomplete set is still exercised on a synthetic registry in test 3. */
  ok("4 the real registry's authoritative set is complete and every card verifies", v.ok === true, String(v.verified) + "/" + String(v.total));
  ok("4 a complete set names no missing card", !/cand\./.test(v.reason || ""), v.reason || "");
}

// 5 — the real project's declared card is refused, with a reason
{
  const repoRoot = path.resolve(new URL("..", import.meta.url).pathname);
  const ep = JSON.parse(fs.readFileSync(path.join(repoRoot, "projects/roanoke_v6/episode.json"), "utf8"));
  const reg = readRegistry(path.join(repoRoot, "registry/ASSET_REGISTRY_v2.8.json"), fs);
  const e = caught(() => resolveEndCardStrict(ep, {
    fsImpl: fs, pathImpl: path, epDir: path.join(repoRoot, "projects/roanoke_v6"), registry: reg,
  }));
  ok("5 real project: the declared card is refused", e && ["ENDCARD_SUPERSEDED", "ENDCARD_MISSING", "ENDCARD_NOT_AUTHORITATIVE", "ENDCARD_SHA_MISMATCH"].includes(e.code), e && e.code);
  console.log(`   5 detail: ${e ? e.code + " — " + e.message : "no refusal (unexpected)"}`);
}

// 6 — wiring: both entry points gate the build and bind the cached card to its source sha
{
  const hereDir = path.dirname(new URL(import.meta.url).pathname);
  const entrySrc = fs.readFileSync(path.join(hereDir, "basira.mjs"), "utf8");
  /* an engine is a file that builds the assembly; a one-line shim is not one */
  const engines = ["basira.mjs", ...[...entrySrc.matchAll(/import "\.\/([A-Za-z0-9_]+\.mjs)"/g)].map((m) => m[1])]
    .filter((f) => /async function assembleMix\(/.test(fs.readFileSync(path.join(hereDir, f), "utf8")));
  ok("6 there is at least one engine that builds the assembly", engines.length >= 1, engines.join(", "));
  for (const base of engines) {
    const src = fs.readFileSync(path.join(hereDir, base), "utf8");
    ok(`6 ${base} imports the strict resolver and the set gate`, /import \{ resolveEndCardStrict, readRegistry, assertAuthoritativeSet, endcardCacheState \}/.test(src));
    ok(`6 ${base} calls resolveEndCardStrict(EP`, /resolveEndCardStrict\(EP, \{/.test(src));
    ok(`6 ${base} refuses the whole set before it builds`, /assertAuthoritativeSet\(reg, \{ fsImpl: fs, pathImpl: path, searchDirs: CLOSER_SEARCH_DIRS\(\) \}\)/.test(src));
    ok(`6 ${base} turns a refusal into exit 1`, /catch \(e\) \{\s*\n\s*console\.error\(`FAIL \$\{e\.code \|\| "ENDCARD_REGISTRY_UNREADABLE"\}: \$\{e\.message\}`\);\s*\n\s*process\.exit\(1\);\s*\n\s*\}/.test(src));
    ok(`6 ${base} binds the cached card to the source sha through endcardCacheState`, /endcardCacheState\(\{ fsImpl: fs, normPath: norm, stampPath, srcSha256: card\.sha256 \}\)/.test(src));
    ok(`6 ${base} has no silent skip`, !/endCard missing, skipped/.test(src));
  }
  const src = engines.map((f) => fs.readFileSync(path.join(hereDir, f), "utf8")).join("\n");
  ok("6 the closer gate sits in assembly, not in the render path (owner, 2027-01-01)",
    /async function assembleMix\(timing = \{\}\) \{/.test(src) && !/if \(only === "all" \|\| only === "render"\) \{\s*\n\s*requireAuthoritativeSet\(\);/.test(src));
}

// 8 — the normalised card is a cache, and its stamp is what makes it usable
{
  const dir = path.join(ROOT, "cache");
  fs.mkdirSync(dir, { recursive: true });
  const norm = path.join(dir, "endcard.mp4");
  const stamp = path.join(dir, "endcard.src.json");
  const srcA = "a".repeat(64), srcB = "b".repeat(64);
  fs.writeFileSync(norm, "normalised card");
  const fresh = (sha) => endcardCacheState({ fsImpl: fs, normPath: norm, stampPath: stamp, srcSha256: sha });

  let r = fresh(srcA);
  ok("8 no stamp -> rebuild, the cached file is not evidence", r.state === "rebuild" && /no source stamp/.test(r.why), r.why);
  fs.writeFileSync(stamp, JSON.stringify({ src_sha256: srcA }));
  r = fresh(srcA);
  ok("8 matching stamp -> the cache is fresh", r.state === "fresh", r.why);
  r = fresh(srcB);
  ok("8 stamp names a different source -> rebuild", r.state === "rebuild" && /was built from/.test(r.why), r.why);
  fs.writeFileSync(stamp, "{ not json");
  r = fresh(srcA);
  ok("8 corrupt stamp -> rebuild", r.state === "rebuild" && /not readable JSON/.test(r.why), r.why);
  fs.writeFileSync(stamp, JSON.stringify({ id: "x" }));
  r = fresh(srcA);
  ok("8 stamp without a sha -> rebuild", r.state === "rebuild" && /names no source sha256/.test(r.why), r.why);
  fs.rmSync(norm);
  r = fresh(srcA);
  ok("8 no cached file -> rebuild", r.state === "rebuild" && /no normalised card/.test(r.why), r.why);
}

// 7 — the registry keeps every row: nothing was removed by the decision record
{
  const repoRoot = path.resolve(new URL("..", import.meta.url).pathname);
  const reg = readRegistry(path.join(repoRoot, "registry/ASSET_REGISTRY_v2.8.json"), fs);
  const cand = reg.assets.filter((a) => String(a.id).startsWith("cand."));
  const orig = reg.assets.filter((a) => /^(h|v)\d\d$/.test(String(a.id)));
  ok("7 46 rows still in the registry", reg.assets.length === 46, String(reg.assets.length));
  ok("7 all 20 cand.* are authoritative", cand.length === 20 && cand.every((a) => a.authoritative === true), String(cand.length));
  ok("7 all 20 originals are superseded, none deleted",
    orig.length === 20 && orig.every((a) => a.superseded === true && a.status === "superseded" && !!a.superseded_by), String(orig.length));
}

fs.rmSync(ROOT, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
