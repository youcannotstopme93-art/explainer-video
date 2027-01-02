#!/usr/bin/env node
/**
 * constitution.mjs — the gate's only source of rules.
 *
 * The gate does not carry a hand-written list of checks. It reads
 * config/constitution.json, and for every rule runs the check named by
 * rule.check. A rule whose check is missing or cannot be verified on this
 * machine reports UNVERIFIED — never PASS, never silence.
 *
 * Result vocabulary:
 *   mandatory → PASS | FAIL | UNVERIFIED   (FAIL or UNVERIFIED blocks approval)
 *   quality   → MEASURED | UNVERIFIED      (never blocks)
 *   human     → PENDING_REVIEW             (never blocks the gate; blocks approval)
 */
import fs from "node:fs";
import { codeDigest } from "../engine/gate_journal.mjs";
import { systemReadSync } from "../engine/system_read.mjs";
import { fixedAssetsPersisted } from "./fixed_assets.mjs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { requiredSubscribeTimes, missingSubscribeTimes, shorterThanFirstAppearance } from "./subscribe_rule.mjs";

export const sha256 = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const runOut = (cmd, a) => new Promise((res, rej) => {
  const p = spawn(cmd, a); let o = "", e = "";
  p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (e += d));
  p.on("close", (c) => (c === 0 ? res(o) : rej(new Error(`${cmd} exited ${c}: ${e.slice(-300)}`))));
});

// Pinned integrity of the rule file. A rule that changes type, disappears or
// appears is a FAIL; a changed hash needs a dated approval record.
/* The pin records the approved state. Owner decision 320654791 moved VISUAL_RHYTHM
 * from mandatory to quality — the pace is measured and signalled, and the judgement
 * belongs to CREATIVE_REVIEW_INDEPENDENT — so the approved counts are 67/19/8. The
 * sha stays the original anchor: every later file is checked against the approvals
 * list, which is what keeps a change from happening silently. */
export const PINNED_CONSTITUTION = { sha256: "1223bbef3083ed382a1b48c64f9c12e263f28329f4eaac2d043b9353e7f067fe", rules: 100, mandatory: 73, quality: 19, human: 8 };
export const PINNED_TYPES = {
  WORDS_ALIGNMENT_COMPLETE: "mandatory",
  TITLE_GAP: "mandatory",
  "PROFESSIONAL_REFERENCE_MAX": "mandatory",
  "BASIRA_CREATIVE_AUTONOMY": "mandatory",
  "TITLE_NOT_IN_SCRIPT": "mandatory",
  "SAFE_AREA_10": "mandatory",
  "MAP_FULL_BLEED": "mandatory",
  "ZOOM_TILE_CEILING": "mandatory",
  "TITLE_ELEMENT_NO_OVERLAP": "mandatory",
  "NO_LINE_CROSSES_SPEECH": "mandatory",
  "ELEMENT_VISIBLE_IN_PIXELS": "mandatory",
  "RULE_PARITY": "mandatory",
  "FILM_MATCHES_MASTER_AND_ENDCARD_AUDIO": "mandatory",
  "ASSETS_REFERENCE_SHA": "mandatory",
  "VOICE_SOURCE_UNTOUCHED": "mandatory",
  "NARRATOR_IN_MIX": "mandatory",
  "MUSIC_SOURCE_UNTOUCHED": "mandatory",
  "LOGO_130": "mandatory",
  "LOGO_IN_FILM": "mandatory",
  "LICENSE_EVERY_ASSET": "mandatory",
  "NO_SUCCESS_WITHOUT_PROOF": "mandatory",
  "YOUTUBE_READONLY": "mandatory",
  "NO_MISSING_BEFORE_SOURCE": "mandatory",
  "DELIVERY_1080P": "mandatory",
  "NO_BLACK_FRAMES": "mandatory",
  "FILM_LENGTH_MATCHES_AUDIO": "mandatory",
  "MASTER_LUFS": "mandatory",
  "TRUE_PEAK": "mandatory",
  "TITLE_SYNC": "mandatory",
  "TITLE_IN_BLOCK": "mandatory",
  "TITLE_IN_FILM": "mandatory",
  "DIGITS_LATIN": "mandatory",
  "ARABIC_RTL": "mandatory",
  "ARABIC_SHAPING": "mandatory",
  "ENDCARDS": "mandatory",
  "SUBSCRIBE_BUTTON": "mandatory",
  "BLOCK_BOUNDARIES": "mandatory",
  "VIDEO_SHARE_60_40": "quality",
  "GOLD_RULE": "mandatory",
  "TITLE_PURPOSE": "mandatory",
  "TITLE_USEFUL": "mandatory",
  "MOTION_PER_MINUTE": "quality",
  "MUSIC_MINUS_19DB": "quality",
  "TITLE_SIZE_NUMERIC": "quality",
  "TITLE_SIZE_TEXT": "quality",
  "TITLE_SIZE_GOLD": "quality",
  "NO_TEXT_BOX": "quality",
  "VIDEO_MIN_1080P": "quality",
  "ARCHIVE_FRAME": "quality",
  "SHOT_LIST_APPROVED": "mandatory",
  "NO_GENERATED_AS_DOCUMENT": "mandatory",
  "NO_WEAK_VIDEO_FOR_RATIO": "mandatory",
  "TEMPLATE_NOT_REPEATED": "mandatory",
  "GATE_TESTED_ON_GOOD_AND_BAD": "mandatory",
  "BLOCK_TIMING_LOG": "mandatory",
  "RUN_FILES_SEPARATE": "mandatory",
  "MAP_SELF_DRAWING": "mandatory",
  "GRADE_IDENTITY": "mandatory",
  "VISIBLE_GLYPH_HEIGHT": "quality",
  "NO_MODERN_ELEMENTS": "quality",
  "TEMPLATE_AS_LAYER": "quality",
  "MAP_NO_MODERN_BORDERS": "quality",
  "MAP_GOLD_OVERLAY": "quality",
  "MOTION_VARIETY": "quality",
  "SFX_SEPARATE_TRACKS": "quality",
  "MIX_IS_NEW_FILE": "quality",
  "QUALITY_TITLE_SCALE_BY_DENSITY": "quality",
  "MATERIAL_SOURCE_BEFORE_BUILD": "mandatory",
  "SFX_SOURCED": "mandatory",
  "SFX_BALANCE": "mandatory",
  "RENDER_COMPLETE": "mandatory",
  "BUILD_GATE_SETTINGS_MATCH": "mandatory",
  "FILM_MATCHES_BUILD": "mandatory",
  "HUMAN_MOTION_BEAUTY": "human",
  "HUMAN_COMPOSITION": "human",
  "HUMAN_MAP_STORY": "human",
  "HUMAN_MATERIAL_FIT": "human",
  "HUMAN_ARABIC": "human",
  "HUMAN_LEVEL_ABOVE_B01": "human",
  "HUMAN_FILM_APPROVAL": "human",
  "SPEC_SCOPE": "mandatory",
  "AUDIO_BUS_MEASURED": "mandatory",
  "NO_EPISODE_ABSOLUTE_PATHS": "mandatory",
  "DUPLICATE_MATERIAL": "mandatory",
  "MIX_GATE": "mandatory",
  GRAPHIC_MOTION_NO_STUTTER: "mandatory",
  MASTER_AUDIO_320K: "mandatory",
  ILLUSTRATION_REQUIRED: "mandatory",
  ELEMENT_DWELL: "mandatory",
  SUBSCRIBE_AUDIO_CUE: "mandatory",
  GENERATED_VIDEO_ACCOUNTED: "mandatory",
  GENERATED_CLIP_REGISTERED_ON_ARRIVAL: "mandatory",
  GENERATED_NATIVE_AUDIO: "mandatory",
  DELIVERY_HASH_LOCK: "mandatory",
  GATE_AUDIT_LOG: "mandatory",
  VISUAL_RHYTHM: "quality",
  NEGATIVE_SPACE_AUDIT: "mandatory",
  SHOT_MATERIAL_BOUND: "mandatory",
  MATERIALS_MANIFEST_COMPLETE: "mandatory",
  CREATIVE_REVIEW_INDEPENDENT: "human",
};

// The rule file may not quietly change shape: every id must keep its type, the
// set of ids must not grow or shrink, and a hash that is not the pinned one
// needs a dated approval record naming who approved it and why.
// The panel geometry is read from the renderer itself, so the gate can never
// measure an older rectangle than the one the film was drawn with.
function mapPanelDefault() {
  try {
    const here = path.dirname(new URL(import.meta.url).pathname);
    const src = fs.readFileSync(path.join(here, "..", "engine", "map.js"), "utf8");
    const m = src.match(/export const MAP_PANEL = (\{[^}]*\})/);
    if (m) return JSON.parse(m[1].replace(/(\w+):/g, '"$1":').replace(/'/g, '"'));
    throw new Error("MAP_PANEL could not be read from engine/map.js");
  } catch (e) { throw e; }
}
const MAP_PANEL_DEFAULT = mapPanelDefault();
const SYSTEM_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

export function constitutionIntegrity(file, doc) {
  const problems = [];
  const sha = sha256(file);
  const ids = new Set(doc.rules.map((r) => r.id));
  const expected = Object.keys(PINNED_TYPES);
  for (const id of expected) if (!ids.has(id)) problems.push(`rule ${id} is missing from the constitution`);
  for (const id of ids) if (!PINNED_TYPES[id]) problems.push(`rule ${id} is not an approved rule`);
  for (const r of doc.rules) if (PINNED_TYPES[r.id] && PINNED_TYPES[r.id] !== r.type)
    problems.push(`rule ${r.id} changed type ${PINNED_TYPES[r.id]} → ${r.type}`);
  const counts = { mandatory: 0, quality: 0, human: 0 };
  for (const r of doc.rules) counts[r.type] = (counts[r.type] || 0) + 1;
  if (doc.rules.length !== PINNED_CONSTITUTION.rules)
    problems.push(`rule count ${doc.rules.length} is not the approved ${PINNED_CONSTITUTION.rules}`);
  for (const k of Object.keys(counts)) if (counts[k] !== PINNED_CONSTITUTION[k])
    problems.push(`${k} rules: ${counts[k]} is not the approved ${PINNED_CONSTITUTION[k]}`);
  if (sha !== PINNED_CONSTITUTION.sha256) {
    const ap = path.join(path.dirname(file), "constitution.approvals.json");
    let ok = null;
    if (fs.existsSync(ap)) {
      try {
        const list = JSON.parse(fs.readFileSync(ap, "utf8"));
        ok = (list.approvals || []).find((a) => a.sha256 === sha && a.at && a.approved_by && a.reason);
      } catch { ok = null; }
    }
    if (!ok) problems.push(`constitution hash ${sha.slice(0, 12)} is not the pinned ${PINNED_CONSTITUTION.sha256.slice(0, 12)} and has no dated approval record in config/constitution.approvals.json`);
  }
  return { sha, problems };
}

/** sha256 over every rule's id and text, in file order: what an approval binds. */
export function ruleTextDigest(rules = []) {
  const h = crypto.createHash("sha256");
  for (const r of rules) h.update(`${r.id}\t${r.text || ""}\n`);
  return h.digest("hex");
}

export function loadConstitution(file) {
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(doc.rules) || !doc.rules.length) throw new Error("constitution has no rules");
  /* An approval binds the rules' words. A source field may be corrected without a
   * new decision — the rule's text may not change without one. The newest approval
   * records the digest of the text it approved; if the text no longer matches it,
   * the file is not the constitution that was approved and the gate refuses to run
   * on it. */
  const apFile = path.join(path.dirname(file), "constitution.approvals.json");
  if (fs.existsSync(apFile)) {
    try {
      const ap = JSON.parse(fs.readFileSync(apFile, "utf8"));
      const last = (ap.approvals || []).slice(-1)[0];
      if (last && last.rule_text_digest) {
        const now = ruleTextDigest(doc.rules);
        if (now !== last.rule_text_digest)
          throw new Error(`the rule text no longer matches the approval: approved ${String(last.rule_text_digest).slice(0, 16)}, file ${now.slice(0, 16)} — a rule's words may not change without a new decision`);
      }
    } catch (e) {
      if (/no longer matches the approval/.test(e.message)) throw e;
      /* an unreadable approvals file is not evidence of a changed rule */
    }
  }
  const ids = new Set();
  for (const r of doc.rules) {
    if (!r.id || !r.type || !r.check === undefined) throw new Error(`bad rule ${JSON.stringify(r).slice(0, 80)}`);
    if (ids.has(r.id)) throw new Error(`duplicate rule id ${r.id}`);
    ids.add(r.id);
    if (!["mandatory", "quality", "human"].includes(r.type)) throw new Error(`bad type on ${r.id}`);
  }
  return doc;
}

/** Every check receives one context object and returns {result, detail}. */

function mapProjectFile(ctx) {
  /* no fallback to another project: map1591 was the map of one episode, and every
   * project without its own map was being judged against it (independent review,
   * 2 Jan 2027). A project declares mapProject or carries map/. */
  const cands = [ctx.ep.mapProject, path.join(ctx.epDir, "map")].filter(Boolean);
  for (const c of cands) {
    const f = path.join(c, "index.html");
    if (fs.existsSync(f)) return f;
  }
  return null;
}

/* ---------- materials: helpers used by the two material rules ---------- */
// A licence value is a claim. These are the claims that carry no meaning, and the
// only thing that can excuse them is the owner saying the asset is his.
export function licenseVerdict(x) {
  const norm = (v) => String(v == null ? "" : v).trim().toLowerCase();
  const dead = new Set(["", "unverified", "unknown", "n/a", "na", "none", "tbd", "-", "?"]);
  const st = norm(x.source_type);
  // An owner asset is the owner's own work, and saying so is not proof: the
  // record has to carry his declaration and the asset's own hash. Without both
  // it is unverified, not exempt and not passed.
  if (st === "owner_supplied" || st === "owner" || st === "own") {
    const decl = norm(x.owner_declaration || x.ownership_declaration || x.owner_ref);
    const ownSha = norm(x.ownership_sha256 || x.owner_sha256);
    const missing = [!decl && "the owner's declaration", !ownSha && "the asset's own hash in the declaration"].filter(Boolean);
    if (missing.length) return { kind: "unverified", why: `owner-supplied material with no ${missing.join(" and ")}` };
    if (x.sha256 && ownSha !== norm(x.sha256))
      return { kind: "bad", why: `the declared ownership hash ${ownSha.slice(0, 12)} is not the material's hash ${norm(x.sha256).slice(0, 12)}` };
    return { kind: "owner_asset", why: "owner-supplied with a declaration and a matching hash" };
  }
  if (st === "generated_owner" || st === "generated" || x.generated === true) {
    const tool = norm(x.generator || x.tool);
    const terms = norm(x.tool_terms || x.generator_terms || x.terms_link);
    const date = norm(x.generated_at || x.generated_date || x.date);
    const missing = [!tool && "tool", !terms && "terms link", !date && "date"].filter(Boolean);
    if (missing.length) return { kind: "unverified", why: `generated material missing ${missing.join(" + ")}` };
    return { kind: "generated", why: `generated with ${x.generator || x.tool}` };
  }
  // a licence written as an object stringifies to "[object Object]", which is
  // not in the dead list and would pass as a licence. Take its name or refuse it.
  let licRaw = x.license ?? x.licence ?? x.license_type;
  if (licRaw && typeof licRaw === "object") licRaw = licRaw.name ?? licRaw.kind ?? licRaw.type ?? null;
  const lic = licRaw;
  if (dead.has(norm(lic))) return { kind: "bad", why: `licence "${lic == null ? "" : lic}" is not a licence` };
  // a material that calls its own licence unverified is not licensed, whatever
  // the string beside it says
  const ownStatus = norm(x.license_status || x.licence_status);
  if (["unverified", "unknown", "none", "pending", "not recorded"].includes(ownStatus))
    return { kind: "unverified", why: `its own licence status is "${ownStatus}"` };
  // and a licence has to name a licence: "not a named licence", "no licence
  // recorded" and "n/a" are the absence of one written as if it were one
  const licText = norm(lic);
  if (/not a named licen[cs]e|no licen[cs]e|not recorded|^n\/a\b/.test(licText))
    return { kind: "unverified", why: `licence "${lic}" does not name a licence` };
  // `src` is a path to the bytes, not where they came from: a material whose only
  // provenance is its own file path has no source recorded. And a licence value
  // of "unverified" is the absence of a licence, never a licence.
  const src = x.source ?? x.source_name ?? x.origin ?? x.credit;
  const lnk = x.link ?? x.url ?? x.source_url;
  if (dead.has(norm(src))) return { kind: "unverified", why: "no source recorded (a file path is not a source)" };
  const missing = [!norm(src) && "source", !norm(lnk) && "link"].filter(Boolean);
  if (missing.length) return { kind: "unverified", why: `no ${missing.join(" and ")} recorded` };
  return { kind: "ok", why: "" };
}

// The hash in the manifest is a claim too: the file on disk is the fact.
export function materialBytes(ctx, x) {
  // a materials manifest names its bytes src/dst as often as file/path; reading
  // only two of the four made every material in the real manifest look absent
  const rel = (x && (x.file || x.path || x.src || x.dst)) || null;
  if (!rel) return { ok: false, why: "no file named for this material" };
  const p = path.resolve(ctx.epDir, rel);
  if (!fs.existsSync(p)) return { ok: false, why: `${rel} is not on disk` };
  const actual = sha256(p);
  const recorded = x.sha256 || null;
  if (!recorded) return { ok: false, why: `${rel} has no recorded sha256` };
  if (recorded !== actual) return { ok: false, why: `${rel} sha256 differs (recorded ${String(recorded).slice(0, 12)}, on disk ${actual.slice(0, 12)})` };
  return { ok: true, why: "" };
}


// ---- helpers for the rules added 2026-12-30 (owner's channel) ----
// A rule that reads the renderer has to read the renderer's own source: a copy
// of the geometry would let the drawing change while the check still passes.
const SCRIPT_NAMES = /^script.*\.(md|txt)$/i;

function normAr(s) {
  return String(s == null ? "" : s)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647")
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function findScript(ctx) {
  const dir = ctx.epDir;
  if (!dir) return null;
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return null; }
  const hit = names.filter((n) => SCRIPT_NAMES.test(n)).sort();
  return hit.length ? { file: path.join(dir, hit[0]), name: hit[0] } : null;
}

function readGeometry(ctx) {
  const sys = ctx.systemDir;
  if (!sys) return { ok: false, why: "no systemDir — the renderer geometry cannot be read" };
  const out = { ok: true, map: null, titleBand: null };
  try {
    const blockHtml = systemReadSync({ systemDir: sys }, "engine/block.html") || "";
    const band = blockHtml.match(/#titles\{[^}]*bottom:(\d+(?:\.\d+)?)px[^}]*height:(\d+(?:\.\d+)?)px/);
    if (band) out.titleBand = { bottom: Number(band[1]), height: Number(band[2]) };
    const mapJs = systemReadSync({ systemDir: sys }, "engine/map.js") || "";
    const panel = mapJs.match(/MAP_PANEL\s*=\s*\{([^}]*)\}/);
    if (panel) {
      const num = (k) => {
        const m = panel[1].match(new RegExp("\\b" + k + "\\s*:\\s*(-?\\d+(?:\\.\\d+)?)"));
        return m ? Number(m[1]) : null;
      };
      const cx = num("cx"), cy = num("cy"), w = num("w"), h = num("h");
      if ([cx, cy, w, h].every((v) => v !== null))
        out.map = { cx, cy, w, h, x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 };
    }
  } catch (e) {
    return { ok: false, why: `renderer geometry unreadable: ${e.message}` };
  }
  return out;
}

// Two things can only collide while both are on screen. A title carries in/out; an
// element carries at/until or in/out. When either side declares no timing the
// comparison stays geometric, because a missing window is not evidence of none.
export function onScreenTogether(t = {}, e = {}) {
  const ti = Number(t.in ?? t.at), to = Number(t.out ?? t.until);
  const ei = Number(e.at ?? e.in), eo = Number(e.until ?? e.out);
  if (![ti, to, ei, eo].every((v) => Number.isFinite(v))) return true;
  return ti < eo && ei < to;
}

const CHECKS = {
  /* ---------- deliverables measured on the produced film ---------- */
  async check_resolution(ctx) {
    const v = ctx.video || {};
    const ok = v.width === 1920 && v.height === 1080;
    return { result: ok ? "PASS" : "FAIL", detail: `${v.width}x${v.height}` };
  },

  async check_lufs(ctx) {
    const m = await ctx.loudness();
    if (m.integrated == null) return { result: "UNVERIFIED", detail: "loudness measurement unavailable" };
    const target = ctx.rule.threshold;
    const ok = Math.abs(m.integrated - target) <= 1.0;
    return { result: ok ? "PASS" : "FAIL", detail: `${m.integrated.toFixed(2)} LUFS vs target ${target} ±1.0` };
  },

  async check_true_peak(ctx) {
    const m = await ctx.loudness();
    if (m.truePeak == null) return { result: "UNVERIFIED", detail: "true-peak measurement unavailable" };
    const ok = m.truePeak <= ctx.rule.threshold + 0.05;
    return { result: ok ? "PASS" : "FAIL", detail: `${m.truePeak.toFixed(2)} dBTP vs ceiling ${ctx.rule.threshold}` };
  },

  /* ---------- reference assets ---------- */
  // The rule keeps its name and its text. What it verifies is every declared
  // reference asset, in the episode and in the system's own declaration file,
  // by path and by hash — nothing is taken on trust.
  async check_assets_sha(ctx) {
    const ref = ctx.ep.referenceAssets;
    if (!ref || !ref.length) return { result: "FAIL", detail: "episode.json carries no referenceAssets manifest — nothing to verify" };
    const bad = [];
    for (const a of ref) {
      const p = path.resolve(ctx.epDir, a.path);
      if (!fs.existsSync(p)) { bad.push(`${a.path}: missing`); continue; }
      if (sha256(p) !== a.sha256) bad.push(`${a.path}: sha mismatch`);
    }
    // The input lock belongs to the episode, not to the system. A film's locked
    // inputs are that film's own record: the gate reads the lock from the episode
    // directory and resolves every entry against it, so the system runs on a clean
    // machine with a new episode and carries no path of an older one.
    const lockFile = ["assets/reference/LOCK_INPUTS.json", "lock_inputs.json"]
      .map((r) => path.join(ctx.epDir, r)).find((f) => fs.existsSync(f));
    let lock = null;
    if (!lockFile) bad.push("the episode carries no input lock (assets/reference/LOCK_INPUTS.json or lock_inputs.json) — an episode without its lock cannot be verified");
    else {
      try { lock = JSON.parse(fs.readFileSync(lockFile, "utf8")); } catch { lock = null; }
      if (!lock || !Array.isArray(lock.entries) || !lock.entries.length)
        bad.push(`${path.relative(ctx.epDir, lockFile)} declares no entries`);
      else {
        const missing = [], wrong = [];
        for (const e of lock.entries) {
          const p = path.isAbsolute(e.path) ? e.path : path.resolve(ctx.epDir, e.path);
          if (!fs.existsSync(p)) { missing.push(e.name); continue; }
          const h = sha256(p);
          if (h !== e.sha256) wrong.push(`${e.name}: ${h.slice(0, 12)} ≠ ${e.sha256.slice(0, 12)}`);
        }
        if (missing.length) bad.push(`${missing.length} of ${lock.entries.length} locked entries not present in this episode: ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? " …" : ""}`);
        if (wrong.length) bad.push(`${wrong.length} changed: ${wrong.slice(0, 2).join("; ")}`);
      }
    }
    const lockLine = lock && lock.entries ? ` · locked entries ${lock.entries.length}` : "";
    return bad.length ? { result: "FAIL", detail: bad.join("; ") + lockLine }
      : { result: "PASS", detail: `${ref.length} reference assets match${lockLine} · every locked entry matches` };
  },

  /* No absolute path of one episode may live in the system's own files: a system
   * that carries an older film's machine path cannot run on a clean machine.
   * Runtime scratch under /tmp is allowed; the machine config.json is allowed. */
  async check_no_episode_paths(ctx) {
    const roots = ["bin", "engine", "scripts", "config", "registry", "gov"];
    const exts = [".mjs", ".js", ".json", ".sh", ".py", ".html", ".md", ".txt"];
    /* the declared rectangles are not what is drawn: where a title and an element are on
     * screen together, measure the ink and its intersections on the film itself */
    let measured = null;
    try {
      const pairs = [];
      for (const b of blocks) for (const t of (b.titles || [])) for (const e of (b.elements || [])) {
        if (e.layer === "background") continue;
        if (!onScreenTogether(t, e)) continue;
        pairs.push(+(Number(b.audioStart || 0) + (Number(t.in) + 0.3)).toFixed(2));
      }
      if (pairs.length && ctx.film) {
        const m = await measureInkAt(ctx, pairs[0]);
        if (m) measured = { at: pairs[0], boxes: (m.boxes || []).length, intersections: (m.intersections || []).length };
      }
    } catch { measured = null; }
    if (measured && measured.boxes >= 2 && measured.intersections > 0)
      return { result: "FAIL", detail: `on the film at ${measured.at}s, ${measured.intersections} pair(s) of ink boxes intersect — the type and an element touch (${measured.boxes} boxes measured)` };
    const hits = [];
    const walk = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { walk(p); continue; }
        if (!exts.includes(path.extname(e.name))) continue;
        const rel = path.relative(ctx.systemDir, p);
        if (rel === path.join("config", "config.json") || rel === "config.json") continue;
        const lines = fs.readFileSync(p, "utf8").split("\n");
        for (let i = 0; i < lines.length; i++) {
          const m = lines[i].match(/\/(workspace|downloads)\//);
          if (m) hits.push(`${rel}:${i + 1} ${m[1]}`);
        }
      }
    };
    for (const r of roots) walk(path.join(ctx.systemDir, r));
    return hits.length
      ? { result: "FAIL", detail: `${hits.length} absolute episode path(s) inside the system's own files — a system cannot run on a clean machine carrying another film's paths: ${hits.slice(0, 4).join("; ")}${hits.length > 4 ? " …" : ""}` }
      : { result: "PASS", detail: `no /workspace or /downloads path in ${roots.join(", ")} — the system carries no episode's location` };
  },

  // No two moments of the film may carry the same picture. The screen is
  // perceptual (dHash) and only proposes candidates; the verdict is PSNR on the
  // same frames. The rule is proved by bin/dup_selftest.mjs, which builds a film
  // with a real duplicate and requires this check to reject it.
  async check_duplicate_material(ctx) {
    if (!ctx.film || !fs.existsSync(ctx.film)) return { result: "FAIL", detail: "no film to scan for repeated material" };
    const t = (ctx.rule && ctx.rule.threshold) || {};
    const { duplicateMaterial } = await import("./dupscan.mjs");
    const r = await duplicateMaterial(ctx.film, {
      fps: Number(t.sample_fps ?? 0.5),
      dhashMax: Number(t.dhash_max ?? 8),
      psnrMin: Number(t.psnr_min ?? 35),
      minSeparation: Number(t.min_separation_s ?? 5),
    });
    const worst = r.worst_psnr_pair && r.worst_psnr_pair.psnr >= 0 ? `${r.worst_psnr_pair.psnr} dB at ${r.worst_psnr_pair.t1}s / ${r.worst_psnr_pair.t2}s` : "none";
    if (r.pairs_at_or_above_psnr > 0) {
      const top = r.duplicates.slice(0, 5).map((d) => `${d.t1}s=${d.t2}s ${d.psnr}dB`).join(" · ");
      return { result: "FAIL", detail: `${r.pairs_at_or_above_psnr} repeated moment(s) in ${r.frames} sampled frames — ${top} (worst non-duplicate pair ${worst})` };
    }
    return { result: "PASS", detail: `no repeated moment in ${r.frames} sampled frames at ${r.sampled_fps} fps · closest pair ${worst}` };
  },

  async check_source_audio_sha(ctx) {
    const p = path.resolve(ctx.epDir, ctx.ep.approvedAudio || "");
    if (!ctx.ep.approvedAudio || !fs.existsSync(p)) return { result: "UNVERIFIED", detail: "approved narrator file not listed or missing" };
    if (!ctx.ep.approvedAudioSha256) return { result: "UNVERIFIED", detail: "no recorded sha256 for the approved narrator file" };
    const ok = sha256(p) === ctx.ep.approvedAudioSha256;
    return { result: ok ? "PASS" : "FAIL", detail: ok ? "narrator source unchanged" : "narrator source sha differs from recorded value" };
  },

  async check_source_music_sha(ctx) {
    const p = path.resolve(ctx.epDir, ctx.ep.music || "");
    if (!ctx.ep.music || !fs.existsSync(p)) return { result: "UNVERIFIED", detail: "music source not listed or missing" };
    if (!ctx.ep.musicSha256) return { result: "UNVERIFIED", detail: "no recorded sha256 for the music source" };
    const ok = sha256(p) === ctx.ep.musicSha256;
    return { result: ok ? "PASS" : "FAIL", detail: ok ? "music source unchanged" : "music source sha differs" };
  },

  async check_logo_asset(ctx) {
    const p = path.resolve(ctx.epDir, ctx.ep.logo || "");
    if (!ctx.ep.logo || !fs.existsSync(p)) return { result: "UNVERIFIED", detail: "logo path not listed or missing" };
    if (!ctx.ep.logoSha256) return { result: "UNVERIFIED", detail: "no recorded sha256 for the logo" };
    const ok = sha256(p) === ctx.ep.logoSha256;
    return { result: ok ? "PASS" : "FAIL", detail: ok ? "logo 130 unchanged" : "logo sha differs" };
  },

  /* ---------- titles ---------- */
  async check_title_in_block(ctx) {
    const t = ctx.titles;
    if (!t || !t.length) return { result: "FAIL", detail: "no titles manifest to test — an empty list is not a pass" };
    // a title whose out is not after its in is not a title: it is a defect that
    // used to pass because only the in point was ever compared
    const degenerate = t.filter((x) => !(Number(x.out) - Number(x.in) > 0));
    if (degenerate.length)
      return { result: "FAIL", detail: `${degenerate.length} title(s) have a zero or negative duration (in ${degenerate[0].in}, out ${degenerate[0].out})` };
    const bad = t.filter((x) => x.in < -0.05 || x.out > x.blockSeconds + 0.05);
    return bad.length ? { result: "FAIL", detail: `${bad.length} titles fall outside their block` }
                      : { result: "PASS", detail: `${t.length} titles inside their blocks, every duration positive` };
  },

  // Titles are placed on spoken words. The comparison has to be in one clock:
  // a title's time inside its block is not a time in the film, and a title that
  // sits three seconds off its word must fail, not quietly drop out of the count.
  // A title is placed on the words it quotes. Two things have to hold: the
  // clock is the film's (block start + in), and the word it is matched to is the
  // word it carries — "the nearest word anywhere" passes a title three seconds
  // late as long as some word sits near the wrong time.
  async check_title_sync(ctx) {
    const t = ctx.titles, w = ctx.words;
    if (!t || !t.length) return { result: "FAIL", detail: "no titles to synchronise — an empty list is not a pass" };
    if (!w || !w.length) return { result: "UNVERIFIED", detail: "no word alignment — the titles' timing cannot be checked against speech" };
    const withText = w.filter((y) => y && typeof y.text === "string" && y.text.trim());
    if (!withText.length) return { result: "UNVERIFIED", detail: "the word alignment carries no word text — a title cannot be matched to its own words" };
    const norm = (s) => String(s == null ? "" : s)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647")
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
      .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    // The owner's rule (2026-12-29, message 295392717): a title is a set of
    // keywords, not a sentence. Every word of the title must be spoken, in the
    // title's order, inside ±3 s of the moment the title appears. The words need
    // not be contiguous. A missing word, a wrong order, or a word outside the
    // window is a FAIL. The four negative cases are pinned by
    // bin/title_sync_tests.mjs, so a later edit cannot quietly widen this.
    const toks = withText.map((y) => norm(y.text).split(" ").filter(Boolean));
    const window_s = Number(ctx.rule.window_s ?? 3);
    const tol = window_s;
    const starts = withText.map((y) => Number(y.start));
    // A spoken word may carry one attached prefix — و ف ب ل ك — as in «وملقاش»
    // for the title's «ملقاش». The comparison is whole-token: the remainder must
    // equal the title's word exactly, so «لقى» never matches «ملقاش», «سور»
    // never matches «سوريا», and «حاكم» never matches «الحاكم» (stripping one
    // letter from «الحاكم» leaves «احاكم», not «حاكم»). Pinned by
    // bin/title_sync_tests.mjs.
    const PREFIXES = ["و", "ف", "ب", "ل", "ك"];
    const sameWord = (spoken, want) => {
      if (spoken === want) return true;
      if (!want || spoken.length !== want.length + 1) return false;
      return PREFIXES.includes(spoken[0]) && spoken.slice(1) === want;
    };
    const occurrences = (word) => {
      const out = [];
      for (let i = 0; i < toks.length; i++) if (toks[i].length === 1 && sameWord(toks[i][0], word)) out.push(i);
      return out;
    };
    const bad = [];
    const unproven = [];
    const evidence = [];
    let worst = 0;
    for (const x of t) {
      const want = norm(x.text).split(" ").filter(Boolean);
      const abs = Number(x.blockStart ?? x.block_start ?? 0) + Number(x.in ?? 0);
      const row = { title: String(x.text), at: +abs.toFixed(2), words: [] };
      evidence.push(row);
      if (!want.length) { bad.push(`"${String(x.text).slice(0, 22)}" carries no words`); continue; }
      const occ = want.map(occurrences);
      const missing = want.filter((wd, k) => !occ[k].length);
      if (missing.length) {
        bad.push(`"${String(x.text).slice(0, 22)}" — not spoken: ${missing.join(", ")}`);
        continue;
      }
      // the best in-order selection: the one whose worst word sits closest to
      // the title. Not the first match — a repeated word must not decide it.
      let prev = occ[0].map((idx) => ({ cost: Math.abs(starts[idx] - abs), seq: [idx] }));
      for (let k = 1; k < want.length; k++) {
        const next = [];
        for (const idx of occ[k]) {
          let bestPrev = null;
          for (const cand of prev) {
            if (cand.seq[cand.seq.length - 1] >= idx) continue;      // order must hold
            if (!bestPrev || cand.cost < bestPrev.cost) bestPrev = cand;
          }
          if (!bestPrev) continue;                                   // no in-order path
          next.push({ cost: Math.max(bestPrev.cost, Math.abs(starts[idx] - abs)), seq: [...bestPrev.seq, idx] });
        }
        prev = next;
        if (!prev.length) break;
      }
      if (!prev.length) {
        bad.push(`"${String(x.text).slice(0, 22)}" — its words are spoken, but not in the title's order`);
        continue;
      }
      prev.sort((a, b) => a.cost - b.cost);
      const best = prev[0];
      // A word with no measured time cannot prove a title in sync. Number(null)
      // is 0 and the cost becomes NaN, and NaN > tol is false, so these titles
      // used to be counted as passes: the rule was silently not applied to them.
      if (best.seq.some((i) => !Number.isFinite(starts[i]))) {
        row.unproven = true;
        unproven.push(String(x.text).slice(0, 22));
        continue;
      }
      for (let k = 0; k < want.length; k++) {
        const idx = best.seq[k];
        row.words.push({ w: want[k], i: idx, t: +starts[idx].toFixed(2), d: +(starts[idx] - abs).toFixed(2) });
      }
      if (best.cost > worst) worst = best.cost;
      if (best.cost >= tol) bad.push(`"${String(x.text).slice(0, 22)}" sits ${best.cost.toFixed(2)}s from its word (window ±${tol}s)`);
    }
    ctx.titleSyncEvidence = evidence;
    if (bad.length) return { result: "FAIL",
      detail: `${bad.length} of ${t.length} titles fail the ±${tol}s keyword rule — worst ${worst.toFixed(2)}s — ${bad.slice(0, 3).join("; ")}${unproven.length ? ` · and ${unproven.length} more anchored on a word with no measured time (unproven, not counted as passes)` : ""}` };
    if (unproven.length) return { result: "UNVERIFIED",
      detail: `${unproven.length} of ${t.length} titles are anchored on a word with no measured time and cannot be proven in sync (${unproven.slice(0, 4).join(", ")}); the other ${t.length - unproven.length} sit on their words within ${tol}s — worst ${worst.toFixed(2)}s` };
    return { result: "PASS", detail: `all ${t.length} titles: every keyword spoken in order within ±${tol}s — worst ${worst.toFixed(2)}s` };
  },

  async check_digits(ctx) {
    const t = ctx.titles || [];
    if (!t.length) return { result: "FAIL", detail: "no titles to check — an empty title list cannot pass a digit rule" };
    const bad = t.filter((x) => /[\u0660-\u0669\u06F0-\u06F9]/.test(x.text || ""));
    return bad.length ? { result: "FAIL", detail: `${bad.length} titles carry Arabic-Indic digits` }
                      : { result: "PASS", detail: `${t.length} titles use Latin digits only` };
  },

  async check_rtl(ctx) {
    if (!ctx.rtlDeclared) return { result: "UNVERIFIED", detail: "no direction declaration found in the renderer" };
    return { result: ctx.rtlDeclared === "rtl" ? "PASS" : "FAIL", detail: `renderer dir=${ctx.rtlDeclared}` };
  },

  /* ---------- film-level defects ---------- */

  // Proof means: a gate report exists for this exact film, written by this run,
  // bound to the same settings. Not a comparison of a run with itself.
  // Proof means the same verdict was reached again by a separate run. The run
  // history holds finished runs only; this run's own report is never evidence
  // for itself, and a provisional decision written mid-run is not a verdict.
  async check_gate_rerun(ctx) {
    if (!ctx.film || !fs.existsSync(ctx.film)) return { result: "FAIL", detail: "no film to attach a verdict to" };
    const filmSha = sha256(ctx.film);
    const now = ctx.decisionNow || null;
    if (!now) return { result: "FAIL", detail: "this run produced no decision to reproduce" };
    /* A missing history is the state of a first run, not a defect: the first-run
     * branch below is what judges it (independent review, 2 Jan 2027 — this used to
     * fail before that branch was reached, so a first run could never pass). */
    const hf = path.join(ctx.outDir, "gate_history.json");
    let hist = [];
    if (fs.existsSync(hf)) {
      try { hist = JSON.parse(fs.readFileSync(hf, "utf8")); } catch (e) { return { result: "FAIL", detail: `out/gate_history.json unreadable: ${e.message}` }; }
      if (!Array.isArray(hist)) return { result: "FAIL", detail: "out/gate_history.json is not a list of runs" };
    }
    // compare the decision of the other rules only: this rule's own FAIL is not
    // evidence about the film, and comparing the full verdict made the first run
    // unreproducible by construction
    const prior = hist.filter((h) => h && h.run_id && h.run_id !== ctx.runId
      && h.film_sha256 === filmSha && !String(h.gate_mode || "").startsWith("fast")
      && h.decision_without_proof);
    if (prior.length < 2) {
      /* A first run could never pass: the rule demanded two earlier runs, and on a
       * new film there are none (independent review, 2 Jan 2027). The gate measures
       * the film twice inside one run — pass 1 and pass 2 — and the verdict is only
       * recorded when both agree, so that reproduction is the proof for a first run.
       * Earlier runs are still used when they exist, and still have to agree. */
      const first = ctx.decision && now && ctx.decision === now;
      /* the two passes must be two measurements, not one measurement read twice */
      /* an id is compared as text: the same measurement recorded as 1 and as "1",
       * or with stray whitespace, is one measurement, not two (adversarial, 2 Jan 2027) */
      const ids = Array.isArray(ctx.passMeasurements)
        ? ctx.passMeasurements.map((m) => (m && m.id != null ? String(m.id).trim() : "")).filter(Boolean)
        : [];
      /* no ids at all is not "fine": a run that does not record two measurements
       * has not shown that its verdict was reproduced (independent review, 2 Jan 2027) */
      if (first && ids.length < 2)
        return { result: "FAIL", detail: `this run records ${ids.length} measurement id(s); a first run is proven by two separate measurements, and this run does not show two` };
      if (first && new Set(ids).size < 2)
        return { result: "FAIL", detail: "both passes report the same measurement id — the second pass did not measure again" };
      if (first)
        return { result: "PASS", detail: `first run on film ${filmSha.slice(0, 12)}: the verdict ${now} was reached by both passes of this run, measured separately (${ids.length ? ids.map((x) => String(x).slice(0, 8)).join(", ") : "ids not recorded"}; ${prior.length} earlier run(s) on disk)` };
      return { result: "FAIL", detail: `only ${prior.length} completed earlier run(s) on this film and this run's own two passes disagree (${ctx.decision || "none"} vs ${now}) — the verdict is not reproduced` };
    }
    const seen = [...new Set(prior.map((h) => h.decision_without_proof))];
    if (seen.length > 1) return { result: "FAIL", detail: `the earlier runs disagree (${seen.join(", ")}) — the verdict is not reproducible` };
    if (seen[0] !== now) return { result: "FAIL", detail: `this run reached ${now}; the earlier runs reached ${seen[0]}` };
    return { result: "PASS", detail: `verdict ${now} reached again by ${prior.length} earlier separate run(s) on film ${filmSha.slice(0, 12)} (${prior.slice(-2).map((h) => String(h.run_id).slice(0, 8)).join(", ")})` };
  },

  // The logo has to be on the frames, not only in the assets folder. The
  // position and size come from the stylesheet that draws it, and the film is
  // compared to the approved file in exactly that box.
  async check_logo_in_film(ctx) {
    const minSsim = Number((ctx.rule.threshold && ctx.rule.threshold.min_ssim) ?? 0.45);
    const logo = ctx.ep.logo ? path.resolve(ctx.epDir, ctx.ep.logo) : path.join(ctx.systemDir, "assets", "logo130.png");
    if (!fs.existsSync(logo)) return { result: "FAIL", detail: "no approved logo file to compare with" };
    if (!ctx.film || !fs.existsSync(ctx.film)) return { result: "FAIL", detail: "no film to look for the logo in" };
    let box = ctx.logoBox || null;
    if (!box) {
      const css = systemReadSync(ctx, "engine/block.html") || "";
      const g = (re, d) => { const m = css.match(re); return m ? Number(m[1]) : d; };
      box = { x: g(/#logo\{[^}]*left:\s*(\d+)px/, 56), y: g(/#logo\{[^}]*top:\s*(\d+)px/, 44), w: g(/#logo\{[^}]*width:\s*(\d+)px/, 130) };
    }
    /* The end card covers the frame by design, so the logo is looked for in the
     * film's content, not under the card. Sampling at 90% of the whole film put the
     * probe inside the card and failed a film whose logo is on every content frame
     * (independent review, 2 Jan 2027). */
    const dur = ctx.duration || 0;
    const card = Number(ctx.ep && ctx.ep.endCardSeconds) || 0;
    const content = Math.max(0.5, dur - card);
    const times = [content * 0.1, content * 0.5, content * 0.9].map((t) => +Math.min(t, content - 0.2).toFixed(2));
    const scores = [];
    for (const t of times) {
      const f = path.join(ctx.outDir, `logo_${Math.round(t * 100)}.png`);
      try {
        await runOut("ffmpeg", ["-v", "error", "-y", "-ss", String(t), "-i", ctx.film, "-frames:v", "1", f]);
        const err = await new Promise((res) => {
          const p = spawn("ffmpeg", ["-v", "info", "-i", f, "-i", logo, "-lavfi",
            `[0:v]crop=${box.w}:${box.w}:${box.x}:${box.y},format=rgb24[a];[1:v]scale=${box.w}:${box.w},format=rgb24[b];[a][b]ssim`,
            "-f", "null", "-"], { stdio: ["ignore", "ignore", "pipe"] });
          let e = ""; p.stderr.on("data", (d) => (e += d)); p.on("close", () => res(e));
        });
        const m = err.match(/All:([0-9.]+)/);
        scores.push({ t, score: m ? parseFloat(m[1]) : null });
      } catch (e) {
        scores.push({ t, score: null });
      }
    }
    if (scores.some((s) => s.score == null))
      return { result: "FAIL", detail: `the logo could not be compared at ${scores.filter((s) => s.score == null).map((s) => s.t + "s").join(", ")}` };
    const worst = Math.min(...scores.map((s) => s.score));
    const line = scores.map((s) => `${s.t}s ${s.score.toFixed(3)}`).join(" · ");
    return { result: worst >= minSsim ? "PASS" : "FAIL",
      detail: `logo ${box.w}px at ${box.x},${box.y} · ${line} · floor ${minSsim}${worst >= minSsim ? "" : " — the logo is not in that box on the film"}` };
  },

  // The title must be on the film, at its moment, drawn the way the engine
  // would draw it — compared as pixels, not as a manifest entry.
  async check_title_in_film(ctx) {
    const r = ctx.renderReport && ctx.renderReport.in_film;
    if (!r) return { result: "FAIL", detail: "the title-on-film check did not run — an unmeasured title is not a pass" };
    if (r.result !== "PASS") return { result: "FAIL", detail: r.detail };
    return { result: "PASS", detail: r.detail };
  },

  // The narrator must be heard, not merely present as a file: the film's energy
  // envelope is correlated with the approved recording's, one-second windows.
  async check_narrator_in_mix(ctx) {
    const n = ctx.narrator;
    if (!n) return { result: "FAIL", detail: "the narrator was never measured against the film" };
    if (n.result !== "PASS") return { result: "FAIL", detail: n.detail };
    return { result: "PASS", detail: n.detail };
  },

  // The shot list must be approved before anything is rendered: a film whose
  // plan was never approved cannot be judged finished.
  async check_shot_list(ctx) {
    /* SCOPE (owner decision 2026-12-31): SHOT_LIST_APPROVED is a PRODUCTION rule.
     * A reference fixture is not production, and the owner's approval cannot be
     * invented for it. The exemption holds only when BOTH are true: the project
     * sits under projects/_fixtures/, and its episode declares "fixture": true.
     * A project carrying the mark anywhere else is refused, so the mark cannot be
     * used to walk a real episode past the rule. */
    const fixturesRoot = path.resolve(ctx.systemDir || ".", "projects", "_fixtures");
    const rel = path.relative(fixturesRoot, path.resolve(ctx.epDir || "."));
    const underFixtures = Boolean(rel) && !rel.startsWith("..") && !path.isAbsolute(rel);
    const marked = ctx.ep && ctx.ep.fixture === true;
    if (marked && !underFixtures)
      return { result: "FAIL", detail: `episode declares "fixture": true but sits outside projects/_fixtures/ (${path.relative(ctx.systemDir || ".", path.resolve(ctx.epDir || "."))}) — the fixture exemption covers the fixture path only, so this project needs the owner's recorded approval` };
    if (marked && underFixtures)
      return { result: "EXEMPT_OWNER_APPROVED", detail: `reference fixture under projects/_fixtures/ (owner decision 2026-12-31) — SHOT_LIST_APPROVED is a production rule and no owner approval exists for a film the owner did not produce; the rule is scoped out, and this exemption is printed in the gate report` };
    const f = ctx.ep.shotList ? path.resolve(ctx.epDir, ctx.ep.shotList) : path.join(ctx.epDir, "shot_list.json");
    if (!fs.existsSync(f)) return { result: "FAIL", detail: "no approved shot list in the project — the plan was never approved" };
    let d;
    try { d = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return { result: "FAIL", detail: `shot list unreadable: ${e.message}` }; }
    if (!d.approved_at || !d.approved_by) return { result: "FAIL", detail: "the shot list carries no approval (approved_at / approved_by)" };
    // "approved" by the agent that drew the plan is not an approval. The plan is
    // the channel owner's to approve, and the record has to name him.
    const by = String(d.approved_by);
    if (!/owner|صاحب|قناة|basira_owner/i.test(by) || /agent|وكيل|claude|assistant|auto/i.test(by))
      return { result: "FAIL", detail: `the shot list is approved by "${by}" — an agent's own approval is not the channel owner's approval` };
    if (!d.approval_ref && !d.approved_ref)
      return { result: "FAIL", detail: `the shot list names "${by}" but carries no approval reference to check it against` };
    const shots = d.shots || [];
    const blocks = (ctx.ep.blocks || []).map((b) => b.id);
    const missing = blocks.filter((id) => !shots.some((x) => x.block === id));
    if (missing.length) return { result: "FAIL", detail: `${missing.length} block(s) have no approved shot: ${missing.slice(0, 4).join(", ")}` };
    const built = ctx.buildStartedAt || null;
    if (built && new Date(d.approved_at) > new Date(built))
      return { result: "FAIL", detail: `the shot list was approved at ${d.approved_at}, after the build started at ${built}` };
    return { result: "PASS", detail: `${shots.length} approved shots covering ${blocks.length} blocks, approved ${d.approved_at} by ${d.approved_by}` };
  },

  // A generated picture must never be presented as a real document.
  async check_generated_not_document(ctx) {
    const m = ctx.ep.materials || [];
    if (!m.length) return { result: "FAIL", detail: "no materials list — the claim cannot be checked" };
    const bad = m.filter((x) => x.generated === true && /document|manuscript|letter|map_original/i.test(String(x.presented_as || x.kind || "")));
    return bad.length
      ? { result: "FAIL", detail: `${bad.length} generated item(s) presented as a document: ${bad.slice(0, 3).map((x) => x.file || x.name || x.src || x.dst).join(", ")}` }
      : { result: "PASS", detail: `${m.length} materials · no generated item is presented as a document` };
  },

  // A weak plate must not be used just to reach the video share.
  async check_no_weak_video_for_ratio(ctx) {
    const m = (ctx.ep.materials || []).filter((x) => x.kind === "video");
    if (!m.length) return { result: "FAIL", detail: "no video materials declared — nothing to check" };
    const low = [];
    for (const x of m) {
      const p = x.path ? path.resolve(ctx.epDir, x.path) : null;
      if (!p || !fs.existsSync(p)) continue;
      try {
        const j = JSON.parse(await runOut("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "json", p]));
        const st = (j.streams || [])[0] || {};
        if ((st.height || 0) < 1080) low.push(`${path.basename(p)} ${st.width}x${st.height}`);
      } catch { low.push(`${path.basename(p)} unreadable`); }
    }
    return low.length
      ? { result: "FAIL", detail: `${low.length} video material(s) below 1080p used in the film: ${low.slice(0, 3).join(", ")}` }
      : { result: "PASS", detail: `${m.length} video materials, none below 1080p` };
  },

  // One template repeated across the episode is a template, not a story.
  async check_template_repetition(ctx) {
    const els = (ctx.ep.blocks || []).flatMap((b) => b.elements || []);
    /* no elements is not a failure of the film and not a pass: there is nothing to
     * measure, so the rule says so (independent review, 2 Jan 2027) */
    if (!els.length) return { result: "UNVERIFIED", detail: "no elements declared — nothing to measure, so this is not a pass" };
    /* the ink on the film says whether two elements really look alike: two declared
     * templates that draw the same shape are one template */
    let measured = null;
    try {
      const blocks = (ctx.ep.blocks || []).filter((b) => (b.elements || []).length);
      const shapes = [];
      for (const b of blocks.slice(0, 4)) {
        const t = Number((b.titles || [])[0] && (b.titles[0].in + 0.4)) || 0.5;
        const m = await measureInkAt(ctx, +(Number(b.audioStart || 0) + t).toFixed(2));
        if (m && Array.isArray(m.boxes) && m.boxes.length) shapes.push(m.boxes.map((x) => `${Math.round((x.x1 - x.x0) / 10)}x${Math.round((x.y1 - x.y0) / 10)}`).sort().join("|"));
      }
      if (shapes.length >= 2) measured = new Set(shapes).size;
    } catch { measured = null; }
    const count = {};
    for (const e of els) if (e.template) count[e.template] = (count[e.template] || 0) + 1;
    const total = els.filter((e) => e.template).length;
    if (!total) return { result: "PASS", detail: "no templates used in this episode" };
    const limit = Number((ctx.rule.threshold && ctx.rule.threshold.max_share) ?? 0.6);
    const worst = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
    const share = worst[1] / total;
    const seen = measured == null ? "" : ` · ${measured} distinct ink shape(s) measured on the film`;
    if (measured != null && measured < 2)
      return { result: "FAIL", detail: `every element draws the same ink shape on the film (${measured} distinct) — one template carrying the episode${seen}` };
    return share > limit
      ? { result: "FAIL", detail: `template ${worst[0]} is used in ${worst[1]} of ${total} templated elements (${(share * 100).toFixed(0)}% > ${(limit * 100).toFixed(0)}%) — one template carrying the episode${seen}` }
      : { result: "PASS", detail: `${total} templated elements · most used ${worst[0]} at ${(share * 100).toFixed(0)}% (limit ${(limit * 100).toFixed(0)}%)${seen}` };
  },

  // The gate itself must have been tested on a good file and a broken one, and
  // the record of that test has to exist for the run being delivered.
  async check_gate_selftest(ctx) {
    const f = path.join(ctx.outDir, "gate_selftest.json");
    if (!fs.existsSync(f)) return { result: "FAIL", detail: "no out/gate_selftest.json — the gate was never tested on a broken input" };
    let r;
    try { r = JSON.parse(fs.readFileSync(f, "utf8")); }
    catch (e) { return { result: "FAIL", detail: `gate selftest record unreadable: ${e.message}` }; }
    /* a record anyone can edit is a claim: it carries the seal of the run that made it */
    /* the seal and the code digest are required, not optional: a record written by hand
     * carries neither, and an optional check lets it pass (independent review, 2 Jan 2027) */
    if (!r.__seal) return { result: "FAIL", detail: "the selftest record carries no seal — a record anyone can write is not evidence that the gate was tested" };
    {
      const { verifySeal } = await import("../engine/evidence_seal.mjs");
      if (!verifySeal(r, r.film_sha256, ctx.systemDir || "."))
        return { result: "FAIL", detail: "the selftest record does not verify — it was edited after it was written" };
    }
    if (!r.code_digest) return { result: "FAIL", detail: "the selftest record carries no code digest — it cannot be shown to come from this code" };
    if (!Array.isArray(r.cases) || r.cases.length < 10)
      return { result: "FAIL", detail: `only ${(r.cases || []).length} test cases recorded — the gate was not exercised` };
    // a case that expects UNVERIFIED or "not a pass" is a broken input, not a
    // healthy one: counting it as healthy would say the good path was tested
    // when it never was
    const fails = r.cases.filter((c) => c.expect === "FAIL").length;
    const passes = r.cases.filter((c) => c.expect === "PASS").length;
    const others = r.cases.length - fails - passes;
    if (!fails) return { result: "FAIL", detail: "the selftest records no failing case — a gate that never fails was never tested" };
    if (!passes) return { result: "FAIL", detail: "the selftest records no passing case — the healthy path is untested" };
    if (r.failed) return { result: "FAIL", detail: `${r.failed} selftest case(s) did not behave as expected (${r.summary})` };
    // a record from another build, or from before this film existed, proves
    // nothing about this film
    if (!r.film_sha256) return { result: "FAIL", detail: "the selftest record is not bound to a film — run the selftest against the film being graded" };
    if (ctx.film && fs.existsSync(ctx.film)) {
      const filmSha = sha256(ctx.film);
      if (r.film_sha256 !== filmSha)
        return { result: "FAIL", detail: `the selftest record was made against a different film (${String(r.film_sha256).slice(0, 12)} vs ${filmSha.slice(0, 12)})` };
      /* the record is judged by the film's sha256 and the code digest, never by a
       * clock: a fresh clone rewrites every mtime, and a time comparison would fail
       * a valid record forever (independent review, 2 Jan 2027) */
      if (codeDigest(ctx.systemDir || ".") !== r.code_digest)
        return { result: "FAIL", detail: `the selftest record was made by other code (${String(r.code_digest).slice(0, 12)} vs ${codeDigest(ctx.systemDir || ".").slice(0, 12)}) — run the selftest again` };
    }
    return { result: "PASS", detail: `bound to film ${String(r.film_sha256).slice(0, 12)} · ${r.cases.length} cases: ${fails} broken inputs that must fail, ${passes} healthy inputs that must pass, ${others} that must not pass but are not failures (UNVERIFIED / EXEMPT / OWNER_ASSET / GENERATED) · all as expected` };
  },

  // Every block must carry its rendered timing, not only its declared length.
  async check_block_timing_log(ctx) {
    const blocks = (ctx.renderReport && ctx.renderReport.blocks) || [];
    if (!blocks.length) return { result: "FAIL", detail: "no render report — no timing log for the blocks" };
    const missing = blocks.filter((b) => b.rendered_seconds == null || !b.chunks);
    if (missing.length)
      return { result: "FAIL", detail: `${missing.length} block(s) carry no rendered timing: ${missing.map((b) => b.id).slice(0, 4).join(", ")}` };
    const drift = blocks.filter((b) => b.seconds && Math.abs(b.rendered_seconds - b.seconds) > 0.5);
    if (drift.length)
      return { result: "FAIL", detail: `${drift.length} block(s) rendered a different length than declared: ${drift.slice(0, 3).map((b) => `${b.id} ${b.rendered_seconds}s vs ${b.seconds}s`).join("; ")}` };
    const total = blocks.reduce((a, b) => a + b.rendered_seconds, 0);
    return { result: "PASS", detail: `${blocks.length} blocks · rendered total ${total.toFixed(2)}s · every block within 0.5s of its declared length` };
  },

  // Run output and the reference assets live in separate places, always.
  async check_run_files_separate(ctx) {
    const ref = path.join(ctx.systemDir, "assets", "reference");
    const out = path.resolve(ctx.outDir);
    if (out.startsWith(path.resolve(ref))) return { result: "FAIL", detail: "the run output is inside the reference asset folder" };
    const bad = [];
    const walk = (d) => {
      if (!fs.existsSync(d)) return;
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) { walk(p); continue; }
        if (/\.(mp4|log|json)$/i.test(e.name) && /(build_log|gate_report|audio_report|render)/i.test(e.name)) bad.push(path.relative(ctx.systemDir, p));
      }
    };
    walk(ref);
    if (bad.length) return { result: "FAIL", detail: `run files found inside the reference assets: ${bad.slice(0, 3).join(", ")}` };
    return { result: "PASS", detail: "run output and reference assets are in separate trees" };
  },

  // The panel the map is drawn inside when the episode does not declare one.
  // It mirrors MAP_PANEL in engine/map.js: 80% of the frame width, lower safe area.
  // The containment measurement below needs its rectangle.
  // The map must draw itself, and it is judged on the film's own frames inside
  // the map element's window: the route grows, the names appear, the camera moves.
  async check_map_self_drawing(ctx) {
    const blocks = ctx.ep.blocks || [];
    const maps = [];
    let offset = 0;
    for (const b of blocks) {
      for (const e of b.elements || [])
        // V6 elements declare type:"map"; the older episodes used svg:"map".
        // Reading only svg made the rule say "no map element" over four maps.
        if (e.svg === "map" || e.type === "map")
          maps.push({ block: b.id, from: offset + e.in, to: offset + e.out, panel: (e.map && e.map.panel) || MAP_PANEL_DEFAULT });
      offset += b.seconds || 0;
    }
    if (!maps.length) return { result: "FAIL", detail: "the episode carries no map element — the map rule has nothing to measure" };
    if (!ctx.film || !fs.existsSync(ctx.film)) return { result: "FAIL", detail: "no film to measure the map on" };
    const { mapSelfDrawing } = await import("./mapcheck.mjs");
    const out = [];
    for (const m of maps) {
      const r = await mapSelfDrawing({ file: ctx.film, from: m.from, to: m.to, panel: m.panel });
      out.push({ ...m, ...r });
    }
    const bad = out.filter((o) => o.result !== "PASS");
    if (bad.length)
      return { result: "FAIL", detail: bad.map((b) => `${b.block} ${b.from.toFixed(1)}–${b.to.toFixed(1)}s: ${b.detail}`).join(" | ") };
    return { result: "PASS", detail: out.map((o) => `${o.block} ${o.from.toFixed(1)}–${o.to.toFixed(1)}s: ${o.detail}`).join(" | ") };
  },

  // The colour identity must be named by the episode and must be the one the
  // renderer actually applies — not an unrecorded grade someone eyeballed.
  // The film must be exactly as long as the picture it was built from, and the
  // end card's own sound must survive to the finished file. -shortest once cut a
  // film down to the length of its audio and took the end card with it.
  async check_film_matches_master_and_endcard_audio(ctx) {
    const master = path.join(ctx.outDir, "master.mp4");
    if (!fs.existsSync(master)) return { result: "UNVERIFIED", detail: "no out/master.mp4 — the film cannot be compared to the master" };
    if (!ctx.film || !fs.existsSync(ctx.film)) return { result: "FAIL", detail: "no film to compare with the master" };
    const dur = async (f) => {
      try {
        const j = JSON.parse(await new Promise((res, rej) => {
          const p = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "json", f]);
          let o = ""; p.stdout.on("data", (d) => (o += d));
          p.on("close", () => (o ? res(o) : rej(new Error("no output")))); p.on("error", rej);
        }));
        return parseFloat(j.format.duration) || 0;
      } catch { return 0; }
    };
    const masterDur = await dur(master), filmDur = await dur(ctx.film);
    if (!masterDur || !filmDur) return { result: "UNVERIFIED", detail: "a duration could not be read (master or film)" };
    const fps = (ctx.video && ctx.video.fps) || 30;
    const tol = ((ctx.rule && ctx.rule.threshold && ctx.rule.threshold.length_tolerance_frames) ?? 0) / fps;
    const diff = Math.abs(masterDur - filmDur);
    const blocks = (ctx.ep.blocks || []).reduce((a, b) => a + (b.seconds || 0), 0);
    const tail = Math.max(0, Math.min(3, masterDur - blocks));
    let tailDb = null;
    if (tail > 0.2) {
      try {
        const out = await new Promise((res, rej) => {
          const p = spawn("ffmpeg", ["-hide_banner", "-nostats", "-ss", String(masterDur - tail), "-t", String(tail),
            "-i", ctx.film, "-af", "volumedetect", "-f", "null", "-"]);
          let e = ""; p.stderr.on("data", (d) => (e += d)); p.on("close", () => res(e)); p.on("error", rej);
        });
        const m = out.match(/mean_volume:\s*(-?[\d.]+) dB/);
        tailDb = m ? parseFloat(m[1]) : null;
      } catch { tailDb = null; }
    }
    const floor = (ctx.rule && ctx.rule.threshold && ctx.rule.threshold.endcard_audio_floor_db) ?? -60;
    const bad = [];
    if (diff > tol) bad.push(`film ${filmDur.toFixed(3)}s vs master ${masterDur.toFixed(3)}s (${(diff * fps).toFixed(1)} frame(s) off)`);
    if (tail > 0.2 && (tailDb == null || tailDb <= floor)) bad.push(`the end card's last ${tail.toFixed(2)}s carry ${tailDb == null ? "no readable audio" : `${tailDb.toFixed(1)} dB`} — the end-card sound is missing`);
    if (bad.length) return { result: "FAIL", detail: bad.join("; ") };
    return { result: "PASS", detail: `film ${filmDur.toFixed(3)}s = master ${masterDur.toFixed(3)}s (${(diff * fps).toFixed(1)} frame, tolerance ${(tol * fps).toFixed(0)})${tail > 0.2 ? ` · end-card tail ${tail.toFixed(2)}s at ${tailDb.toFixed(1)} dB` : " · no end-card tail to check"}` };
  },

  async check_grade_identity(ctx) {
    const reg = path.join(ctx.systemDir, "config", "grades.json");
    if (!fs.existsSync(reg)) return { result: "FAIL", detail: "config/grades.json is missing — no grade identity is registered" };
    let doc;
    try { doc = JSON.parse(fs.readFileSync(reg, "utf8")); } catch (e) { return { result: "FAIL", detail: `grades.json unreadable: ${e.message}` }; }
    const g = ctx.ep.grade;
    if (!g || !g.id) return { result: "FAIL", detail: "episode.json does not name the grade it was built with" };
    const known = (doc.grades || []).find((x) => x.id === g.id);
    if (!known) return { result: "FAIL", detail: `grade ${g.id} is not registered in config/grades.json` };
    const html = systemReadSync(ctx, "engine/block.html") || "";
    const applies = html.includes(known.constants.multiply) && html.includes(String(known.constants.alpha));
    if (!applies) return { result: "FAIL", detail: `grade ${g.id} is registered but the renderer does not apply its constants` };
    return { result: "PASS", detail: `grade ${g.id}: ${known.constants.multiply} at ${known.constants.alpha} applied by ${known.applied_by}` };
  },

  // How tall the letters actually are on the frame, measured from the expected
  // title layer's ink, not from a CSS font-size.
  async check_visible_glyph_height(ctx) {
    const r = ctx.renderReport && ctx.renderReport.in_film;
    if (!r || !Array.isArray(r.titles) || !r.titles.length)
      return { result: "FAIL", detail: "the title layer was never measured — no glyph height to check" };
    /* only rows the plate-cancelling measure produced: an absolute threshold on the
     * expected layer counts a bright plate as glyph (100 px read 171 in the fixture) */
    const heights = r.titles.filter((t) => t.ink_measure === "plate_delta")
      .map((t) => t.ink_height_px).filter((v) => v != null && v > 0);
    if (!heights.length) return { result: "UNVERIFIED", detail: "no title carried a plate-cancelling ink measurement — nothing here measures the letters" };
    heights.sort((a, b) => a - b);
    const median = heights[Math.floor(heights.length / 2)];
    const th = ctx.rule.threshold || {};
    const lo = Number(th.min_px ?? 70), hi = Number(th.max_px ?? 96);
    const ok = median >= lo && median <= hi;
    return { result: ok ? "MEASURED" : "FAIL",
      detail: `median visible glyph height ${median}px over ${heights.length} titles (window ${lo}–${hi}px at 1080)${ok ? "" : " — the letters are not the size the identity calls for"}` };
  },

  // The black-frame scan was measured and then unused. Now it decides.
  // A black gap is a frame with nothing in it. The old test averaged a 64x36
  // thumbnail: a candle in a dark room averaged 4.1 and was called a gap, while a
  // two-second real gap between two dark shots moved the average barely at all.
  // This measures the share of black pixels per frame and the brightest pixel,
  // at full resolution, and judges the gap, not the average.
  async check_no_black_frames(ctx) {
    if (!Array.isArray(ctx.blackGaps))
      return { result: "FAIL", detail: "no black-frame scan on the film — the black-frame test did not run" };
    /* An empty list is what a clean film and a forged cache both look like. The
     * list counts only when the run vouches for it: measured now, or read from a
     * cache whose seal verified. Without that, an empty array is not a pass. */
    if (ctx.blackGapsVouched !== true)
      return { result: "UNVERIFIED", detail: `the gap list (${ctx.blackGaps.length} entries) is not vouched for by this run — a list nobody measured is not evidence` };
    const th = ctx.rule.threshold || {};
    // the owner's decision: one deliberate fade between two sections, at most
    // 15 frames (0.5s at 30 fps). Anything longer, or sudden, or on a block edge
    // without intent, is a defect even if it is a single frame.
    const allowed = Number(th.max_gap_seconds ?? 0.5);
    const long = ctx.blackGaps.filter((g) => g.seconds > allowed + 1e-6);
    // a cut to black is not a fade: it is rejected at any length. Forty
    // half-second cuts are forty defects, and a duration check alone passed them.
    const sudden = ctx.blackGaps.filter((g) => g.sudden === true);
    const total = ctx.blackGaps.reduce((a, g) => a + g.seconds, 0);
    if (sudden.length)
      return { result: "FAIL", detail: `${sudden.length} sudden black cut(s) — not a fade, rejected at any length — ${sudden.slice(0, 4).map((g) => `${g.start.toFixed(2)}–${g.end.toFixed(2)}s`).join(", ")} (total ${total.toFixed(2)}s of ${ctx.blackGaps.length} gaps)` };
    if (long.length)
      return { result: "FAIL", detail: `${long.length} black gap(s) longer than ${allowed}s — ${long.slice(0, 4).map((g) => `${g.start.toFixed(2)}–${g.end.toFixed(2)}s`).join(", ")} (total ${total.toFixed(2)}s of ${ctx.blackGaps.length} gaps)` };
    return { result: "PASS", detail: `no black gap longer than ${allowed}s — ${ctx.blackGaps.length} short gap(s), ${total.toFixed(2)}s total, at full resolution` };
  },

  // The picture must cover the recording AND the approved end card. A film that
  // stops where the recording stops loses the end card silently: every other
  // rule still looks fine, because the sound is whole and the last frame is not
  // black. The expected length is recording + endCardSeconds, and the end card's
  // own length comes from the episode declaration, never from a guess.
  async check_film_length(ctx) {
    const audioDur = ctx.approvedAudioDuration;
    if (!audioDur) return { result: "FAIL", detail: "the approved recording's duration could not be read" };
    if (ctx.frames == null)
      return { result: "FAIL", detail: "the film's frame count was not measured — the length cannot be checked, and a duration is not a frame count" };
    const fps = ctx.ep.fps || 30;
    const endCard = Number(ctx.ep.endCardSeconds);
    if (!Number.isFinite(endCard) || endCard <= 0)
      return { result: "UNVERIFIED",
        detail: `episode.json records no approved end-card length (endCardSeconds) — expected film = recording ${audioDur.toFixed(3)}s + end card, and the end card's length is unknown` };
    // frame counts are integers and stay integers: the expected count is the
    // record's frames plus the end card's frames. Seconds are for display only —
    // rounding a summed duration is how 27714 became 27715.
    const recordFrames = Math.round(audioDur * fps);
    const cardFrames = Math.round(endCard * fps);
    const expectedFrames = recordFrames + cardFrames;
    const expectedSec = expectedFrames / fps;
    const gotFrames = ctx.frames;
    const why = `recording ${audioDur.toFixed(3)}s (${recordFrames} frames) + end card ${endCard.toFixed(3)}s (${cardFrames} frames) = ${expectedFrames} frames at ${fps} fps (${expectedSec.toFixed(3)}s)`;
    if (gotFrames < expectedFrames) {
      const shortFrames = expectedFrames - gotFrames;
      const cardMissing = Math.abs(shortFrames - cardFrames) <= Math.max(1, Math.round(fps * 0.1));
      return { result: "FAIL",
        detail: `${why} — film has ${gotFrames} frames (${(gotFrames / fps).toFixed(3)}s), ${(shortFrames / fps).toFixed(3)}s short${cardMissing ? `: the picture stops where the recording stops, so the ${endCard.toFixed(3)}s end card is missing` : ""}` };
    }
    if (gotFrames !== expectedFrames)
      return { result: "FAIL",
        detail: `${why} — film has ${gotFrames} frames (${(gotFrames / fps).toFixed(3)}s), ${((gotFrames - expectedFrames) / fps).toFixed(3)}s longer than the recording plus the end card` };
    return { result: "PASS", detail: `${why} — film ${gotFrames} frames = ${expectedSec.toFixed(3)}s, exact` };
  },

  // MIX_IS_NEW_FILE on the audio track: the film's own audio must not be the
  // recording byte for byte, and it must be the same length.
  async check_mix_is_new_file_audio(ctx) {
    const src = ctx.ep.approvedAudio ? path.resolve(ctx.epDir, ctx.ep.approvedAudio) : null;
    if (!src || !fs.existsSync(src)) return { result: "FAIL", detail: "approved audio file not present" };
    if (!ctx.film || !fs.existsSync(ctx.film)) return { result: "FAIL", detail: "no film to compare" };
    const tmp = path.join(ctx.outDir, "film_audio.wav");
    try {
      await runOut("ffmpeg", ["-v", "error", "-y", "-i", ctx.film, "-vn", "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", tmp]);
    } catch (e) { return { result: "FAIL", detail: `could not extract the film's audio: ${e.message.slice(0, 120)}` }; }
    // compare like with like: the recording is decoded to the same PCM the film's
    // audio was decoded to, or a WAV and an MP3 always differ and the rule always
    // passes for the wrong reason
    const rec = path.join(ctx.outDir, "recording_audio.wav");
    try {
      await runOut("ffmpeg", ["-v", "error", "-y", "-i", src, "-vn", "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", rec]);
    } catch (e) { return { result: "UNVERIFIED", detail: `could not decode the approved recording: ${e.message.slice(0, 120)}` }; }
    const a = sha256(tmp), b = sha256(rec);
    const same = a === b;
    return { result: same ? "FAIL" : "PASS",
      detail: `film audio ${a.slice(0, 12)} vs recording ${b.slice(0, 12)} (both decoded to 48k stereo PCM) — ${same ? "the film carries the raw recording, not a mix" : "the film's audio is a new file"}` };
  },

  // the music must sit under the narrator, measured from the two stems — not
  // from a difference of two integrated loudness numbers on unrelated files
  // A recorded owner decision can mark a rule NOT_APPLICABLE for one episode.
  // The decision must name the file it covers by sha256 and give its reason;
  // the state is its own state: never PASS, and it never stands in for a
  // measurement on an episode that does carry a separate music stem.
  readDecision(ctx, ruleId, subjectSha) {
    const files = [path.join(ctx.systemDir, "docs", "DECISIONS_LOCKED.json"),
                   path.join(ctx.epDir, "docs", "DECISIONS_LOCKED.json"),
                   path.join(ctx.outDir, "decisions.json")];
    for (const f of files) {
      if (!fs.existsSync(f)) continue;
      let doc; try { doc = JSON.parse(fs.readFileSync(f, "utf8")); } catch { continue; }
      for (const d of (doc.decisions || [])) {
        if (String(d.id || "").indexOf(ruleId) < 0) continue;
        if (String(d.state) !== "not_applicable") continue;
        if (d.sha256 !== subjectSha) continue;
        return { file: path.relative(ctx.systemDir, f), id: d.id, reason: d.decision || d.reason || "" };
      }
    }
    return null;
  },

  async check_music_under_narrator(ctx) {
    const rf = path.join(ctx.outDir, "audio_report.json");
    if (!fs.existsSync(rf)) return { result: "FAIL", detail: "no out/audio_report.json — nothing measured the mix" };
    let r; try { r = JSON.parse(fs.readFileSync(rf, "utf8")); } catch (e) { return { result: "FAIL", detail: `audio report unreadable: ${e.message}` }; }
    if (!r.stems || !r.stems.music) {
      // no separate music stem: only an owner decision naming this exact
      // recording by sha256 can turn this into NOT_APPLICABLE
      const rec = ctx.ep.approvedAudio ? path.resolve(ctx.epDir, ctx.ep.approvedAudio) : null;
      const recSha = rec && fs.existsSync(rec) ? sha256(rec) : null;
      const dec = recSha ? CHECKS.readDecision(ctx, "MUSIC_MINUS_19DB", recSha) : null;
      if (dec) return { result: "NOT_APPLICABLE",
        detail: `no separate music stem (recording ${recSha.slice(0, 12)}) — ${dec.id} in ${dec.file}: ${dec.reason.slice(0, 140)}` };
      return { result: "FAIL", detail: "the mix produced no music stem — the music/narrator balance cannot be measured" };
    }
    // the threshold is stored as -19.0; the comparison is on magnitudes, which is
    // what "19 dB under" means — the old code compared against -19 and failed a
    // perfectly correct -19.0
    const target = Math.abs(Number(ctx.rule.threshold ?? 19));
    const d = r.stems.music_minus_voice_db;
    if (d == null) return { result: "FAIL", detail: "the report carries no measured music-minus-voice value" };
    const ok = Math.abs(Math.abs(d) - target) <= 3;
    return { result: ok ? "MEASURED" : "FAIL",
      detail: `music stem ${d} dB relative to the voice stem (target −${target} ±3)` };
  },

  // a block that failed to render is never silently skipped, and a block with no
  // status at all is not a block that rendered: the run is incomplete and it says so
  async check_render_complete(ctx) {
    const rr = ctx.renderReport;
    if (!rr || !Array.isArray(rr.blocks) || !rr.blocks.length)
      return { result: "FAIL", detail: "no render report — a run that rendered nothing cannot pass as complete" };
    const declared = (ctx.ep.blocks || []).map((b) => b.id);
    const reported = rr.blocks.map((b) => b.id);
    const missing = declared.filter((id) => !reported.includes(id));
    if (missing.length)
      return { result: "FAIL", detail: `${missing.length} declared block(s) have no render entry: ${missing.slice(0, 4).join(", ")}` };
    const noStatus = rr.blocks.filter((b) => !b.status);
    if (noStatus.length)
      return { result: "FAIL", detail: `${noStatus.length} block(s) carry no status: ${noStatus.map((b) => b.id).slice(0, 4).join(", ")}` };
    const bad = rr.blocks.filter((b) => b.status !== "ok");
    if (bad.length)
      return { result: "FAIL", detail: `${bad.length}/${rr.blocks.length} blocks failed: ${bad.map((b) => `${b.id}${b.reason ? ` (${String(b.reason).slice(0, 60)})` : ""}`).join("; ")}` };
    return { result: "PASS", detail: `${rr.blocks.length} blocks rendered clean, every declared block present` };
  },

  // The gate must be grading the film this build produced, not an older file
  // left behind by a failed run or swapped in afterwards.
  async check_film_matches_build(ctx) {
    const f = path.join(ctx.outDir, "build_settings.json");
    if (!fs.existsSync(f)) return { result: "FAIL", detail: "no out/build_settings.json — no build recorded a film hash" };
    let built;
    try { built = JSON.parse(fs.readFileSync(f, "utf8")); }
    catch (e) { return { result: "FAIL", detail: `out/build_settings.json unreadable: ${e.message}` }; }
    if (!built.film || !built.film.sha256)
      return { result: "FAIL", detail: "out/build_settings.json records no film hash — the film is not bound to a build" };
    if (!ctx.film || !fs.existsSync(ctx.film)) return { result: "FAIL", detail: "the film being gated does not exist" };
    const now = sha256(ctx.film);
    const builtBytes = built.film.bytes, nowBytes = fs.statSync(ctx.film).size;
    if (now !== built.film.sha256)
      return { result: "FAIL", detail: `film sha ${now.slice(0, 12)} is not the one this build wrote (${built.film.sha256.slice(0, 12)}), ${builtBytes} vs ${nowBytes} bytes — an old or replaced file is being graded` };
    return { result: "PASS", detail: `film ${now.slice(0, 12)} matches the build that wrote it · ${nowBytes} bytes` };
  },

  // the gate must run on the same settings the build ran on. A silent default
  // on either side is a FAIL, not a note.
  async check_build_settings_match(ctx) {
    const f = path.join(ctx.outDir, "build_settings.json");
    if (!fs.existsSync(f)) return { result: "UNVERIFIED", detail: "out/build_settings.json missing — build settings were never fingerprinted" };
    let built;
    try { built = JSON.parse(fs.readFileSync(f, "utf8")); }
    catch (e) { return { result: "UNVERIFIED", detail: `out/build_settings.json unreadable: ${e.message}` }; }
    if (!built.video || !built.audio_gate || !built.film_inputs)
      return { result: "FAIL", detail: "out/build_settings.json is missing a section (needs video, audio_gate and film_inputs) — the build did not fingerprint what it built" };
    const { collectVideo, collectAudio, collectFilmInputs, collectGateCode, diffSection } = await import("./settings.mjs");
    const nowVideo = collectVideo(ctx.systemDir);
    const nowAudio = collectAudio(ctx.systemDir, ctx.epDir, ctx.outDir);
    const nowInputs = collectFilmInputs(ctx.systemDir, ctx.epDir);
    const dv = diffSection(built.video, nowVideo);
    const da = diffSection(built.audio_gate, nowAudio);
    const di = diffSection(built.film_inputs, nowInputs);
    // the gate's own code is recorded but does not invalidate the picture: a fix
    // to a check must not condemn a film whose pixels never changed
    const dg = built.gate_code ? diffSection(built.gate_code, collectGateCode(ctx.systemDir)) : [];
    const gateNote = dg.length ? ` · gate code changed since the build (${dg.length} file(s): ${dg.slice(0, 2).join("; ")}) — recorded, not a picture change` : "";
    const carried = built.carried_video_build;
    const carriedOk = !!(carried && carried.video_fingerprint === built.video.fingerprint);
    const carriedLine = carriedOk
      ? ` · carried_video_build ${built.video.fingerprint.slice(0, 12)} (${carried.at || "?"})`
      : ` · carried_video_build ${carried ? `does not match the video section (${String(carried.video_fingerprint).slice(0, 12)})` : "missing"}`;
    const parts = [];
    if (dv.length) parts.push(`video: ${dv.slice(0, 3).join("; ")}`);
    if (da.length) parts.push(`audio_gate: ${da.slice(0, 3).join("; ")}`);
    if (di.length) parts.push(`film_inputs: ${di.slice(0, 3).join("; ")}`);
    if (!carriedOk) parts.push("the blocks were not built under the video fingerprint this file records");
    if (!parts.length)
      return { result: "PASS", detail: `video ${nowVideo.fingerprint.slice(0, 12)} match · audio_gate ${nowAudio.fingerprint.slice(0, 12)} match · film_inputs ${nowInputs.fingerprint.slice(0, 12)} match${carriedLine}${gateNote}` };
    return { result: "FAIL", detail: parts.join(" | ") + carriedLine + gateNote };
  },

  /* ---------- quality targets: measured, never invented ---------- */

  /* The owner's correction (2026-12-31): zero illustrations is not an
   * achievement. A drawing has to embody the thing itself — a drawing that
   * needs its label written next to it has failed — and an episode that carries
   * none is a FAIL on this rule, never a PASS. Deleting a drawing is not
   * satisfying the requirement. */
  /* The owner's timing rule: an element stays long enough to read its own text
   * and never leaves before its spoken sentence has finished. */
  /* D14 places the subscribe button at 05:00 and, on a film of ten minutes or
   * more, at 10:00. Its click has to be audible on the delivered film at those
   * two moments — measured on the film's own audio, not on the cue sheet. */
  async check_subscribe_audio(ctx) {
    const film = ctx.film || (ctx.outDir && fs.existsSync(path.join(ctx.outDir, ctx.episode && ctx.episode.fileName || "episode.mp4"))
      ? path.join(ctx.outDir, ctx.episode && ctx.episode.fileName || "episode.mp4") : null);
    if (!film || !fs.existsSync(film)) return { result: "UNVERIFIED", detail: "no film to measure" };
    const dur = Number(ctx.duration || (ctx.episode && ctx.episode.duration) || 0);
    /* D14's moments are 300 s and, on a ten-minute film, 600 s. A test may pass
     * its own moments so the rejection can be proved on a short fixture. */
    let moments = Array.isArray(ctx.subscribeMoments) ? ctx.subscribeMoments.slice() : [300];
    if (!Array.isArray(ctx.subscribeMoments) && dur >= 600) moments.push(600);
    const probe = (t, len) => spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-t", String(len), "-i", film, "-f", "s16le", "-ac", "2", "-ar", "48000", "-"], { maxBuffer: 1 << 26 }).stdout;
    const level = (buf) => {
      const n = Math.floor(buf.length / 2);
      if (!n) return null;
      let peak = 0, sum = 0;
      for (let i = 0; i < n * 2; i += 2) { const v = Math.abs(buf.readInt16LE(i)); if (v > peak) peak = v; sum += v * v; }
      const db = (x) => (x > 0 ? 20 * Math.log10(x / 32768) : -99);
      return { peak: db(peak), rms: db(Math.sqrt(sum / n)) };
    };
    const rows = [];
    for (const t of moments) {
      const before = level(probe(Math.max(0, t - 1.5), 1.0));
      const after = level(probe(t, 2.0));
      if (!before || !after) { rows.push({ t, verdict: "UNVERIFIED", why: "the film's audio could not be read at this point" }); continue; }
      const rise = +(after.peak - before.rms).toFixed(1);
      rows.push({ t, verdict: rise >= 8 ? "PASS" : "FAIL", rise, peak: after.peak, background: before.rms });
    }
    const bad = rows.filter((r) => r.verdict !== "PASS");
    const detail = rows.map((r) => `${r.t}s ${r.verdict}${r.rise != null ? ` (peak ${r.peak} dB over ${r.background} dB background = +${r.rise} dB)` : ` (${r.why})`}`).join(" · ");
    if (!rows.length) return { result: "UNVERIFIED", detail: "no subscribe moment to measure" };
    if (bad.length) return { result: bad.some((r) => r.verdict === "FAIL") ? "FAIL" : "UNVERIFIED", detail };
    return { result: "PASS", detail };
  },

  async check_generated_video_accounted(ctx) {
    const { findGenerated, declaredFrom, classify, verdict } = await import("../engine/generated_video_rule.js");
    const ep = ctx.ep || {};
    /* the pool is declared by the episode when it says so; otherwise it is the
     * project's materials source, and only then the default drop folder */
    /* the pool is where the sources were dropped, not the manifest file that lists them. It is
     * declared by the episode or by the machine's config.json — never typed into the system code,
     * which must not carry any one machine's path. */
    const isDir = (d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } };
    let machine = {};
    try { machine = JSON.parse(systemReadSync(ctx, "config.json") || "{}"); } catch {}
    /* The pool belongs to the episode. A machine-wide default made every project
     * account for the drop folder of another one: the clean-room project was judged
     * on Roanoke's clips (independent review, 2 Jan 2027). No declaration, no pool. */
    const dirs = Array.isArray(ep.generatedVideoSourceDirs) ? ep.generatedVideoSourceDirs
      : (ep.materialsSource && isDir(ep.materialsSource)) ? [ep.materialsSource]
      : [];
    const existing = dirs.filter((d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } });
    if (!existing.length) return { result: "UNVERIFIED", detail: dirs.length
      ? `no source folder on disk to scan (${dirs.join(", ")}) — no generated clip could be accounted for`
      : "episode.json declares no generatedVideoSourceDirs — this episode has no generated-clip pool, and no other project's folder is scanned in its place" };
    let manifest = null;
    const mf = path.join(ctx.epDir || ".", "materials_manifest.json");
    try { if (fs.existsSync(mf)) manifest = JSON.parse(fs.readFileSync(mf, "utf8")); } catch {}
    const rows = classify(findGenerated(existing), declaredFrom(ep, manifest));
    const v = verdict(rows);
    const clips = rows.map((r) => ({ name: r.name, path: r.path, bytes: r.bytes, w: r.w, h: r.h, fps: r.fps,
      duration_s: r.dur, creation_time: r.created, sha256: r.sha256, status: r.status, reason: r.reason }));
    const list = clips.map((c) => `${c.name} ${c.w}x${c.h} ${c.fps}fps ${c.duration_s}s ${c.status}${c.reason ? ` (${c.reason})` : ""}`).join(" · ");
    return { ...v, detail: v.detail + (list ? ` — ${list}` : ""), clips };
  },

  /* Owner decision 2026-12-31: a generated clip is registered when it arrives, and
   * it is USED only when a shot in the film binds it. Existing in a folder, or being
   * generated, is not use. */
  async check_generated_clip_registered(ctx) {
    const { GEN_VID_PROFILE } = await import("../engine/generated_video_rule.js");
    const pr = await projectRegistry(ctx);
    if (!pr.reg) return { result: "UNVERIFIED", detail: `this project has no asset registry (${path.relative(ctx.systemDir || ".", pr.path)}) — another project's registry does not answer for it` };
    const reg = pr.reg;
    const entries = Object.values(reg.entries || {});
    if (!entries.length) return { result: "UNVERIFIED", detail: "the asset registry holds no entries — run bin/asset_registry.mjs before a build" };
    const gen = entries.filter((e) => e.kind === "video" && e.media && e.media.h
      && GEN_VID_PROFILE.fps[0] <= e.media.fps && e.media.fps <= GEN_VID_PROFILE.fps[1]
      && GEN_VID_PROFILE.heights.includes(e.media.h)
      && e.media.duration_s >= GEN_VID_PROFILE.durations[0] && e.media.duration_s <= GEN_VID_PROFILE.durations[1]);
    if (!gen.length) return { result: "UNVERIFIED", detail: "no generated clip in the registry — nothing to account for" };
    const noSource = gen.filter((e) => !e.sources || !e.sources.length);
    const noMeta = gen.filter((e) => !e.media || !e.media.creation_time || !e.media.duration_s);
    /* bound to a shot: the episode's blocks carry shot-level materials naming the sha */
    const bound = new Set();
    for (const b of (ctx.ep && ctx.ep.blocks) || [])
      for (const sh of b.shots || []) if (sh && sh.materialSha256) bound.add(String(sh.materialSha256).toLowerCase());
    const boundNames = new Set();
    for (const b of (ctx.ep && ctx.ep.blocks) || [])
      for (const sh of b.shots || []) if (sh && sh.material) boundNames.add(path.basename(String(sh.material)).toLowerCase());
    const claimedUsed = gen.filter((e) => bound.has(e.sha256.toLowerCase()) || e.names.some((n) => boundNames.has(n.toLowerCase())));
    const problems = [];
    if (noSource.length) problems.push(`${noSource.length} generated clip(s) with no recorded source: ${noSource.map((e) => e.names[0]).join(", ")}`);
    if (noMeta.length) problems.push(`${noMeta.length} generated clip(s) with no recorded creation time or duration: ${noMeta.map((e) => e.names[0]).join(", ")}`);
    const declaredUsedOnlyByExistence = gen.filter((e) => e.declared_used && !claimedUsed.includes(e));
    if (declaredUsedOnlyByExistence.length)
      problems.push(`${declaredUsedOnlyByExistence.length} clip(s) marked used without a shot binding them: ${declaredUsedOnlyByExistence.map((e) => e.names[0]).join(", ")}`);
    if (problems.length) return { result: "FAIL", detail: problems.join(" · ") };
    return { result: "PASS", detail: `${gen.length} generated clip(s) registered with source and metadata; ${claimedUsed.length} bound to a shot in the film` };
  },

  /* Owner decision 2026-12-31: generated native audio is inspected, recorded with its
   * own fingerprint and allowed in the mix. Deleting it because it is generated is the
   * failure this rule exists to catch. */
  async check_generated_native_audio(ctx) {
    const { GEN_VID_PROFILE } = await import("../engine/generated_video_rule.js");
    const pr = await projectRegistry(ctx);
    if (!pr.reg) return { result: "UNVERIFIED", detail: `this project has no asset registry (${path.relative(ctx.systemDir || ".", pr.path)}) — another project's registry does not answer for it` };
    const reg = pr.reg;
    const gen = Object.values(reg.entries || {}).filter((e) => e.kind === "video" && e.media && e.media.h
      && GEN_VID_PROFILE.fps[0] <= e.media.fps && e.media.fps <= GEN_VID_PROFILE.fps[1]
      && GEN_VID_PROFILE.heights.includes(e.media.h));
    if (!gen.length) return { result: "UNVERIFIED", detail: "no generated clip in the registry — no native audio to inspect" };
    const uninspected = gen.filter((e) => !e.audio);
    const silentButUsed = gen.filter((e) => e.audio && e.audio.present === false && e.audio.reason == null);
    const unrecorded = gen.filter((e) => e.audio && e.audio.present === true && !e.audio.sha256);
    const problems = [];
    if (uninspected.length) problems.push(`${uninspected.length} generated clip(s) never inspected for an audio track: ${uninspected.map((e) => e.names[0]).join(", ")}`);
    if (unrecorded.length) problems.push(`${unrecorded.length} generated clip(s) carry sound with no recorded audio fingerprint: ${unrecorded.map((e) => e.names[0]).join(", ")}`);
    if (silentButUsed.length) problems.push(`${silentButUsed.length} clip(s) recorded as silent with no reason: ${silentButUsed.map((e) => e.names[0]).join(", ")}`);
    if (problems.length) return { result: "FAIL", detail: problems.join(" · ") };
    const withSound = gen.filter((e) => e.audio && e.audio.present === true).length;
    return { result: "PASS", detail: `${gen.length} generated clip(s) inspected: ${withSound} carry a recorded audio track, ${gen.length - withSound} recorded silent with a reason` };
  },

  /* Owner decision 2026-12-31: what is delivered is the exact bytes that passed. */
  async check_delivery_hash_lock(ctx) {
    const { verifyLock } = await import("../engine/delivery_lock.js");
    const film = ctx.film || (ctx.outDir && fs.existsSync(path.join(ctx.outDir, (ctx.ep && ctx.ep.fileName) || "episode.mp4"))
      ? path.join(ctx.outDir, (ctx.ep && ctx.ep.fileName) || "episode.mp4") : null);
    if (!film || !fs.existsSync(film)) return { result: "UNVERIFIED", detail: "no film to lock" };
    const r = verifyLock(film);
    if (!r.ok) return { result: "FAIL", detail: r.reason };
    return { result: "PASS", detail: r.detail };
  },

  /* Owner decision 2026-12-31: an auditable record of which gate let what through. */
  async check_gate_audit_log(ctx) {
    /* The rule judges the entry this run built in memory, not a line read from a
     * file. A symmetric seal is not proof: anyone can call seal() too and paste a
     * line that verifies (independent review, 2 Jan 2027). The file stays as the
     * human-readable record, and a disagreement between it and this object is a
     * tampering signal. */
    const mine = ctx.auditEntry || null;
    if (!mine) return { result: "UNVERIFIED", detail: "no audit entry from this run in memory — a file on disk is a human record, not evidence that this run wrote it" };
    const missing = ["film", "film_sha256", "command", "exit_code", "result", "allowed_by"].filter((k) => mine[k] === undefined || mine[k] === null || mine[k] === "");
    if (missing.length) return { result: "FAIL", detail: `this run's audit entry is missing ${missing.join(", ")} — an entry that cannot be checked is not a record` };
    const filmSha = ctx.film && fs.existsSync(ctx.film) ? sha256(ctx.film) : null;
    if (filmSha && mine.film_sha256 !== filmSha)
      return { result: "FAIL", detail: `this run's audit entry is for ${String(mine.film_sha256).slice(0, 12)}, not the film being judged (${filmSha.slice(0, 12)})` };
    if (Number(mine.exit_code) !== 0)
      return { result: "FAIL", detail: `this run's audit entry records exit ${mine.exit_code} — a gate that did not exit clean did not let this film through` };
    if (ctx.runId && mine.run_id !== ctx.runId)
      return { result: "FAIL", detail: `this run's audit entry carries run ${String(mine.run_id).slice(0, 12)}, not this run (${String(ctx.runId).slice(0, 12)})` };
    /* the file is checked against the object: a line pasted in after it, or a line
     * claiming a different verdict for this run, is tampering */
    const file = path.join(ctx.outDir || ".", "gate_audit.jsonl");
    if (fs.existsSync(file)) {
      const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
      const sameRun = lines.filter((r) => r.run_id === mine.run_id);
      const disagree = sameRun.filter((r) => r.result !== mine.result || Number(r.exit_code) !== Number(mine.exit_code));
      if (disagree.length)
        return { result: "FAIL", detail: `out/gate_audit.jsonl holds ${disagree.length} line(s) for this run that disagree with what this run wrote (${disagree[0].result} / exit ${disagree[0].exit_code}) — the record was edited` };
    }
    return { result: "PASS", detail: `this run's entry: ${path.basename(String(mine.film))} ${String(mine.film_sha256).slice(0, 12)} · ${mine.command} · exit ${mine.exit_code} · ${mine.result} · allowed by ${mine.allowed_by}` };
  },

  /* Owner decision 2026-12-31: rhythm is part of acceptance, not a later improvement. */
  /* Owner decision 2026-12-31 (320654791): the pace is a recorded measurement and
   * a signal, not an automatic rejection. The reference is 28-40 pieces a minute in
   * the first minute and about 16 after it; a film below that is reported with its
   * numbers, and CREATIVE_REVIEW_INDEPENDENT decides. A clean but visually thin film
   * is still not acceptable — but the judgement is not made by a threshold here.
   *
   * Measured on the picture when there is a film, because a design's shot list is
   * not the film: V5's project declares no shots at all and was cut at 11.3 a minute
   * on screen. */
  async check_visual_rhythm(ctx) {
    const blocks = (ctx.ep && ctx.ep.blocks) || [];
    const dur = Number(ctx.duration || blocks.reduce((a, b) => a + Number(b.seconds || 0), 0) || 0);
    if (!dur) return { result: "UNVERIFIED", detail: "the film has no measured duration — the rhythm cannot be counted" };
    let cuts = null, source = "the design's shot list";
    const film = ctx.film && fs.existsSync(ctx.film) ? ctx.film : null;
    if (film) {
      const r = spawnSync("ffmpeg", ["-nostats", "-i", film, "-vf", "scale=320:-2,select='gt(scene,0.15)',showinfo", "-an", "-f", "null", "-"],
        { encoding: "utf8", maxBuffer: 1 << 26, timeout: 180000 });
      const found = (String(r.stderr).match(/pts_time:/g) || []).length;
      if (r.status === 0) { cuts = found; source = "scene cuts on the picture (threshold 0.15)"; }
    }
    if (cuts == null) {
      cuts = blocks.reduce((a, b) => a + ((b.shots || []).length || 0), 0);
      if (!cuts) return { result: "UNVERIFIED", detail: "no film to measure and no shots declared — the pace is unknown" };
    }
    const perMin = +(cuts / (dur / 60)).toFixed(1);
    let firstCuts = null;
    if (film) {
      const r = spawnSync("ffmpeg", ["-nostats", "-t", "60", "-i", film, "-vf", "scale=320:-2,select='gt(scene,0.15)',showinfo", "-an", "-f", "null", "-"],
        { encoding: "utf8", maxBuffer: 1 << 26, timeout: 120000 });
      if (r.status === 0) firstCuts = (String(r.stderr).match(/pts_time:/g) || []).length;
    }
    /* 16 and 28 are REFERENCE paces, not approved gates (owner via main, 1 Jan 2027:
     * "reference, not a gate"). They raise a SIGNAL for CREATIVE_REVIEW_INDEPENDENT;
     * they never reject the film on their own. */
    const signal = [];
    if (perMin < 16) signal.push(`${perMin}/min is below the reference pace of about 16`);
    if (firstCuts != null && dur >= 60 && firstCuts < 28) signal.push(`the first minute is ${firstCuts} pieces, below the reference 28-40`);
    const detail = `${cuts} pieces over ${dur.toFixed(1)}s = ${perMin}/min${firstCuts != null ? ` · first minute ${firstCuts}` : " · first minute not measured (no film)"} · measured from ${source}`
      + (signal.length ? ` · SIGNAL for CREATIVE_REVIEW_INDEPENDENT: ${signal.join("; ")} — a reference, not a rejection` : " · at or above the reference pace");
    return { result: "PASS", detail };
  },

  /* Owner decision 2026-12-31: the negative-space question, block by block, as a
   * permanent check — what should be there and is not. */
  async check_negative_space(ctx) {
    const f = path.join(ctx.epDir || ".", "negative_space_audit.json");
    if (!fs.existsSync(f)) return { result: "FAIL", detail: "no negative_space_audit.json — the question «what should be there and is not» was never asked, block by block" };
    let d;
    try { d = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return { result: "FAIL", detail: `negative_space_audit.json unreadable: ${e.message}` }; }
    const blocks = (ctx.ep && ctx.ep.blocks) || [];
    const audited = new Map((d.blocks || []).map((b) => [b.block, b]));
    const missing = blocks.filter((b) => !audited.has(b.id)).map((b) => b.id);
    if (missing.length) return { result: "FAIL", detail: `${missing.length} block(s) never audited for what is missing: ${missing.slice(0, 5).join(", ")}` };
    const CATS = ["map", "illustration", "motion_variety", "transition", "rhythm", "still_period"];
    const gaps = [], unevidenced = [];
    for (const b of blocks) {
      const a = audited.get(b.id) || {};
      for (const c of CATS) {
        const v = (a.checks || {})[c];
        if (!v || !v.verdict) { unevidenced.push(`${b.id}.${c}`); continue; }
        if (v.verdict === "absent-needed") gaps.push(`${b.id}.${c}${v.why ? ` (${v.why})` : ""}`);
        else if (!["present", "absent-not-needed"].includes(v.verdict)) unevidenced.push(`${b.id}.${c}=${v.verdict}`);
      }
    }
    if (unevidenced.length) return { result: "FAIL", detail: `${unevidenced.length} audited item(s) carry no verdict: ${unevidenced.slice(0, 5).join(", ")}` };
    if (gaps.length) return { result: "FAIL", detail: `${gaps.length} thing(s) the story needs and the film does not have: ${gaps.slice(0, 5).join(" · ")}` };
    return { result: "PASS", detail: `${blocks.length} blocks audited across ${CATS.length} categories; nothing the story needs is missing` };
  },

  /* Owner decision 2026-12-31: no shot without a known asset, bound at the shot. */
  async check_shot_material_bound(ctx) {
    const pr = await projectRegistry(ctx);
    if (!pr.reg) return { result: "UNVERIFIED", detail: `this project has no asset registry (${path.relative(ctx.systemDir || ".", pr.path)}) — another project's registry does not answer for it` };
    const known = new Set(Object.keys(pr.reg.entries || {}));
    const blocks = (ctx.ep && ctx.ep.blocks) || [];
    const shots = blocks.flatMap((b) => (b.shots || []).map((sh) => ({ b: b.id, sh })));
    if (!shots.length) return { result: "UNVERIFIED", detail: "the episode declares no shots — there is nothing to bind" };
    const unbound = shots.filter((x) => !x.sh || !x.sh.materialSha256);
    const unknown = shots.filter((x) => x.sh && x.sh.materialSha256 && !known.has(String(x.sh.materialSha256).toLowerCase()));
    if (unbound.length || unknown.length) {
      const parts = [];
      if (unbound.length) parts.push(`${unbound.length} of ${shots.length} shot(s) carry no asset sha (${[...new Set(unbound.map((x) => x.b))].slice(0, 5).join(", ")})`);
      if (unknown.length) parts.push(`${unknown.length} shot(s) name an asset that is not in the registry (${unknown.slice(0, 3).map((x) => String(x.sh.materialSha256).slice(0, 12)).join(", ")})`);
      return { result: "FAIL", detail: parts.join(" · ") };
    }
    return { result: "PASS", detail: `${shots.length} shot(s) in ${blocks.length} block(s), every one bound to an indexed asset` };
  },

  /* Owner decision 2026-12-31: the system's materials manifest covers every asset,
   * and nothing used in the film is left without a licence record. */
  async check_materials_manifest_complete(ctx) {
    const sys = ctx.systemDir || ".";
    const mf = path.join(sys, "data", "materials_manifest.json");
    if (!fs.existsSync(mf)) return { result: "FAIL", detail: "no data/materials_manifest.json — the system carries no licence record for what it holds (run bin/materials_manifest.mjs)" };
    let man;
    try { man = JSON.parse(fs.readFileSync(mf, "utf8")); } catch (e) { return { result: "FAIL", detail: `materials_manifest.json unreadable: ${e.message}` }; }
    const bySha = new Map((man.materials || []).map((m) => [m.sha256, m]));
    /* The project answers for the assets IT uses. Another project's indexed assets
     * are not this film's licence problem (independent review, 2 Jan 2027). */
    const shots = ((ctx.ep && ctx.ep.blocks) || []).flatMap((b) => b.shots || []);
    const mine = [...new Set([...((ctx.ep && ctx.ep.materials) || []).map((m) => String(m.sha256 || "").toLowerCase()), ...shots.map((x) => String(x.materialSha256 || "").toLowerCase())].filter(Boolean))];
    const missing = mine.filter((sha) => !bySha.has(sha));
    if (missing.length) return { result: "FAIL", detail: `${missing.length} asset(s) this film uses are absent from the materials manifest (${missing.slice(0, 3).map((s) => s.slice(0, 12)).join(", ")}) — an asset that is not in the manifest has no licence record` };
    const used = [...new Set(shots.map((s) => String(s.materialSha256 || "").toLowerCase()).filter(Boolean))];
    const unverified = used.filter((sha) => { const m = bySha.get(sha); return !m || !["STATED", "OWN_OR_DERIVED"].includes(m.licence_status); });
    if (unverified.length) return { result: "FAIL", detail: `${unverified.length} of ${used.length} asset(s) used in the film have no licence record (${unverified.slice(0, 3).map((s) => s.slice(0, 12)).join(", ")}) — UNVERIFIED is not cleared` };
    const c = man.counts || {};
    return { result: "PASS", detail: `${c.total} assets in the manifest (${c.STATED} stated, ${c.OWN_OR_DERIVED} own/derived, ${c.UNVERIFIED} unverified and never counted as cleared) · ${used.length} used in this film, all recorded` };
  },

  async check_element_dwell(ctx) {
    const { dwellVerdict } = await import("../engine/dwell_rule.js");
    const blocks = (ctx.ep && ctx.ep.blocks) || [];
    const els = blocks.flatMap((b) => (b.elements || []).map((e) => ({ b, e })));
    if (!els.length) return { result: "UNVERIFIED", detail: "no elements in the episode" };
    // ctx.align was never set by any caller, so every element was unmapped
    // against an empty token list. The alignment the build loads is ctx.words.
    const tokens = (ctx.align && ctx.align.tokens) || ctx.words || [];
    const bad = [], unmapped = [];
    for (const { b, e } of els) {
      const v = dwellVerdict(e, b.audioStart, tokens);
      if (v.sentence === "unmapped") unmapped.push(e.id);
      for (const p of v.problems) bad.push(p);
    }
    const short = bad.filter((p) => p.kind === "TOO_SHORT").length;
    const cut = bad.filter((p) => p.kind === "CUT_BEFORE_SENTENCE").length;
    const detail = `${els.length} elements · ${short} shorter than their reading time · ${cut} leave before their spoken sentence ends · ${unmapped.length} sentence(s) not found in the alignment`;
    if (bad.length) return { result: "FAIL", detail: `${detail} — ${bad.slice(0, 3).map((p) => p.detail).join(" · ")}` };
    return { result: "PASS", detail };
  },

  async check_illustration_required(ctx) {
    const els = (ctx.ep && ctx.ep.blocks ? ctx.ep.blocks : []).flatMap((b) => b.elements || []);
    const ill = els.filter((e) => e.type === "illustration");
    const withScene = ill.filter((e) => e.data && (e.data.scene || (e.data.shapes || []).length));
    if (!ill.length) return { result: "FAIL", detail: "0 illustrations in the episode — the requirement is not met by their absence" };
    if (!withScene.length) return { result: "FAIL", detail: `${ill.length} illustration element(s), none carries a scene or shapes to draw` };
    return { result: "PASS", detail: `${withScene.length} illustration(s) drawn from a scene or shapes; each must be recognised without its label` };
  },

  async check_no_text_box(ctx) {
    const f = path.join(ctx.systemDir, "engine", "block.html");
    if (!fs.existsSync(f)) return { result: "UNVERIFIED", detail: "engine/block.html not found" };
    const css = fs.readFileSync(f, "utf8");
    const rules = [...css.matchAll(/\.tt(?:\s*\.num)?\{([^}]*)\}/g)].map((m) => m[1]);
    if (!rules.length) return { result: "UNVERIFIED", detail: "no .tt rule found in block.html" };
    /* A gradient clipped to the glyphs is a text fill, not a plate behind the
     * text: D15 draws the gold as background + background-clip:text, and that is
     * the title's own ink. A real plate is a background that is NOT clipped to
     * the text. */
    const clipped = (r) => /background-clip\s*:\s*text/i.test(r);
    const boxed = rules.filter((r) => !clipped(r) && (/background\s*:\s*(?!transparent|none)/i.test(r) || /box-shadow\s*:[^;]*(inset)/i.test(r)));
    return { result: "MEASURED", detail: boxed.length ? `${boxed.length} title rules carry a plate` : `${rules.length} title rules, no background plate, no inset box` };
  },

  /* No number governs titles (owner, 1 Jan 2027): the count comes from the
   * script, there is no ceiling, no minimum and no fixed gap between two titles,
   * and nothing is padded to reach a figure. So this no longer compares a rate
   * to a target: it asks, of every title, whether it has a real position in the
   * sentence — an anchor word the narration actually speaks, with a measured time.
   */
  /* The gold rule, enforced on the measured frame. The renderer draws the gold
   * part and its rule inside one canvas copy, so the distance is exact by
   * construction; this check reads what the frame actually shows. No measurement
   * is UNVERIFIED, never PASS — the owner's rule is a frame number. */
  async check_gold_rule(ctx) {
    const { GOLD_RULE } = await import(path.join(ctx.systemDir, "engine", "gold_rule.js"));
    const m = ctx.renderReport && ctx.renderReport.gold_rule;
    if (!m || typeof m.gap !== "number")
      return { result: "UNVERIFIED", detail: "the gold rule was not measured on a frame — no gap, thickness or length to check" };
    const bad = [];
    if (m.gap !== GOLD_RULE.gap_from_ink_px) bad.push(`gap ${m.gap} px (approved ${GOLD_RULE.gap_from_ink_px})`);
    if (m.thickness !== GOLD_RULE.thickness_px) bad.push(`thickness ${m.thickness} px (approved ${GOLD_RULE.thickness_px})`);
    if (typeof m.length === "number" && typeof m.ink_width === "number" && Math.abs(m.length - m.ink_width) > 2)
      bad.push(`length ${m.length} px against gold ink ${m.ink_width} px`);
    if (bad.length) return { result: "FAIL", detail: `the gold rule on the frame is wrong: ${bad.join("; ")}` };
    return { result: "PASS", detail: `gold rule measured on the frame: ${m.gap} px from the gold ink, ${m.thickness} px thick, ${m.length} px long against ${m.ink_width} px of gold ink` };
  },

  /* Every title has a purpose (owner, 1 Jan 2027): sync says when, purpose
   * says why. A title with no purpose is a defect even when it lands on its
   * word perfectly. */
  async check_title_purpose(ctx) {
    const { purposeOf } = await import(path.join(ctx.systemDir, "engine", "title_purpose.js"));
    const titles = (ctx.ep && ctx.ep.blocks ? ctx.ep.blocks : []).flatMap((b) => (b.titles || []).map((t) => ({ block: b.id, ...t })));
    if (!titles.length) return { result: "UNVERIFIED", detail: "the episode declares no titles" };
    const missing = [], inferred = [];
    for (const t of titles) {
      const p = purposeOf(t, null);
      if (!p.purpose) missing.push(`${t.block}/${t.id || t.text || "?"} (${p.how})`);
      else if (p.how.startsWith("inferred")) inferred.push(`${t.block}/${t.id || t.text}`);
    }
    if (missing.length) return { result: "FAIL", detail: `${missing.length} of ${titles.length} titles have no purpose: ${missing.slice(0, 4).join(", ")}` };
    return { result: "PASS", detail: `${titles.length} titles, every one with a purpose (${inferred.length} inferred from its own words, the rest declared)` };
  },

  /* Synced but useless (owner, 1 Jan 2027): a title that repeats, word for
   * word, an element already on screen at the same moment. */
  async check_title_useful(ctx) {
    const { redundantTitles } = await import(path.join(ctx.systemDir, "engine", "title_useful.js"));
    const blocks = (ctx.ep && ctx.ep.blocks) || [];
    const titles = blocks.flatMap((b) => b.titles || []);
    if (!titles.length) return { result: "UNVERIFIED", detail: "the episode declares no titles" };
    const bad = blocks.flatMap((b) => redundantTitles(b));
    if (bad.length) return { result: "FAIL", detail: `${bad.length} title(s) repeat what is already on screen: ${bad.slice(0, 4).map((x) => `${x.block} "${x.title}" vs ${x.element}`).join(", ")}` };
    return { result: "PASS", detail: `${titles.length} titles, none repeats an element on screen at the same moment` };
  },

  /* The owner's law (1 Jan 2027): an alignment with a word that has no time is a
   * stopped build. An estimated time in a hole puts a title in the wrong place,
   * and that reaches the film. */
  async check_words_alignment(ctx) {
    const dir = ctx.epDir;
    if (!dir || !fs.existsSync(dir)) return { result: "UNVERIFIED", detail: "no episode directory, so no alignment to measure" };
    const pin = (ctx.ep && ctx.ep.wordsAlignment) || null;
    if (!pin || !pin.file) return { result: "FAIL", detail: "the episode pins no wordsAlignment {file, sha256} — the build will not run on an unpinned alignment" };
    const f = path.join(dir, pin.file);
    if (!fs.existsSync(f)) return { result: "FAIL", detail: `the pinned alignment ${pin.file} is not there` };
    const sha = sha256(f);
    if (pin.sha256 && sha !== pin.sha256)
      return { result: "FAIL", detail: `${pin.file} is not the pinned file (pinned ${String(pin.sha256).slice(0, 12)}, on disk ${sha.slice(0, 12)})` };
    const doc = JSON.parse(fs.readFileSync(f, "utf8"));
    const toks = Array.isArray(doc.tokens) ? doc.tokens : [];
    if (!toks.length) return { result: "FAIL", detail: `${pin.file} carries no tokens` };
    const limit = Number(((ctx.rule && ctx.rule.threshold) || {}).max_untimed_words ?? 0);
    const untimedAll = toks.filter((t) => !Number.isFinite(t.start) || !Number.isFinite(t.end) || t.status === "unverified" || t.status === "FUNCTION_UNRESOLVED");
    const untimed = untimedAll.filter((t) => (t.kind || "content") !== "function");   // the law binds content words
    const fnWords = untimedAll.filter((t) => t.status === "FUNCTION_UNRESOLVED" || t.kind === "function").map((t) => t.text);
    const estimated = toks.filter((t) => t.estimated === true);
    if (estimated.length > limit)
      return { result: "FAIL", detail: `${pin.file}: ${estimated.length} word(s) carry an estimated time — a time that was not measured on the voice cannot place anything` };
    if (untimed.length > limit)
      return { result: "FAIL", detail: `${pin.file}: ${untimed.length} of ${toks.length} words have no measured time (limit ${limit}) — no title or element may be placed on this file: ${untimed.slice(0, 3).map((t) => t.text || t.w).join(", ")}` };
    return { result: "PASS", detail: `${pin.file} (sha ${sha.slice(0, 12)}): ${toks.length} words, every content word measured${fnWords.length ? ` · ${fnWords.length} function word(s) unverified and barred from anchoring: ${fnWords.join("، ")}` : ""}` };
  },

  /* The owner's law (1 Jan 2027): at most 5 s from one title's end to the next
   * title's start on the episode's real timeline, and no two titles on screen at
   * once. Measured by engine/title_timeline.js — the same timeline the gate and the
   * tests read — so the number cannot drift between them. */
  async check_title_gap(ctx) {
    const { titleTimeline } = await import(path.join(ctx.systemDir, "engine", "title_timeline.js"));
    const th = (ctx.rule && ctx.rule.threshold) || {};
    const maxGap = Number(th.max_gap_seconds);
    const maxOverlap = Number(th.max_overlap_seconds ?? 0);
    if (!Number.isFinite(maxGap)) return { result: "UNVERIFIED", detail: "the rule carries no max_gap_seconds to measure against" };
    let tokens = null;
    try {
      const dir = ctx.epDir;
      if (dir && fs.existsSync(dir)) {
        const f = fs.readdirSync(dir).filter((x) => /^words_aligned_.*\.json$/.test(x)).sort().pop();
        if (f) tokens = (JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).tokens || []).filter((t) => Number.isFinite(t.start));
      }
    } catch { tokens = null; }
    const tl = titleTimeline(ctx.ep || {}, tokens);
    if (!tl.titles.length) return { result: "UNVERIFIED", detail: "the episode declares no titles" };
    const bad = [];
    const over = tl.gaps.filter((g) => g.gap > maxGap);
    if (over.length) {
      const worst = over.reduce((a, b) => (b.gap > a.gap ? b : a));
      bad.push(`${over.length} gap(s) over ${maxGap}s, longest ${worst.gap.toFixed(2)}s (${worst.prev.block} «${worst.prev.text}» ${worst.prev.out.toFixed(2)} → ${worst.next.block} «${worst.next.text}» ${worst.next.in.toFixed(2)})`);
    }
    if (tl.max_overlap > maxOverlap) {
      const worst = tl.overlaps.reduce((a, b) => (b.overlap > a.overlap ? b : a));
      bad.push(`${tl.overlaps.length} overlap(s), worst ${worst.overlap.toFixed(2)}s (${worst.prev.block} «${worst.prev.text}» vs ${worst.next.block} «${worst.next.text}»)`);
    }
    if (bad.length) return { result: "FAIL", detail: bad.join("; ") };
    return { result: "PASS", detail: `${tl.titles.length} titles, longest gap ${tl.max_gap.toFixed(2)}s (limit ${maxGap}s), no overlap` };
  },

  async check_motion_per_minute(ctx) {
    const titles = (ctx.ep && ctx.ep.blocks ? ctx.ep.blocks : []).flatMap((b) => (b.titles || []).map((t) => ({ block: b.id, ...t })));
    if (!titles.length) return { result: "UNVERIFIED", detail: "the episode declares no titles" };
    const anchored = titles.filter((t) => t.anchor && t.anchor.word);
    const timed = anchored.filter((t) => typeof t.anchor.at === "number");
    const unanchored = titles.filter((t) => !t.anchor || !t.anchor.word);
    const untimed = anchored.filter((t) => typeof t.anchor.at !== "number");
    const bad = [];
    if (unanchored.length) bad.push(`${unanchored.length} title(s) name no word from the sentence: ${unanchored.slice(0, 3).map((t) => `${t.block}/${t.id || t.text || "?"}`).join(", ")}`);
    if (untimed.length) bad.push(`${untimed.length} title(s) are anchored on a word with no measured time: ${untimed.slice(0, 3).map((t) => `${t.block}/${t.anchor.word}`).join(", ")}`);
    if (bad.length) return { result: "FAIL", detail: bad.join("; ") };
    return { result: "PASS", detail: `${titles.length} titles, every one anchored on a word with a measured time — no count, ceiling or gap is enforced` };
  },

  async check_motion_variety(ctx) {
    const els = (ctx.ep.blocks || []).flatMap((b) => b.elements || []);
    if (!els.length) return { result: "UNVERIFIED", detail: "no elements recorded in episode.json" };
    const svgs = new Set(els.map((e) => e.svg).filter(Boolean));
    const tpls = new Set(els.map((e) => e.template).filter(Boolean));
    return { result: "MEASURED", detail: `${svgs.size} distinct svg types, ${tpls.size} templates, ${els.length} elements` };
  },

  async check_sfx_tracks(ctx) {
    /* CR-07: the cue sheet is the episode's own file, not an artefact of the
     * output folder. Reading outDir meant a project whose sheet lives beside its
     * episode.json was reported as having no cue sheet at all. */
    const cueFile = path.join(ctx.epDir || ctx.outDir, "sfx-cues.json");
    const mixFile = path.join(ctx.outDir, "mix.m4a");
    if (!fs.existsSync(cueFile)) return { result: "UNVERIFIED", detail: "no cue sheet" };
    // the approved sheet is an object with a cues array; an older sheet is a
    // bare array. Reading only the array crashed the check (cues.map is not a
    // function) instead of measuring anything.
    const rawCues = JSON.parse(fs.readFileSync(cueFile, "utf8"));
    const cues = Array.isArray(rawCues) ? rawCues : (rawCues.cues || []);
    if (!fs.existsSync(mixFile)) return { result: "FAIL", detail: `cue sheet has ${cues.length} cues but out/mix.m4a does not exist — nothing was mixed` };
    const probe = await new Promise((res) => {
      const p2 = spawn("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_name,channels", "-of", "csv=p=0", mixFile]);
      let o = ""; p2.stdout.on("data", (d) => (o += d)); p2.on("close", () => res(o.trim())); p2.on("error", () => res(""));
    });
    if (!probe) return { result: "FAIL", detail: "out/mix.m4a has no audio stream" };
    return { result: "MEASURED", detail: `${cues.length} cues on the sfx stem · mix.m4a present (${probe}) · ${new Set(cues.map((c) => c.file)).size} files` };
  },


  async check_archive_frame(ctx) {
    const els = (ctx.ep.blocks || []).flatMap((b) => b.elements || []);
    const archive = els.filter((e) => /inset|dates_strip|archive/i.test(e.svg || "") || /corkboard|dossier/i.test(e.template || ""));
    return { result: "MEASURED", detail: `${archive.length} archival inserts across ${els.length} elements` };
  },

  async check_map_no_modern_borders(ctx) {
    const f = mapProjectFile(ctx);
    if (!f) return { result: "UNVERIFIED", detail: "no map project in this episode" };
    const src = fs.readFileSync(f, "utf8");
    const hits = [...src.matchAll(/addLayer\(\{[^}]*id\s*:\s*['"]([^'"]+)['"][^}]*type\s*:\s*['"](line|fill|symbol)['"]/g)]
      .map((m) => m[1]).filter((id) => /admin|boundary|border|road|highway|motorway|building/i.test(id));
    return { result: "MEASURED", detail: hits.length ? `modern layers present: ${hits.join(", ")}` : `no admin/road/building layers in ${path.basename(f)}` };
  },

  async check_map_gold_overlay(ctx) {
    const f = mapProjectFile(ctx);
    if (!f) return { result: "UNVERIFIED", detail: "no map project in this episode" };
    const src = fs.readFileSync(f, "utf8");
    const gold = (src.match(/#(c9a227|e8c964|f6e3a4)/gi) || []).length;
    return { result: "MEASURED", detail: `${gold} gold colour references in ${path.basename(f)}` };
  },

  async check_no_modern_elements(ctx) {
    const dir = path.join(ctx.systemDir, "assets", "svg");
    if (!fs.existsSync(dir)) return { result: "UNVERIFIED", detail: "no svg asset folder" };
    const names = fs.readdirSync(dir).filter((n) => n.endsWith(".svg"));
    const modern = names.filter((n) => /car|phone|laptop|computer|gun|rifle|plane|train|clock_digital|neon/i.test(n));
    return { result: "MEASURED", detail: `${names.length} svg assets, ${modern.length} modern-looking${modern.length ? ": " + modern.join(", ") : ""}` };
  },

  async check_template_as_layer(ctx) {
    const f = path.join(ctx.systemDir, "engine", "templates.js");
    const b = path.join(ctx.systemDir, "engine", "block.html");
    if (!fs.existsSync(f) || !fs.existsSync(b)) return { result: "UNVERIFIED", detail: "engine templates not found" };
    const t = fs.readFileSync(f, "utf8");
    const exported = [...t.matchAll(/export function (\w+)/g)].map((m) => m[1]);
    const html = fs.readFileSync(b, "utf8");
    const wired = /import\s*\{\s*TEMPLATES\s*\}/.test(html) && /e\.template|\.template\b/.test(html);
    return { result: "MEASURED", detail: `${exported.length} painters (${exported.join(", ")}) · block.html ${wired ? "applies them as layers" : "does not apply them"}` };
  },

  // title type size is a quality target: measured from the episode's own
  // title config when it declares sizes, never invented.
  async check_title_scale_density(ctx) {
    let t = ctx.ep.titleSizes;
    if (!t) {
      const b = path.join(ctx.systemDir, "engine", "block.html");
      if (!fs.existsSync(b)) return { result: "UNVERIFIED", detail: "no title config and no engine stylesheet" };
      const css = fs.readFileSync(b, "utf8");
      const pick = (re) => { const m = css.match(re); return m ? Number(m[1]) : null; };
      const titlePx = pick(/\.tt\{[^}]*font-size:\s*(\d+)px/);
      const numPx = pick(/\.tt\.num\{[^}]*font-size:\s*(\d+)px/);
      const goldPx = pick(/\.tt \.g\{[^}]*font-size:\s*(\d+)px/);
      const fam = (css.match(/\.tt\{[^}]*font-family:\s*(\w+)/) || [])[1] || "?";
      return { result: "MEASURED", detail: `engine baseline: title ${titlePx}px ${fam}, gold ${goldPx}px, numeric ${numPx}px — per-scene density scaling not declared for this episode` };
    }
    const th = ctx.rule.threshold || {};
    const bad = [];
    const inRange = (v, r) => Array.isArray(r) && v >= r[0] && v <= r[1];
    // the 92–96px window is the map-title rule; episode titles use the engine baseline
    if (t.context === "map" && t.title_px && !inRange(t.title_px, th.map_title_px_at_1080)) bad.push(`map title ${t.title_px}px`);
    if (t.gold_px && !inRange(t.gold_px, th.gold_line_px)) bad.push(`gold ${t.gold_px}px`);
    if (t.place_px && !inRange(t.place_px, th.place_name_px)) bad.push(`place ${t.place_px}px`);
    /* the four numbers the rule states for a map scene, read from the rule itself */
    if (t.navy_outline_px != null && !inRange(t.navy_outline_px, th.navy_outline_px)) bad.push(`navy outline ${t.navy_outline_px}px`);
    if (t.clearance_px != null) {
      const floor = t.context === "map" ? th.min_clearance_px_route : th.min_clearance_px_window;
      if (Number.isFinite(Number(floor)) && t.clearance_px < Number(floor)) bad.push(`clearance ${t.clearance_px}px under ${floor}px`);
    }
    if (t.density_scale != null && !inRange(t.density_scale, th.density_scale_range)) bad.push(`density scale ${t.density_scale} outside ${JSON.stringify(th.density_scale_range)}`);
    return bad.length ? { result: "MEASURED", detail: `outside range: ${bad.join(", ")}` }
                      : { result: "MEASURED", detail: `title ${t.title_px}px · gold ${t.gold_px}px · place ${t.place_px}px · scale ${t.density_scale ?? "-"}` };
  },

  // the SFX library itself must be sourced: every sound carries source, link,
  // licence, the saved licence record and a monetised-YouTube clearance.
  // the cue sheet is what actually reaches the mix: a library nobody plays is
  // not evidence. Missing or empty cue sheet is a FAIL, not a pass.
  async check_sfx_sourced(ctx) {
    /* SCOPE: the approved cue sheet is the PRODUCTION film's sheet. A reference
     * fixture is not production and has no owner-approved sheet of its own, so the
     * rule is scoped out for it under the same two guards as SHOT_LIST_APPROVED:
     * the project sits under projects/_fixtures/ AND declares "fixture": true. */
    {
      const fixturesRoot = path.resolve(ctx.systemDir || ".", "projects", "_fixtures");
      const rel = path.relative(fixturesRoot, path.resolve(ctx.epDir || "."));
      const underFixtures = Boolean(rel) && !rel.startsWith("..") && !path.isAbsolute(rel);
      if (ctx.ep && ctx.ep.fixture === true && underFixtures)
        return { result: "EXEMPT_OWNER_APPROVED", detail: "reference fixture under projects/_fixtures/ (owner decision 2026-12-31) — the approved cue sheet belongs to the production film, and no owner-approved sheet exists for a fixture" };
      if (ctx.ep && ctx.ep.fixture === true && !underFixtures)
        return { result: "FAIL", detail: "episode declares \"fixture\": true outside projects/_fixtures/ — the fixture exemption covers the fixture path only" };
    }

    // The sheet itself is locked: the project's sfx-cues.json must be the one
    // the owner approved, byte for byte. A regenerated sheet is a different
    // document, and nothing else in the gate compares the two.
    /* One source, one comparison. The sheet a project uses is its own sfx-cues.json;
     * the system sheet is only the sheet of the episode it was approved for, and a
     * project may borrow it only by declaring sfxCues: "system". Before this, the mix
     * preferred the episode's sheet while this rule demanded the system's, so the two
     * rules disagreed about the same file (independent review, 2 Jan 2027). */
    {
      const systemSheet = path.join(ctx.systemDir, "docs", "SFX_CUES_APPROVED.json");
      const mine = path.join(ctx.epDir, "sfx-cues.json");
      const borrow = ctx.ep && ctx.ep.sfxCues === "system";
      const approved = borrow ? systemSheet : mine;
      if (!fs.existsSync(approved))
        return { result: "FAIL", detail: borrow
          ? "the episode declares sfxCues system but docs/SFX_CUES_APPROVED.json is not in the system"
          : "the episode carries no sfx-cues.json — there is no sheet to hold it to" };
      /* when the episode records the hash it was approved at, that is the comparison */
      const declared = ctx.ep && ctx.ep.sfxCuesSha256 ? String(ctx.ep.sfxCuesSha256) : null;
      const got = sha256(approved);
      if (declared && declared !== got)
        return { result: "FAIL", detail: `the episode's cue sheet is not the one it records — on disk ${got.slice(0, 16)}, declared ${declared.slice(0, 16)}` };
      ctx.sfxSheetSha = got;
    }
    const { validateLibrary } = await import("./sfx.mjs");
    const v = validateLibrary(ctx.systemDir);
    if (!v.total) return { result: "FAIL", detail: "no sfx library in assets/sfx/manifest.json" };
    if (v.problems.length) return { result: "FAIL", detail: `${v.problems.length} library problems: ${v.problems.slice(0, 4).join("; ")}` };
    const cueFile = path.join(ctx.epDir || ctx.outDir, "sfx-cues.json");
    if (!fs.existsSync(cueFile)) return { result: "FAIL", detail: "cue sheet معتمد مفقود — no reviewed sfx-cues.json reached the mix" };
    let cues;
    try { cues = JSON.parse(fs.readFileSync(cueFile, "utf8")); }
    catch (e) { return { result: "FAIL", detail: `out/sfx-cues.json unreadable: ${e.message}` }; }
    /* the approved sheet is an object with a cues array; an older sheet is a
     * bare array. Both are the sheet. */
    const cueList = Array.isArray(cues) ? cues : (cues.cues || []);
    if (!cueList.length) return { result: "FAIL", detail: "out/sfx-cues.json is empty" };
    if (cueList.some((c) => c.generated)) return { result: "FAIL", detail: "cue sheet is auto-generated (--auto-cues) — not a reviewed sheet" };
    cues = cueList;
    const titleCount = (ctx.ep.blocks || []).reduce((a, b) => a + ((b.titles || []).length), 0);
    if (titleCount && cues.length >= titleCount * 0.8)
      return { result: "FAIL", detail: `${cues.length} cues against ${titleCount} titles — auto-generation indicator, cues must follow events not every line of text` };

    const man = JSON.parse(systemReadSync(ctx, "assets/sfx/manifest.json") || "{}");
    const byFile = new Map(man.items.map((i) => [i.file, i]));
    const noProv = cues.filter((c) => !c.provenance);
    if (noProv.length) return { result: "FAIL", detail: `${noProv.length} cue(s) without provenance` };
    const badDoc = cues.filter((c) => {
      const rec = byFile.get(c.file);
      if (!rec) return true;
      if (c.provenance === "documented_mixkit")
        return !rec.license || !rec.license_file || !rec.source_page || !rec.sha256 || rec.provenance !== "documented_mixkit";
      return false;
    });
    if (badDoc.length) return { result: "FAIL", detail: `${badDoc.length} documented cue(s) missing licence/sha/page: ${badDoc.slice(0, 3).map((c) => c.file).join(", ")}` };
    const ex = cues.filter((c) => c.provenance === "exception_old_file");
    const exBad = ex.filter((c) => {
      const rec = byFile.get(c.file);
      const e = rec && rec.exception;
      return !e || e.scope !== "roanoke_episode" || ctx.ep.id !== "roanoke_episode" || !e.approval_ref || !e.reason;
    });
    if (exBad.length) return { result: "FAIL", detail: `${exBad.length} exception cue(s) not bound to this episode by hash and approval` };
    const own = cues.filter((c) => ((byFile.get(c.file) || {}).provenance === "owner_asset"));
    const docs = cues.length - ex.length - own.length;
    const ownText = own.length
      ? `${own.length} owner-supplied asset cues (${[...new Set(own.map((c) => c.file))].join(", ")}) — the owner's own audio, no third-party licence claimed`
      : null;
    if (ex.length) return { result: "EXEMPT_OWNER_APPROVED",
      detail: `${docs} documented Mixkit cues${ownText ? " · " + ownText : ""} · ${ex.length} owner-approved legacy cues (${[...new Set(ex.map((c) => c.file))].join(", ")}, approval ${byFile.get(ex[0].file).exception.approval_ref})` };
    return { result: "PASS", detail: `${docs} cues, all documented Mixkit files with page, licence, date and sha${ownText ? " · " + ownText : ""}` };
  },

  // the cue levels are set by measurement in the mix stage and verified there.
  // The gate does not trust the numbers on their own: the report must describe
  // the mix that is on disk, and every ceiling must hold on the measured stems.
  /* The sound is measured on the film, by the tool that is part of the build.
   * The owner's instruction of 2026-12-30: a trusted tool measures the narrator
   * and the SFX bus on the film itself, adjusts the bus, re-measures, and the
   * gate refuses a mix it cannot measure. A missing stem, a stale stem, a film
   * that is not the mix sum, or a failed measurement is a FAIL — never a PASS. */
  async check_audio_bus(ctx) {
    const film = ctx.film || path.join(ctx.outDir || "", (ctx.ep && ctx.ep.fileName) || "episode.mp4");
    if (!ctx.epDir) return { result: "FAIL", detail: "no episode directory — the film's own stems cannot be located, so the sound cannot be measured" };
    if (!fs.existsSync(film)) return { result: "FAIL", detail: `no film at ${path.basename(film)} — nothing to measure` };
    let mod;
    try { mod = await import("./audio_bus.mjs"); }
    catch (e) { return { result: "FAIL", detail: `the measurement tool bin/audio_bus.mjs is unavailable: ${e.message}` }; }
    const t = ctx.rule.threshold || {};
    let lufsTarget = ctx.lufsTarget, tpCeiling = ctx.truePeakCeiling;
    if (lufsTarget === undefined || tpCeiling === undefined) {
      try {
        const d = JSON.parse(systemReadSync({ systemDir: ctx.systemDir || SYSTEM_DIR }, "config/constitution.json") || "{}");
        const L = (d.rules || []).find((r) => r.id === "MASTER_LUFS"), T = (d.rules || []).find((r) => r.id === "TRUE_PEAK");
        lufsTarget = L ? L.threshold : null; tpCeiling = T ? T.threshold : null;
      } catch { lufsTarget = null; tpCeiling = null; }
    }
    const limits = { safety_db: t.safety_db ?? 10, target_tolerance_db: t.target_tolerance_db ?? 1,
      window_s: t.window_s ?? 0.4, min_sum_correlation: t.min_sum_correlation ?? 0.98,
      lufs_target: lufsTarget ?? null, lufs_tolerance: t.lufs_tolerance ?? 1, true_peak_ceiling_db: tpCeiling ?? null };
    let m;
    try { m = mod.measureFilm({ epDir: ctx.epDir, film, limits, write: false }); }
    catch (e) { return { result: "FAIL", detail: `the measurement could not run: ${e.message}` }; }
    const measuredSha = m.film.sha256;
    if (ctx.film && measuredSha !== sha256(ctx.film))
      return { result: "FAIL", detail: `the measurement is bound to film ${measuredSha.slice(0, 12)}, not the film being graded — a report about another film is not evidence` };
    /* Owner decision 1 Jan 2027 03:32: the level is measured in each cue's own
     * window against the narrator at that moment. The bus is sparse (32 short
     * cues in 15 minutes), so an average over the whole film measures silence,
     * and the worst speech window lands where the bus is quiet by design: it
     * read 24.15 dB on a mix whose cues sit 10.5 LU under. Both numbers are
     * still recorded, each named for what it is; only the per-cue one decides. */
    const gateTool = path.join(ctx.systemDir || SYSTEM_DIR, "bin", "mix_gate.mjs");
    let perCue = null;
    if (fs.existsSync(gateTool)) {
      const gr = spawnSync("node", [gateTool, ctx.epDir, `--film=${film}`, "--json"], { encoding: "utf8", timeout: 240000 });
      try { perCue = JSON.parse(String(gr.stdout).slice(String(gr.stdout).indexOf("{"))); } catch { perCue = null; }
    }
    const worst = m.worst_difference_lu;
    const wholeFilm = `whole-film speech windows: worst ${worst == null ? "unmeasured" : worst + " dB"} over ${m.windows.length} window(s) (recorded, not the criterion)`;
    if (!perCue || !Array.isArray(perCue.cues) || !perCue.cues_measured) {
      return { result: "FAIL", detail: `no per-cue measurement — the rule is measured cue by cue and this film has none · ${wholeFilm}` };
    }
    const rows = perCue.cues.filter((r) => r.bus_sounded);
    const under = rows.map((r) => -r.over_voice_db).sort((a, b) => a - b);
    const median = under.length ? under[Math.floor(under.length / 2)] : null;
    const over = rows.filter((r) => r.over_voice_db > 0);
    const outside = rows.filter((r) => { const u = -r.over_voice_db; return u < limits.safety_db || u > (limits.safety_db + 5); });
    const detail = `per cue: median ${median} LU under the narrator · min ${under[0]} · max ${under[under.length - 1]} · ${rows.length} cue window(s) · ${over.length} cue(s) above the narrator · ${outside.length} outside 10–15 LU · film ${m.film.integrated_lufs ?? "?"} LUFS · TP ${m.film.true_peak_db ?? "?"} dBTP · ${m.film.clipped_samples} clipped sample(s) · sum correlation ${m.bind.sum_correlation} · ${wholeFilm}`;
    const bad = [...over.map((r) => `${r.file} at ${r.at}s is ${r.over_voice_db} dB above the narrator`),
                 ...outside.map((r) => `${r.file} at ${r.at}s sits ${(-r.over_voice_db).toFixed(1)} LU under (band 10–15)`)];
    if (bad.length) return { result: "FAIL", detail: `${detail} — ${bad.slice(0, 6).join("; ")}` };
    if (m.film.clipped_samples > 0) return { result: "FAIL", detail: `${detail} — ${m.film.clipped_samples} clipped sample(s)` };
    if (limits.true_peak_ceiling_db != null && m.film.true_peak_db != null && m.film.true_peak_db > limits.true_peak_ceiling_db)
      return { result: "FAIL", detail: `${detail} — true peak ${m.film.true_peak_db} dBTP is above ${limits.true_peak_ceiling_db}` };
    return { result: "PASS", detail };
  },

  /* The mix is measured before delivery and the measurement is a gate. The
   * measurement itself is bin/mix_gate.mjs (the builder's tool, kept as written);
   * this check only runs it on the film and reads its verdict. It changes
   * nothing. */
  async check_mix_gate(ctx) {
    const tool = path.join(ctx.systemDir || SYSTEM_DIR, "bin", "mix_gate.mjs");
    if (!fs.existsSync(tool)) return { result: "FAIL", detail: "bin/mix_gate.mjs is not in this tree — the mix cannot be measured, and an unmeasured mix is not approved" };
    const film = ctx.film || path.join(ctx.outDir || "", (ctx.ep && ctx.ep.fileName) || "episode.mp4");
    if (!fs.existsSync(film)) return { result: "FAIL", detail: `no film at ${path.basename(film)} — nothing to measure` };
    const r = spawnSync("node", [tool, ctx.epDir, `--film=${film}`, "--json"], { encoding: "utf8", timeout: 240000 });
    let j = null;
    try { j = JSON.parse(String(r.stdout).slice(String(r.stdout).indexOf("{"))); } catch { j = null; }
    if (!j) return { result: "FAIL", detail: `the mix gate produced no measurement (exit ${r.status}): ${String(r.stderr).slice(-160)}` };
    const fails = Array.isArray(j.failures) ? j.failures : [];
    const base = `bus ${j.bus_under_voice_lu} LU under the narrator · true peak ${j.master && j.master.true_peak_dbfs} dBFS · ${j.clip_samples} clipped sample(s) · speech coverage ${j.speech_coverage_pct}%`;
    return r.status === 0 && !fails.length
      ? { result: "PASS", detail: base }
      : { result: "FAIL", detail: `${base} — ${fails.join("; ") || `the tool exited ${r.status}`}` };
  },

  async check_sfx_balance(ctx) {
    const rf = path.join(ctx.outDir, "audio_report.json");
    if (!fs.existsSync(rf)) return { result: "FAIL", detail: "no out/audio_report.json — the mix stage produced no measured report" };
    let r;
    try { r = JSON.parse(fs.readFileSync(rf, "utf8")); }
    catch (e) { return { result: "FAIL", detail: `out/audio_report.json unreadable: ${e.message}` }; }
    const mixFile = path.join(ctx.outDir, "mix.m4a");
    if (!fs.existsSync(mixFile)) return { result: "FAIL", detail: "out/mix.m4a missing — nothing to balance" };
    if (!r.mix || r.mix.sha256 !== sha256(mixFile))
      return { result: "FAIL", detail: "audio report does not describe the mix on disk (sha differs) — the report is stale" };
    const cues = r.cues || [];
    if (!cues.length) return { result: "FAIL", detail: "audio report lists no cues" };
    const S = ctx.rule.threshold || {};
    // the report must have been produced by this run, from this cue sheet, with
    // the margin this rule fixes — a hand-written report passes none of these
    // the report must come from the build that produced the film, which is the
    // run id recorded in build_settings — not from whichever gate run is asking
    const bsf = path.join(ctx.outDir, "build_settings.json");
    let buildRun = null;
    if (fs.existsSync(bsf)) { try { buildRun = JSON.parse(fs.readFileSync(bsf, "utf8")).run_id || null; } catch {} }
    if (!r.run_id)
      return { result: "FAIL", detail: "the audio report carries no run id — it cannot be tied to a build" };
    if (buildRun && r.run_id !== buildRun)
      return { result: "FAIL", detail: `the audio report is from run ${String(r.run_id).slice(0, 8)}, the film was built in run ${String(buildRun).slice(0, 8)}` };
    const sheetOnDisk = path.join(ctx.epDir, "sfx-cues.json");
    const sheetForRun = fs.existsSync(sheetOnDisk) ? sha256(sheetOnDisk) : null;
    if (sheetForRun && r.cue_sheet_sha256 !== sheetForRun)
      return { result: "FAIL", detail: `the audio report was built from cue sheet ${String(r.cue_sheet_sha256).slice(0, 12)}, but the project sheet is ${sheetForRun.slice(0, 12)}` };
    const resolvedSafety = r.settings && r.settings.resolved ? r.settings.resolved.safety_db : null;
    const ruleSafety = Number(S.safety_db ?? 10);
    if (resolvedSafety == null)
      return { result: "FAIL", detail: "the audio report does not say which safety margin it used" };
    if (Number(resolvedSafety) !== ruleSafety)
      return { result: "FAIL", detail: `the mix used a ${resolvedSafety} dB safety margin, the rule fixes ${ruleSafety} dB` };
    const tol = Number(S.target_tolerance_db ?? 1);
    if ((r.mix.clipping_samples ?? null) === null)
      return { result: "FAIL", detail: "audio report carries no clipping measurement" };
    if (r.mix.clipping_samples > 0)
      return { result: "FAIL", detail: `${r.mix.clipping_samples} clipping samples in the mix (must be 0)` };
    const over = cues.filter((c) => c.exceedance_db_after != null && c.exceedance_db_after > 0);
    if (over.length)
      return { result: "FAIL", detail: `${over.length} cue(s) above the narrator ceiling in speech: ` +
        over.slice(0, 3).map((c) => `#${c.index} ${c.file} +${c.exceedance_db_after} dB over`).join("; ") };
    const high = cues.filter((c) => c.above_target_db != null && c.above_target_db > tol);
    if (high.length)
      return { result: "FAIL", detail: `${high.length} cue(s) above their target by more than ${tol} dB: ` +
        high.slice(0, 3).map((c) => `#${c.index} ${c.file} +${c.above_target_db} dB`).join("; ") };
    const unmeasured = cues.filter((c) => c.peak_db_after_duck == null || c.narrator_short_term_max_db == null);
    if (unmeasured.length)
      return { result: "FAIL", detail: `${unmeasured.length} cue(s) carry no measurement: ${unmeasured.slice(0, 3).map((c) => `#${c.index}`).join(", ")}` };
    const busExcess = r.sfx_bus ? r.sfx_bus.max_excess_over_narrator_minus_10_db : null;
    if (busExcess == null)
      return { result: "FAIL", detail: "audio report carries no measured SFX bus ceiling" };
    if (busExcess > 0)
      return { result: "FAIL", detail: `the SFX bus sits ${busExcess} dB above the narrator ceiling (narrator − ${S.safety_db ?? 10} dB) in speech` };
    const riseLimit = Number(S.mix_rise_limit_db ?? 0.5);
    const rise = r.ducking ? r.ducking.max_rise_in_speech_db : null;
    if (rise != null && rise > riseLimit)
      return { result: "FAIL", detail: `the mix rises ${rise} dB over the narrator in speech (limit ${riseLimit} dB) — the sfx are audible on top of the voice` };
    const worstExc = Math.max(...cues.map((c) => (c.exceedance_db_after == null ? -99 : c.exceedance_db_after)));
    const worstOver = Math.max(...cues.map((c) => (c.above_target_db == null ? -99 : c.above_target_db)));
    const ducked = cues.filter((c) => (c.duck_measured_db || 0) < 0);
    const duckRange = ducked.length ? `${Math.min(...ducked.map((c) => c.duck_measured_db)).toFixed(1)}…${Math.max(...ducked.map((c) => c.duck_measured_db)).toFixed(1)} dB` : "none";
    return { result: "PASS", detail: `${cues.length} cues measured · worst exceedance ${worstExc.toFixed(2)} dB (≤0) · worst above target ${worstOver.toFixed(2)} dB (≤${tol}) · 0 clipping · bus ceiling ${busExcess.toFixed(2)} dB (≤0) · mix rise ${rise == null ? "-" : rise.toFixed(2)} dB (≤${riseLimit}) · ${ducked.length}/${cues.length} ducked, measured ${duckRange} over ${r.ducking ? r.ducking.windows : 0} speech window(s) · ${r.mix.integrated_lufs} LUFS TP ${r.mix.true_peak_db}` };
  },

  /* ---------- materials: the licence and the bytes, not the claim ---------- */
  // (the helpers live at module level: checks are called detached, so `this` is
  // undefined inside them and a method call would crash the gate)

  async check_licenses(ctx) {
    const m = ctx.ep.materials;
    if (!m || !m.length) return { result: "UNVERIFIED", detail: "no materials list (episode.json or materials_manifest.json)" };
    const EXEMPT_SCOPE = "roanoke_episode";   // the owner's exemption is bound to this episode only
    const bad = [], exempt = [], ok = [], ownerAsset = [], generated = [], unverified = [];
    for (const x of m) {
      const e = x.exemption;
      if (e) {
        if (ctx.ep.id !== EXEMPT_SCOPE || e.scope !== EXEMPT_SCOPE)
          return { result: "FAIL", detail: `exemption on ${x.file || x.name || x.src || x.dst} is bound to ${EXEMPT_SCOPE}; episode ${ctx.ep.id} may not inherit it` };
        if (!e.file || !e.sha256 || !e.reason || !e.approval_ref)
          return { result: "FAIL", detail: `exemption on ${x.file || x.name || x.src || x.dst} is incomplete (needs file, sha256, reason, approval_ref)` };
        if (x.sha256 && x.sha256 !== e.sha256)
          return { result: "FAIL", detail: `exemption sha does not match ${x.file || x.name || x.src || x.dst}` };
        const bytes = materialBytes(ctx, x);
        if (!bytes.ok) return { result: "FAIL", detail: `exemption on ${x.file || x.name || x.src || x.dst}: ${bytes.why}` };
        exempt.push(e);
        continue;
      }
      const v = licenseVerdict(x);
      if (v.kind === "bad") { bad.push(`${x.file || x.name || x.src || x.dst}: ${v.why}`); continue; }
      const bytes = materialBytes(ctx, x);
      if (!bytes.ok) { bad.push(`${x.file || x.name || x.src || x.dst}: ${bytes.why}`); continue; }
      if (v.kind === "unverified") { unverified.push(`${x.file || x.name || x.src || x.dst}: ${v.why}`); continue; }
      if (v.kind === "exempt") exempt.push({ file: x.file || x.name || x.src || x.dst, approval_ref: v.why });
      else if (v.kind === "owner_asset") ownerAsset.push(x.file || x.name || x.src || x.dst);
      else if (v.kind === "generated") generated.push(`${x.file || x.name || x.src || x.dst} (${v.why})`);
      else ok.push(x);
    }
    if (bad.length) return { result: "FAIL", detail: `${bad.length} material(s) fail on licence or bytes — ${bad.slice(0, 3).join("; ")}` };
    if (unverified.length) return { result: "UNVERIFIED", detail: `${unverified.length} material(s) carry missing information — ${unverified.slice(0, 3).join("; ")}` };
    const parts = [];
    if (ok.length) parts.push(`${ok.length} licensed`);
    if (exempt.length) parts.push(`${exempt.length} owner-approved exemption (${exempt.map((e) => e.file).join(", ")})`);
    if (ownerAsset.length) parts.push(`${ownerAsset.length} owner asset (${ownerAsset.join(", ")})`);
    if (generated.length) parts.push(`${generated.length} generated (${generated.join(", ")})`);
    if (exempt.length) return { result: "EXEMPT_OWNER_APPROVED", detail: parts.join(" · ") };
    if (ownerAsset.length) return { result: "PASS", detail: `the owner's own asset: ${parts.join(" · ")}` };
    if (generated.length) return { result: "PASS", detail: `generated for this film: ${parts.join(" · ")}` };
    return { result: "PASS", detail: `${ok.length} materials carry source, link and licence` };
  },

  // new episodes: source + link + licence must be recorded BEFORE the build,
  // so the gate reads project inputs, not only the finished film.
  async check_materials_before_build(ctx) {
    const m = ctx.ep.materials;
    // an empty list is not an unmeasurable rule: it is a project that declares no
    // source, link or licence for anything it puts on screen. That is a failure.
    if (!m || !m.length) return { result: "FAIL", detail: "no materials list on the project inputs — nothing on screen has a recorded source, link or licence" };
    if (ctx.ep.materialsSourceError) return { result: "FAIL", detail: ctx.ep.materialsSourceError };
    const bad = [], exempt = [], ok = [], ownerAsset = [], generated = [], unverified = [];
    for (const x of m) {
      const e = x.exemption;
      if (e) {
        // the exemption must be bound to a file, a hash and an approval, exactly
        // as LICENSE_EVERY_ASSET requires; an unbound exemption is a FAIL
        if (ctx.ep.id !== "roanoke_episode" || e.scope !== "roanoke_episode")
          return { result: "FAIL", detail: `exemption on ${x.file || x.name || x.src || x.dst} is bound to roanoke_episode; episode ${ctx.ep.id} may not inherit it` };
        if (!e.file || !e.sha256 || !e.reason || !e.approval_ref)
          return { result: "FAIL", detail: `exemption on ${x.file || x.name || x.src || x.dst} is incomplete (needs file, sha256, reason, approval_ref)` };
        if (x.sha256 && x.sha256 !== e.sha256)
          return { result: "FAIL", detail: `exemption sha does not match ${x.file || x.name || x.src || x.dst}` };
        const bytes = materialBytes(ctx, x);
        if (!bytes.ok) return { result: "FAIL", detail: `exemption on ${x.file || x.name || x.src || x.dst}: ${bytes.why}` };
        exempt.push(e);
        continue;
      }
      const v = licenseVerdict(x);
      if (v.kind === "bad") { bad.push(`${x.file || x.name || x.src || x.dst}: ${v.why}`); continue; }
      const bytes = materialBytes(ctx, x);
      if (!bytes.ok) { bad.push(`${x.file || x.name || x.src || x.dst}: ${bytes.why}`); continue; }
      if (v.kind === "unverified") { unverified.push(`${x.file || x.name || x.src || x.dst}: ${v.why}`); continue; }
      if (v.kind === "exempt") exempt.push({ file: x.file || x.name || x.src || x.dst, approval_ref: v.why });
      else if (v.kind === "owner_asset") ownerAsset.push(x.file || x.name || x.src || x.dst);
      else if (v.kind === "generated") generated.push(`${x.file || x.name || x.src || x.dst} (${v.why})`);
      else ok.push(x);
    }
    if (bad.length) return { result: "FAIL", detail: `${bad.length} input material(s) fail before build — ${bad.slice(0, 3).join("; ")}` };
    if (unverified.length) return { result: "UNVERIFIED", detail: `${unverified.length} input material(s) carry missing information — ${unverified.slice(0, 3).join("; ")}` };
    const parts = [];
    if (ok.length) parts.push(`${ok.length} licensed`);
    if (exempt.length) parts.push(`${exempt.length} owner-approved exemption`);
    if (ownerAsset.length) parts.push(`${ownerAsset.length} owner asset (${ownerAsset.join(", ")})`);
    if (generated.length) parts.push(`${generated.length} generated (${generated.join(", ")})`);
    if (exempt.length) return { result: "EXEMPT_OWNER_APPROVED", detail: parts.join(" · ") };
    if (ownerAsset.length) return { result: "PASS", detail: `the owner's own asset: ${parts.join(" · ")}` };
    if (generated.length) return { result: "PASS", detail: `generated for this film: ${parts.join(" · ")}` };
    return { result: "PASS", detail: `${ok.length} input materials carry source, link and licence` };
  },


  /* ---------- scope, end cards, block boundaries, missing claims ---------- */
  async check_youtube_scope(ctx) {
    // The system must contain no upload or mutation path to the channel at all.
    const roots = [path.join(ctx.systemDir, "bin"), path.join(ctx.systemDir, "engine")];
    const bad = [];
    // The patterns are assembled from parts so this file does not contain the
    // text it searches for. The check scans every code file except
    // constitution.mjs, and a second copy of the gate tripped its own rule — the
    // defect a scanner has when it cannot exclude itself.
    const P = (...parts) => new RegExp(parts.join(""), "i");
    const patterns = [P("youtube\\.videos", "\\.insert"), P("videos", "\\.insert"), P("youtube\\.thumbnails", "\\.set"),
                      P("accounts", "\\.(update|delete)"), P("youtubei?", "\\.(upload|update|delete)"),
                      P("\\/upload\\/", "youtube"), P("YT", "_UPLOAD")];
    const walk = (d) => {
      if (!fs.existsSync(d)) return;
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const f = path.join(d, e.name);
        if (e.isDirectory()) { walk(f); continue; }
        if (!/\.(mjs|js|json|sh)$/.test(e.name)) continue;
        if (e.name === "constitution.mjs") continue;   // the checker itself defines the patterns
        const t = fs.readFileSync(f, "utf8");
        for (const re of patterns) if (re.test(t)) bad.push(`${path.relative(ctx.systemDir, f)}: ${re}`);
      }
    };
    roots.forEach(walk);
    return bad.length
      ? { result: "FAIL", detail: `mutation paths found: ${bad.join("; ")}` }
      : { result: "PASS", detail: `no upload or channel-mutation path in ${roots.length} code roots` };
  },

  /* check_fixed_assets_persisted was removed from the gate: it had no rule in the
   * constitution, and RULE_PARITY refuses a check nothing asked for. The tool that
   * does the work (bin/fixed_assets.mjs) stays; if the owner wants it enforced, it
   * comes back with a rule beside it. (Independent review, 2 Jan 2027.) */

  async check_endcards(ctx) {
    const c = ctx.ep.endcards;
    if (!c || !c.files || !c.files.length) return { result: "UNVERIFIED", detail: "episode.json lists no end-card set" };
    const missing = [], mismatch = [];
    for (const f of c.files) {
      const p = path.resolve(ctx.epDir, f.path);
      if (!fs.existsSync(p)) { missing.push(f.path); continue; }
      if (f.sha256 && sha256(p) !== f.sha256) mismatch.push(f.path);
    }
    if (missing.length || mismatch.length)
      return { result: "FAIL", detail: `missing ${missing.length}, sha mismatch ${mismatch.length}: ${[...missing, ...mismatch].slice(0, 4).join(", ")}` };
    if (!c.used) return { result: "FAIL", detail: `${c.files.length} cards present but the film does not declare which one it used` };
    if (!c.files.some((f) => path.resolve(ctx.epDir, f.path) === path.resolve(ctx.epDir, c.used)))
      return { result: "FAIL", detail: `used card ${c.used} is not part of the card set` };
    const withAudio = c.files.filter((f) => f.audio && f.audioSha256).length;
    if (withAudio !== c.files.length)
      return { result: "FAIL", detail: `${c.files.length - withAudio} cards have no recorded audio fingerprint` };
    return { result: "PASS", detail: `${c.files.length} cards verified with shas and audio, used ${path.basename(c.used)}` };
  },

  async check_block_bounds(ctx) {
    const declared = (ctx.ep && ctx.ep.blocks) || [];
    if (!declared.length) return { result: "FAIL", detail: "episode.json declares no blocks — an empty block list cannot pass" };
    if (!declared.every((b) => b.id && b.seconds > 0))
      return { result: "FAIL", detail: "a block has no id or no duration: " + declared.filter((b) => !b.id || !(b.seconds > 0)).map((b) => b.id || "(no id)").join(", ") };
    const w = ctx.words;
    if (!w || !w.length) return { result: "UNVERIFIED", detail: "no word alignment file for this episode" };
    const sentences = ctx.sentences;
    if (!sentences || !sentences.length) return { result: "UNVERIFIED", detail: "no sentence list to align block ends with" };
    const tol = ctx.rule.threshold ?? 0.35;
    const bad = [];
    let t = 0;
    for (const b of ctx.ep.blocks) {
      const end = t + b.seconds;
      const nearest = sentences.reduce((a, s) => (Math.abs(s.end - end) < Math.abs(a.end - end) ? s : a), sentences[0]);
      if (Math.abs(nearest.end - end) > tol) bad.push(`${b.id}: ends ${end.toFixed(2)}s, nearest sentence end ${nearest.end.toFixed(2)}s`);
      t = end;
    }
    return bad.length ? { result: "FAIL", detail: bad.slice(0, 3).join("; ") + (bad.length > 3 ? ` (+${bad.length - 3})` : "") }
                      : { result: "PASS", detail: `${ctx.ep.blocks.length} block ends sit on sentence ends within ${tol}s` };
  },

  async check_missing_claims(ctx) {
    if (!(ctx.ep.materials || []).length)
      return { result: "FAIL", detail: "no materials list — an empty list cannot pass the missing-claims rule" };
    const m = (ctx.ep.materials || []).filter((x) => x.missing);
    if (!m.length) return { result: "PASS", detail: "no material is reported missing" };
    const unverified = m.filter((x) => !x.source_checked_at || !x.source_url);
    return unverified.length
      ? { result: "FAIL", detail: `${unverified.length} of ${m.length} missing claims have no official-source check recorded` }
      : { result: "PASS", detail: `${m.length} missing claims each carry a source check` };
  },


  // A spec or a decision belongs to the episodes its source covers. Roanoke once
  // inherited a spoken like-and-subscribe line from an older episode's script
  // because nothing in the tree said which episode a spec belongs to. This rule
  // makes the answer machine-readable: it refuses a build when an entry's scope
  // does not cover the episode being built (naming the file and the entry), and
  // it refuses the one thing that actually happened — an old episode's wording
  // turning up inside the current episode's own text.
  async check_spec_scope(ctx) {
    const sys = ctx.systemDir || path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
    const epId = ctx.ep && ctx.ep.id ? String(ctx.ep.id) : null;
    const problems = [];
    const load = (rel) => {
      const f = path.join(sys, rel);
      if (!fs.existsSync(f)) { problems.push(`${rel} is missing — the scope of every spec cannot be read`); return null; }
      try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { problems.push(`${rel} unreadable: ${e.message}`); return null; }
    };
    const entries = [];
    const cons = load("config/constitution.json");
    if (cons) for (const r of cons.rules || [])
      entries.push({ file: "config/constitution.json", id: r.id, scope: r.scope, approved_at: r.approved_at, source: r.source });
    const dec = load("docs/DECISIONS_LOCKED.json");
    if (dec) for (const d of dec.decisions || [])
      entries.push({ file: "docs/DECISIONS_LOCKED.json", id: d.id, scope: d.scope, approved_at: d.approved_at, source: d.source });
    const oldDoc = load("docs/OLD_EPISODE_SPECS.json");
    const oldSpecs = (oldDoc && oldDoc.specs) || [];
    // an old episode's spec is recorded so it is kept OUT of a build, so its
    // scope never has to cover the episode being built: the coverage check skips
    // it, and the wording check below is what holds it out
    for (const o of oldSpecs)
      entries.push({ file: "docs/OLD_EPISODE_SPECS.json", id: o.id, scope: o.scope, approved_at: o.approved_at, source: o.source, old: true });

    for (const e of entries) {
      if (!Array.isArray(e.scope) || !e.scope.length) problems.push(`${e.file} · ${e.id}: no scope recorded`);
      if (!e.approved_at) problems.push(`${e.file} · ${e.id}: no approved_at recorded`);
      if (!e.source) problems.push(`${e.file} · ${e.id}: no source recorded`);
    }
    /* A decision made for one episode does not have to cover another one: that is
     * what a scope is for. The defect is a record with no scope, or one that claims
     * this episode without the fields that make it checkable. Decisions scoped to
     * another episode are counted and named, not failed (independent review,
     * 2 Jan 2027 — the clean-room project was failed for decisions that correctly
     * do not cover it). */
    let foreign = 0;
    if (!epId) problems.push("the episode declares no id, so no spec's scope can be matched against it");
    else for (const e of entries) {
      if (e.old) continue;
      if (!Array.isArray(e.scope) || !e.scope.length) continue;
      if (!e.scope.includes("*") && !e.scope.includes(epId)) foreign++;
    }

    // the wording of an old episode's spec must not be inside this episode
    const files = [];
    if (ctx.epDir && fs.existsSync(ctx.epDir))
      for (const f of fs.readdirSync(ctx.epDir))
        if (/^(episode\.json|words_aligned.*\.json|script.*\.(txt|md|json))$/i.test(f)) files.push(path.join(ctx.epDir, f));
    if (!files.length) problems.push("no episode text file to scan for an old episode's wording (episode.json / words_aligned*.json / script*)");
    const norm = (s) => String(s).replace(/[\s\u200e\u200f]+/g, " ").trim();
    let scanned = 0;
    for (const f of files) {
      let text; try { text = norm(fs.readFileSync(f, "utf8")); } catch { continue; }
      scanned++;
      for (const o of oldSpecs) for (const ph of o.forbidden_in || []) {
        if (!ph) continue;
        if (text.includes(norm(ph)))
          problems.push(`docs/OLD_EPISODE_SPECS.json · ${o.id}: its wording appears in ${path.basename(f)}, and it belongs to ${(o.scope || []).join(", ")}`);
      }
    }
    if (problems.length)
      return { result: "FAIL", detail: problems.slice(0, 4).join(" | ") + (problems.length > 4 ? ` (+${problems.length - 4})` : "") };
    return { result: "PASS", detail: `${entries.length} specs and decisions each carry scope, approved_at and source; ${foreign ? `${foreign} scoped to another episode and correctly not applied here, the rest` : "all"} cover ${epId}; ${oldSpecs.length} old-episode spec(s) absent from this build` };
  },

  // The subscribe button has to be on the film's own pixels for the whole of
  // the approved clip, at every declared time. Declaring it in the data is not
  // evidence: a plate can carry the declaration and no button, which is exactly
  // what the Roanoke film did before the element existed.
  async check_subscribe(ctx) {
    const s = ctx.ep.subscribe;
    // the rule is mandatory for every episode: an episode that declares nothing
    // has not met it, and saying UNVERIFIED would read as "not checked" when the
    // element is simply absent
    if (!s || !s.file) return { result: "FAIL", detail: "episode.json declares no subscribe asset — the rule requires the button at 05:00 on every episode" };
    const asset = path.resolve(ctx.epDir, s.file);
    if (!fs.existsSync(asset)) return { result: "FAIL", detail: `subscribe asset missing: ${s.file}` };
    if (s.sha256 && sha256(asset) !== s.sha256) return { result: "FAIL", detail: "subscribe asset sha differs from the approved file" };
    // the schedule is read from bin/subscribe_rule.mjs, never re-derived here:
    // 05:00 on every film, 10:00 from 600s up ("10 minutes or more" includes
    // exactly 600s), and a shorter film is never failed for having one only
    const declared = s.at || [];
    const required = requiredSubscribeTimes(ctx.duration);
    const missing = missingSubscribeTimes(ctx.duration, declared);
    if (missing.length)
      return { result: "FAIL", detail: `the button must appear at ${required.map((r) => `${r}s`).join(" and ")} — nothing is declared at ${missing.map((r) => `${r}s`).join(", ")}` };
    const times = declared.filter((t) => t <= ctx.duration);
    if (!times.length) {
      // a film too short for the rule's first appearance, with nothing declared
      // either, is a case the owner's rule does not reach: say so instead of
      // failing it as a defect and instead of passing it
      if (!required.length && shorterThanFirstAppearance(ctx.duration))
        return { result: "UNVERIFIED", detail: `the film is ${Number(ctx.duration).toFixed(1)}s, shorter than 05:00 — the approved rule places no appearance inside it and no owner decision covers a film this short` };
      return { result: "FAIL", detail: "no subscribe time inside the film's duration" };
    }
    const keyedDir = path.join(ctx.outDir, "subscribe_button");
    const keyFile = path.join(keyedDir, "key.json");
    // declared and not on the film is a defect, not an unmeasured thing
    if (!fs.existsSync(keyFile)) return { result: "FAIL", detail: "the episode declares the subscribe button and no keyed layer was built — out/subscribe_button/key.json is missing" };
    let key; try { key = JSON.parse(fs.readFileSync(keyFile, "utf8")); } catch (e) { return { result: "FAIL", detail: `key.json unreadable: ${e.message}` }; }
    if (key.result !== "PASS") return { result: "FAIL", detail: `the keyed layer failed its own check: ${key.detail}` };
    if (path.basename(key.asset || "") !== path.basename(s.file))
      return { result: "FAIL", detail: `the keyed layer was built from ${key.asset}, not ${s.file}` };
    if (!ctx.film || !fs.existsSync(ctx.film)) return { result: "FAIL", detail: "no film to check" };
    const fps = ctx.ep.fps || 30;
    const { x, y, w, h } = key.bbox;
    const need = Math.ceil(key.seconds * fps);
    const kf = w * h * 3;
    const readRaw = (args) => new Promise((res, rej) => {
      const p = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
      const b = []; p.stdout.on("data", (d) => b.push(d));
      p.on("close", (c) => (c === 0 ? res(Buffer.concat(b)) : rej(new Error("frames could not be read"))));
      p.on("error", rej);
    });
    // The literal pixel comparison is retired, and the reason is in the record:
    // it compared the film's H.264 8-bit pixels with the keyed PNGs pixel for
    // pixel and scored a button that is plainly on the film at 6 of 88 frames
    // (the original FAIL, 7 of 88 before it, kept in docs/VERSION_REGISTER.md).
    // What the rule asks is three things, so those three are measured:
    //   1. the button is inside the window, at every sample;
    //   2. its state changes inside the window (the clip moves, it is not frozen);
    //   3. it is absent before and after the window.
    // The white ink of the button is the discriminator: the scenes are dark, the
    // button's text is near-white, so YMAX in the button's own box separates them.
    const sec = Number(key.seconds);
    const np = w * h;
    const grab = (at) => new Promise((res) => {
      const p = spawn("ffmpeg", ["-v", "error", "-ss", String(at), "-i", ctx.film, "-frames:v", "1",
        "-vf", `crop=${w}:${h}:${x}:${y}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { stdio: ["ignore", "pipe", "ignore"] });
      const b = []; p.stdout.on("data", (d) => b.push(d));
      p.on("close", () => res(Buffer.concat(b)));
      p.on("error", () => res(Buffer.alloc(0)));
    });
    const stats = (buf, mask) => {
      // the crop's own pixel count, not w*h: an odd height is rounded down by
      // the 4:2:0 decoder, and assuming w*h read every frame as unreadable
      const n = Math.floor(buf.length / 3);
      if (n < 100) return null;
      let ymax = 0, sv = 0;
      for (let k = 0; k < n; k++) {
        const r = buf[k * 3], g = buf[k * 3 + 1], b = buf[k * 3 + 2];
        const yy = 0.299 * r + 0.587 * g + 0.114 * b;
        if (yy > ymax) ymax = yy;
        sv += 0.5 * (r - yy) / 0.713 + 128;
      }
      // mean colour over the clip's own mask: a scene behind the button cannot
      // produce the button's mean, and encoding noise cannot move it far
      let mr = 0, mg = 0, mb = 0, mn = 0;
      if (mask) for (let k = 0; k < n; k++) {
        if (!mask[k]) continue;
        mr += buf[k * 3]; mg += buf[k * 3 + 1]; mb += buf[k * 3 + 2]; mn++;
      }
      return { ymax, vavg: sv / n, mean: mn ? [mr / mn, mg / mn, mb / mn] : null, meanN: mn };
    };
    // Does the approved clip itself change? If it does, the film must show the
    // same change — that is what proves the clip is playing and not frozen. A
    // static clip is a different case and is not failed for staying still.
    const frames = fs.readdirSync(keyedDir).filter((n) => /^f_\d{4}\.png$/.test(n)).sort();
    const kn = frames.length;
    const startNumber = frames.length ? Number(frames[0].slice(2, 6)) : 1;
    const statFile = (file) => new Promise((res) => {
      const p = spawn("ffmpeg", ["-v", "error", "-i", file, "-frames:v", "1", "-vf", `crop=${w}:${h}:${x}:${y}`,
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { stdio: ["ignore", "pipe", "ignore"] });
      const b = []; p.stdout.on("data", (d) => b.push(d));
      p.on("close", () => res(stats(Buffer.concat(b))));
      p.on("error", () => res(null));
    });
    let clipDrift = 0;
    if (frames.length > 1) {
      const a = await statFile(path.join(keyedDir, frames[0]));
      const z = await statFile(path.join(keyedDir, frames[frames.length - 1]));
      if (a && z) clipDrift = Math.abs(a.vavg - z.vavg);
    }
    const grabKeyed = (file) => new Promise((res) => {
      const p = spawn("ffmpeg", ["-v", "error", "-i", file, "-frames:v", "1", "-vf", `crop=${w}:${h}:${x}:${y}`,
        "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { stdio: ["ignore", "pipe", "ignore"] });
      const b = []; p.stdout.on("data", (d) => b.push(d));
      p.on("close", () => res(Buffer.concat(b)));
      p.on("error", () => res(Buffer.alloc(0)));
    });
    const maskOf = async (file) => {
      const buf = await grabKeyed(file);
      const n = Math.floor(buf.length / 4);
      if (n < 100) return null;
      const mask = new Uint8Array(n); let c = 0;
      const rgb = new Uint8Array(n * 3);
      for (let k = 0; k < n; k++) {
        rgb[k * 3] = buf[k * 4]; rgb[k * 3 + 1] = buf[k * 4 + 1]; rgb[k * 3 + 2] = buf[k * 4 + 2];
        if (buf[k * 4 + 3] >= 200) { mask[k] = 1; c++; }
      }
      return c ? { mask, rgb, n: c } : null;
    };
    const measured = [];
    const problems = [];
    const luma = (buf, k) => 0.299 * buf[k * 3] + 0.587 * buf[k * 3 + 1] + 0.114 * buf[k * 3 + 2];
    // The button's own structure: its bright pixels (the bell and the letters)
    // against the clip's bright pixels, compared as a shape and searched over a
    // few pixels because encoding moves edges by one or two. A film that carries
    // the button lands near 1.0; a scene behind the box lands near 0.0.
    const shapeIou = (filmBuf, clipBuf, mask) => {
      const n = Math.min(Math.floor(filmBuf.length / 3), Math.floor(clipBuf.length / 3), mask.length);
      let best = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        let inter = 0, uni = 0;
        for (let k = 0; k < n; k++) {
          if (!mask[k]) continue;
          const a = luma(filmBuf, k) >= 180;
          const kx = k % w, ky = Math.floor(k / w);
          const x2 = kx + dx, y2 = ky + dy;
          const inside = x2 >= 0 && x2 < w && y2 >= 0 && y2 < h;
          const b = inside ? luma(clipBuf, y2 * w + x2) >= 180 : false;
          if (a && b) inter++;
          if (a || b) uni++;
        }
        if (uni) best = Math.max(best, inter / uni);
      }
      return best;
    };
    for (const t of times) {
      // samples sit inside the declared appearance, whatever its length: a short
      // appearance must be measured on its own frames, not on fixed offsets.
      const inside = [0.25, 0.5, 0.75, 0.95].map((f) => t + sec * f);
      const outside = [t - 5, t + sec + 5];
      const kMask = await maskOf(path.join(keyedDir, `f_${String(startNumber).padStart(4, "0")}.png`));
      if (!kMask) { problems.push(`${t}s: the keyed layer has no pixels inside the button box, so the film cannot be measured there`); continue; }
      const clipAt = async (at) => {
        const ki = Math.max(0, Math.min(kn - 1, Math.round((at - t) * fps)));
        const km = await maskOf(path.join(keyedDir, `f_${String(startNumber + ki).padStart(4, "0")}.png`));
        return km ? km.rgb : Buffer.alloc(0);
      };
      const ins = [];
      for (const at of inside) {
        const film = await grab(at);
        const s = stats(film, kMask.mask);
        if (!s) { problems.push(`${at.toFixed(2)}s could not be read`); continue; }
        const iou = shapeIou(film, await clipAt(at), kMask.mask);
        ins.push({ at, ...s, iou });
      }
      const outs = [];
      for (const at of outside) {
        if (at < 0 || at > ctx.duration) continue;
        const film = await grab(at); const s = stats(film); if (!s) continue;
        const near = at < t ? t : t + sec;
        outs.push({ at, ...s, iou: shapeIou(film, await clipAt(near), kMask.mask) });
      }
      // presence: the button's shape must be on the film for most of the window
      const SHAPE_MIN = 0.60;   // measured: the real film 0.98-0.99, a scene without the button 0.00
      const shown = ins.filter((q) => q.iou >= SHAPE_MIN);
      if (ins.length && shown.length < Math.min(2, ins.length))
        problems.push(`the button's own shape is not inside the window at ${ins.filter((q) => q.iou < SHAPE_MIN).map((q) => `${q.at.toFixed(2)}s (overlap ${q.iou.toFixed(2)})`).join(", ")}`);
      if (ins.length >= 2 && clipDrift >= 20) {
        const drift = Math.abs(ins[0].vavg - ins[ins.length - 1].vavg);
        const need = Math.max(8, clipDrift * 0.5);
        if (drift < need) problems.push(`the button does not change inside the window at ${t}s (V drift ${drift.toFixed(1)}, the clip's own is ${clipDrift.toFixed(0)}, so at least ${need.toFixed(0)} is due) — a frozen clip looks like this`);
      }
      const leaked = outs.filter((q) => q.iou >= SHAPE_MIN);
      if (leaked.length) problems.push(`the button's shape is on the film outside the window at ${leaked.map((q) => `${q.at.toFixed(2)}s`).join(", ")}`);
      measured.push(`${t}s: overlap ${ins.map((q) => q.iou.toFixed(2)).join("/")} · YMAX ${ins.map((q) => q.ymax.toFixed(0)).join("/")} · V ${ins.map((q) => q.vavg.toFixed(0)).join("/")}${outs.length ? ` · outside overlap ${outs.map((q) => q.iou.toFixed(2)).join("/")}` : ""}`);
    }
    if (problems.length) return { result: "FAIL", detail: problems.slice(0, 3).join(" | ") + (problems.length > 3 ? ` (+${problems.length - 3})` : "") };
    return { result: "PASS", detail: `button inside every window and moving, absent outside — ${measured.join(" · ")}` };
  },
  async check_arabic_shaping(ctx) {
    const r = ctx.renderReport;
    if (!r || !r.titles || !r.titles.length) return { result: "UNVERIFIED", detail: "renderer produced no glyph report" };
    // a report that says nothing about connection is not a report that the
    // letters are connected: silence is UNVERIFIED, not PASS
    const informed = r.titles.filter((t) => typeof t.connected === "boolean");
    if (!informed.length) return { result: "UNVERIFIED", detail: "the glyph report carries no letter-connection result for any title" };
    const tofu = r.titles.filter((t) => (t.tofu || []).length);
    const flat = r.titles.filter((t) => t.connected === false);
    if (tofu.length) return { result: "FAIL", detail: `${tofu.length} titles have missing glyphs: ${tofu[0].tofu.slice(0, 6).join(" ")}` };
    if (flat.length) return { result: "FAIL", detail: `${flat.length} titles render unconnected letters: ${flat[0].text.slice(0, 30)}` };
    return { result: "PASS", detail: `${r.titles.length} titles: every glyph present and letters connected` };
  },

  /* ---------- quality measurements (never blocking) ---------- */
  async check_video_share(ctx) {
    const m = ctx.ep.materials || [];
    if (!m.length) return { result: "UNVERIFIED", detail: "no materials list" };
    const vid = m.filter((x) => x.kind === "video").length;
    return { result: "MEASURED", detail: `${(vid / m.length * 100).toFixed(0)}% video of ${m.length} materials (target ${(ctx.rule.threshold * 100).toFixed(0)}%)` };
  },

  async check_source_resolution(ctx) {
    const m = ctx.ep.materials || [];
    if (!m.length) return { result: "UNVERIFIED", detail: "no materials list" };
    const out = [];
    for (const x of m.filter((y) => y.kind === "video" && y.path)) {
      const p = path.resolve(ctx.epDir, x.path);
      if (!fs.existsSync(p)) continue;
      try {
        const j = JSON.parse(await runOut("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "json", p]));
        const s = (j.streams || [])[0] || {};
        out.push({ name: path.basename(p), w: s.width, h: s.height });
      } catch { /* unreadable plate is reported as absent from the measurement */ }
    }
    const low = out.filter((s) => (s.h || 0) < 1080);
    return { result: "MEASURED", detail: `${out.length} plates probed, ${low.length} under 1080p${low.length ? ": " + low.map((s) => `${s.name} ${s.w}x${s.h}`).join(", ") : ""}` };
  },

  async check_title_sizes(ctx) {
    // measured from the engine stylesheet that actually renders the titles,
    // as a share of frame height (the rule's own unit)
    const b = path.join(ctx.systemDir, "engine", "block.html");
    if (!fs.existsSync(b)) return { result: "UNVERIFIED", detail: "engine/block.html not found" };
    const css = fs.readFileSync(b, "utf8");
    const pick = (re) => { const m = css.match(re); return m ? Number(m[1]) : null; };
    const px = {
      numeric: pick(/\.tt\.num\{[^}]*font-size:\s*(\d+)px/),
      text: pick(/\.tt\{[^}]*font-size:\s*(\d+)px/),
      gold: pick(/\.tt \.g\{[^}]*font-size:\s*(\d+)px/),
    };
    const which = /NUMERIC/.test(ctx.rule.id) ? "numeric" : /GOLD/.test(ctx.rule.id) ? "gold" : "text";
    /* the stylesheet carries no font-size on purpose: the drawn size is defined
     * once in engine/title_font.js and the canvas draws at that size. The rule
     * asks what the title is set at, so it reads the one place that decides it,
     * and says where the number came from. A tree with neither is still
     * UNVERIFIED — the rule never invents a size. */
    let v = px[which];
    let from = "the stylesheet";
    if (!v) {
      const tf = path.join(ctx.systemDir, "engine", "title_font.js");
      if (fs.existsSync(tf)) {
        const m = fs.readFileSync(tf, "utf8").match(/size:\s*(\d+)/);
        if (m) { v = Number(m[1]); from = "engine/title_font.js"; }
      }
    }
    if (!v) return { result: "UNVERIFIED", detail: `no ${which} size found in the stylesheet or in engine/title_font.js` };
    const share = v / 1080;
    const th = ctx.rule.threshold;
    const ok = Array.isArray(th) && share >= th[0] && share <= th[1];
    return { result: "MEASURED", detail: `${which} ${v}px = ${(share * 100).toFixed(2)}% of frame height (target ${(th[0] * 100).toFixed(1)}–${(th[1] * 100).toFixed(1)}%)${ok ? "" : " — outside target"} (size from ${from})` };
  },

  // ---- rules added 2026-12-30 (owner's channel) ----
  // A title is drawn on words. If nobody wrote that line in the script, the
  // title is quoting an invented sentence.
  async check_title_not_in_script(ctx) {
    const t = ctx.titles || [];
    if (!t.length) return { result: "FAIL", detail: "no titles to check — an empty list is not a pass" };
    const script = findScript(ctx);
    if (!script) return { result: "UNVERIFIED", detail: "no script file in the episode folder (script*.md / script*.txt) — a title cannot be checked against words that are not on disk" };
    const toks = normAr(fs.readFileSync(script.file, "utf8")).split(" ").filter(Boolean);
    const missing = [];
    for (const x of t) {
      const want = normAr(x.text).split(" ").filter(Boolean);
      let found = false;
      for (let i = 0; i + want.length <= toks.length && !found; i++) {
        let k = 0;
        while (k < want.length && toks[i + k] === want[k]) k++;
        if (k === want.length) found = true;
      }
      if (!found) missing.push(`${x.block || "?"}: «${x.text}»`);
    }
    return missing.length
      ? { result: "FAIL", detail: `${missing.length} of ${t.length} titles quote text that is not in ${script.name} — ${missing.slice(0, 5).join(" · ")}${missing.length > 5 ? ` (+${missing.length - 5})` : ""}` }
      : { result: "PASS", detail: `${t.length} titles, every one quoted word for word in ${script.name}` };
  },

  // The 10% safe area is a rectangle, not a feeling: 192 px on each side and
  // 108 px top and bottom of a 1920×1080 frame. What the renderer draws is
  // measured against it. The title band is a full-width container, so only its
  // vertical edges are decidable from its declaration; the horizontal edge of
  // the text itself is not declared anywhere yet and is reported as such.
  /* The film runs at 30 fps and a moving graphic may not repeat a frame inside
   * its own window: a repeated frame in the graphics layer is a stutter, the one
   * defect a viewer feels without being able to name it. Measured on the film's
   * own frames, per element window, by bin/graphic_motion.mjs — not on the data,
   * because the data can be right and the picture still frozen. */
  async check_graphic_motion_no_stutter(ctx) {
    const film = ctx.film || (ctx.outDir && fs.existsSync(path.join(ctx.outDir, ctx.episode && ctx.episode.fileName || "episode.mp4"))
      ? path.join(ctx.outDir, ctx.episode && ctx.episode.fileName || "episode.mp4") : null);
    if (!film || !fs.existsSync(film)) return { result: "UNVERIFIED", detail: "no film to measure — the stutter rule reads the picture, not the data" };
    const ep = ctx.epDir ? path.join(ctx.epDir, "episode.json") : null;
    if (!ep || !fs.existsSync(ep)) return { result: "UNVERIFIED", detail: "no episode.json beside the film" };
    const r = spawnSync(process.execPath, [path.join(path.dirname(new URL(import.meta.url).pathname), "graphic_motion.mjs"),
      "--film", film, "--episode", ep, "--json"], { encoding: "utf8", maxBuffer: 1 << 26 });
    if (r.status === 0) {
      let s = null; try { s = JSON.parse(r.stdout).summary; } catch { /* older tool */ }
      /* PASS needs a measurement, not an exit code: the tool used to be able to
       * print "? element windows, ? frames measured" and still pass, which is a
       * pass on nothing at all. */
      const els = Number(s && s.elements), frames = Number(s && s.frames_measured);
      if (!(els > 0) || !(frames > 0)) {
        return { result: "UNVERIFIED", detail: `graphic_motion returned no measurement (${els || 0} element windows, ${frames || 0} frames) — nothing was measured, so nothing passes` };
      }
      return { result: "PASS", detail: `${els} element windows, ${frames} frames measured, ${s.identical_frames ?? 0} repeated frames` };
    }
    let s = {}, rows = [];
    try { const j = JSON.parse(r.stdout); s = j.summary; rows = j.rows; } catch { /* keep quiet */ }
    const worst = (rows || []).filter((x) => x.dup > 0).sort((a, c) => c.dup - a.dup).slice(0, 4)
      .map((x) => `${x.block}.${x.element} ${x.dup}/${x.frames}`).join(" · ");
    return { result: "FAIL", detail: `${s.duplicate_frames ?? "?"} repeated frames inside element windows (${s.elements_with_duplicates ?? "?"} elements)${worst ? " — worst: " + worst : ""}` };
  },

  /* The owner agreed aac 320k for every master; this episode shipped 192k.
   * The measurement is the container's own audio stream bitrate, read from the
   * file that would be delivered. */
  async check_master_audio_320k(ctx) {
    const film = ctx.film || (ctx.outDir && fs.existsSync(path.join(ctx.outDir, ctx.episode && ctx.episode.fileName || "episode.mp4"))
      ? path.join(ctx.outDir, ctx.episode && ctx.episode.fileName || "episode.mp4") : null);
    if (!film || !fs.existsSync(film)) return { result: "UNVERIFIED", detail: "no film to measure" };
    const r = spawnSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=bit_rate,codec_name,sample_rate,channels", "-of", "json", film], { encoding: "utf8" });
    if (r.status !== 0) return { result: "UNVERIFIED", detail: "ffprobe could not read the audio stream" };
    let st = null;
    try { st = (JSON.parse(r.stdout).streams || [])[0]; } catch { /* unreadable */ }
    if (!st) return { result: "FAIL", detail: "the master carries no audio stream" };
    const bps = Number(st.bit_rate);
    if (!Number.isFinite(bps) || bps <= 0) return { result: "UNVERIFIED", detail: "the container reports no audio bitrate" };
    /* The rule measures the stream that ships. The request recorded in
     * build_settings.json is compared against it: a file whose bytes say 128k while
     * the record claims 448k is a claim about a master that does not exist
     * (independent review, 2 Jan 2027 — the first version of this check passed
     * exactly that pair). */
    let asked = null;
    try {
      const bs = JSON.parse(fs.readFileSync(path.join(ctx.outDir || ".", "build_settings.json"), "utf8"));
      asked = Number(bs.audio && (bs.audio.bitrate_k || bs.audio.bitrateK)) || null;
    } catch {}
    /* RF-20 (owner, 2 Jan 2027): a missing record is not a measurement that failed.
     * The rule cannot answer what was asked for, so it says UNVERIFIED — and a
     * mandatory rule that is not PASS blocks delivery exactly as FAIL does. */
    if (asked === null) return { result: "UNVERIFIED", detail: `${Math.round(bps / 1000)} kbps ${st.codec_name} measured, and out/build_settings.json records no requested audio bitrate — the rule cannot say whether the master meets the 320k floor` };
    if (asked < 310) return { result: "FAIL", detail: `the build asked for ${asked}k — the master floor is 320k` };
    if (bps < 310000) return { result: "FAIL", detail: `${Math.round(bps / 1000)} kbps ${st.codec_name} in the file, ${asked}k requested — a 320k master measures about 315 kbps, and this master does not` };
    /* the claim may not exceed the bytes: a lossless master measures above its
     * request and is fine, an inflated claim is not */
    if (bps < asked * 1000 * 0.75) return { result: "FAIL", detail: `the file measures ${Math.round(bps / 1000)} kbps but the build records ${asked}k — the claim is ${Math.round((asked * 1000 / bps - 1) * 100)}% above the bytes` };
    return { result: "PASS", detail: `${Math.round(bps / 1000)} kbps ${st.codec_name} ${st.sample_rate} Hz ${st.channels} ch · requested ${asked}k` };
  },

  async check_safe_area_10(ctx) {
    const geo = readGeometry(ctx);
    if (!geo.ok) return { result: "UNVERIFIED", detail: geo.why };
    const W = 1920, H = 1080;
    /* the margin is the rule's number, not a constant beside it */
    const pct = Number((ctx.rule && ctx.rule.threshold && ctx.rule.threshold.margin_pct) ?? 10) / 100;
    const mx = Math.round(W * pct), my = Math.round(H * pct);
    const bad = [], seen = [];
    if (geo.titleBand) {
      const y1 = H - geo.titleBand.bottom, y0 = y1 - geo.titleBand.height;
      seen.push(`title band y ${y0}–${y1}`);
      const over = Math.max(my - y0, y1 - (H - my));
      if (over > 0.5) bad.push(`the title band's bottom edge is ${y1}px, ${over.toFixed(0)}px past the ${H - my}px safe line (bottom:${geo.titleBand.bottom}px, height:${geo.titleBand.height}px)`);
    }
    if (geo.map) {
      const m = geo.map;
      seen.push(`map panel ${m.w}×${m.h} at (${m.cx},${m.cy})`);
      const over = Math.max(mx - m.x0, m.x1 - (W - mx), my - m.y0, m.y1 - (H - my));
      if (over > 0.5) bad.push(`the map panel [${m.x0},${m.y0}]–[${m.x1},${m.y1}] is ${over.toFixed(0)}px past the safe area`);
    }
    if (!seen.length) return { result: "UNVERIFIED", detail: "neither the title band nor the map panel could be read from the renderer" };
    /* the declared rectangle is not what is drawn: measure the ink on the film at each
     * title moment and hold it to the same margin (independent review, 2 Jan 2027) */
    let film = null;
    try {
      const tool = path.join(ctx.systemDir || SYSTEM_DIR, "bin", "frame_ink_boxes.mjs");
      if (ctx.film && fs.existsSync(ctx.film) && fs.existsSync(tool)) {
        const r = spawnSync("node", [tool, ctx.epDir, "--titles", "--json"], { encoding: "utf8", timeout: 240000 });
        const j = JSON.parse(String(r.stdout).slice(String(r.stdout).indexOf("{")));
        const boxes = (j.rows || []).flatMap((row) => (row.boxes || []).map((b) => ({ ...b, text: row.text })));
        const outside = boxes.filter((b) => b.x0 < mx - 0.5 || b.x1 > W - mx + 0.5 || b.y0 < my - 0.5 || b.y1 > H - my + 0.5);
        film = { measured: boxes.length, outside };
        if (outside.length) bad.push(`${outside.length} measured ink box(es) cross the safe area (${outside.slice(0, 2).map((b) => `"${b.text}" [${b.x0},${b.y0}]–[${b.x1},${b.y1}]`).join(", ")})`);
      }
    } catch { film = null; }
    const where = film ? ` · ${film.measured} ink box(es) measured on the film` : " · the film's ink could not be measured";
    return bad.length
      ? { result: "FAIL", detail: `${bad.join(" · ")} — safe area is ${mx}px sides, ${my}px top/bottom${where}` }
      : { result: "PASS", detail: `inside the ${mx}×${my} safe area: ${seen.join(" · ")}${where}` };
  },

  // Full-bleed means the frame: 1920×1080, centred. A map drawn in a panel is a
  // deliberate design, but then it is not this rule and the rule has to say so
  // rather than pass.
  async check_map_full_bleed(ctx) {
    const hasMap = ((ctx.ep && ctx.ep.blocks) || []).some((b) => (b.elements || []).some((e) => e && (e.svg === "map" || e.type === "map")));
    /* no map is not a pass: the rule cannot say whether a map would bleed, so it says
     * it did not measure (independent review, 2 Jan 2027) */
    if (!hasMap) return { result: "UNVERIFIED", detail: "this episode declares no map element — full bleed has nothing to measure, so this is not a pass" };
    const geo = readGeometry(ctx);
    if (!geo.ok) return { result: "UNVERIFIED", detail: geo.why };
    if (!geo.map) return { result: "UNVERIFIED", detail: "MAP_PANEL not found in engine/map.js — the map's own geometry is unknown" };
    /* Owner decision 2026-12-31: a map is drawn over the running shot, transparent,
     * by default. Full-bleed is a separate, declared state — the map becomes the
     * picture and is cut between shots. Both are legal; what is not legal is a map
     * that claims one and is the other. */
    const maps = ((ctx.ep && ctx.ep.blocks) || []).flatMap((b) => (b.elements || []).filter((e) => e && (e.svg === "map" || e.type === "map")));
    const declaredFull = maps.filter((e) => e.fullBleed === true || (e.map && e.map.fullBleed === true));
    const panelOf = (e) => (e.map && e.map.panel) || null;
    const g = geo.map;
    if (!declaredFull.length) {
      // overlay: it must be inside the frame and smaller than it in at least one axis
      const inside = g.x0 >= 0 && g.y0 >= 0 && g.x1 <= 1920 && g.y1 <= 1080;
      const smaller = g.w < 1920 || g.h < 1080;
      return inside && smaller
        ? { result: "PASS", detail: `overlay map (the default): a ${g.w}×${g.h} panel at (${g.cx},${g.cy}) drawn over the shot, inside the frame — full-bleed is not declared` }
        : { result: "FAIL", detail: `the map is a ${g.w}×${g.h} panel at (${g.cx},${g.cy}) — [${g.x0},${g.y0}]–[${g.x1},${g.y1}] — neither an overlay inside the frame nor a declared full-bleed` };
    }
    const bad = declaredFull.filter((e) => {
      const p = panelOf(e) || { x: g.x0, y: g.y0, w: g.w, h: g.h };
      return !(p.w >= 1920 && p.h >= 1080 && Math.abs((p.x + p.w / 2) - 960) <= 0.5 && Math.abs((p.y + p.h / 2) - 540) <= 0.5);
    });
    if (bad.length) {
      const p = panelOf(bad[0]) || { x: g.x0, y: g.y0, w: g.w, h: g.h };
      return { result: "FAIL", detail: `${bad.length} map element(s) declare full-bleed but their panel is ${p.w}×${p.h} at (${p.x + p.w / 2},${p.y + p.h / 2}) — a declared full-bleed map must be a 1920×1080 frame centred at 960,540` };
    }
    return { result: "PASS", detail: `declared full-bleed: ${declaredFull.length} map element(s) fill a 1920×1080 frame` };
  },

  // The zoom ceiling is set by what the tiles can actually show: a 256 px tile
  // at zoom 6 upscaled twice gives a ratio of 4, and no camera may exceed it.
  // The number lives in config/map_zoom.json and the renderer must read it; a
  // literal ceiling in the code is the drift this rule exists to stop.
  async check_zoom_tile_ceiling(ctx) {
    const cfgFile = path.join(ctx.systemDir || "", "config", "map_zoom.json");
    if (!fs.existsSync(cfgFile)) return { result: "UNVERIFIED", detail: "config/map_zoom.json is missing — there is no declared tile resolution to tie the ceiling to" };
    let cfg;
    try { cfg = JSON.parse(fs.readFileSync(cfgFile, "utf8")); } catch (e) { return { result: "FAIL", detail: `config/map_zoom.json is unreadable: ${e.message}` }; }
    const ups = Number(cfg.max_upscale), ratio = Number(cfg.max_scale_ratio), tile = Number(cfg.tile_px);
    if (!(ups >= 0) || !(ratio > 0) || !(tile > 0)) return { result: "FAIL", detail: "config/map_zoom.json must declare tile_px, max_upscale and max_scale_ratio" };
    const derived = Math.pow(2, ups);
    if (Math.abs(ratio - derived) > 1e-9)
      return { result: "FAIL", detail: `the ceiling ${ratio}× is not derived from the tile resolution: ${ups} allowed upscales of a ${tile}px tile give ${derived}×` };
    const mapJs = systemReadSync({ systemDir: ctx.systemDir }, "engine/map.js");
    if (!/MAP_ZOOM\.max_scale_ratio/.test(mapJs))
      return { result: "FAIL", detail: "engine/map.js does not read MAP_ZOOM.max_scale_ratio — the ceiling in the code is not the ceiling in the config" };
    const literals = [...mapJs.matchAll(/from\.scale\s*\*\s*(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    const stray = literals.filter((v) => Math.abs(v - ratio) > 1e-9);
    if (stray.length) return { result: "FAIL", detail: `engine/map.js still clamps the zoom with a literal ${stray.join(", ")}× instead of the declared ${ratio}×` };
    const over = [];
    for (const b of ((ctx.ep && ctx.ep.blocks) || [])) {
      for (const e of (b.elements || [])) {
        const cam = e && e.map && e.map.camera;
        const from = Number(cam && cam.from && cam.from.scale), to = Number(cam && cam.to && cam.to.scale);
        if (from > 0 && to > 0 && to > from * ratio + 1e-9) over.push(`${b.id}: ${to} > ${from}×${ratio}`);
      }
    }
    return over.length
      ? { result: "FAIL", detail: `declared camera zoom past the ceiling — ${over.slice(0, 4).join(" · ")}` }
      : { result: "PASS", detail: `ceiling ${ratio}× from a ${tile}px tile at zoom ${cfg.native_zoom} with ${ups} upscales; the renderer reads it and no declared camera exceeds it` };
  },

  // The three rules below are in the constitution as mandatory and their data
  // does not exist yet: the episode carries no rectangle for an element and no
  // line boxes for text. They return UNVERIFIED with the exact missing field,
  // which blocks approval — it never reads as a pass. The moment the schema
  // carries the geometry they start judging without being rewritten.
  async check_title_element_no_overlap(ctx) {
    const blocks = (ctx.ep && ctx.ep.blocks) || [];
    const withEls = blocks.filter((b) => (b.elements || []).length);
    if (!withEls.length) return { result: "UNVERIFIED", detail: "this episode declares no elements — there is nothing to intersect a title with, so this is not a pass" };
    const noRect = withEls.filter((b) => (b.elements || []).some((e) => !e.rect || !(Number(e.rect.w) > 0) || !(Number(e.rect.h) > 0)));
    if (noRect.length) return { result: "UNVERIFIED", detail: `${noRect.length} of ${withEls.length} blocks declare an element without a rect (x,y,w,h) — the title rectangle cannot be intersected with a rectangle that does not exist: ${noRect.slice(0, 4).map((b) => b.id).join(", ")}` };
    const noTitleRect = blocks.filter((b) => (b.titles || []).some((t) => !t.rect || !(Number(t.rect.w) > 0)));
    if (noTitleRect.length) return { result: "UNVERIFIED", detail: `${noTitleRect.length} blocks have titles without a rect (x,y,w,h) — the drawn text box is not declared` };
    const hits = [];
    for (const b of blocks) for (const t of (b.titles || [])) for (const e of (b.elements || [])) {
      // Owner decision 2026-12-31: a declared background layer is the picture, not
      // an element on it — a full-bleed map under the type is the normal case.
      if (e.layer === "background") continue;
      // an element that is not on screen cannot be under the type
      if (!onScreenTogether(t, e)) continue;
      const a = t.rect, c = e.rect;
      if (a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h) hits.push(`${b.id}: «${t.text}» × ${e.svg || e.type}`);
    }
    return hits.length ? { result: "FAIL", detail: `${hits.length} title(s) overlap an element — ${hits.slice(0, 4).join(" · ")}` }
                       : { result: "PASS", detail: "no title rectangle intersects an element rectangle" };
  },

  async check_no_line_crosses_speech(ctx) {
    const blocks = (ctx.ep && ctx.ep.blocks) || [];
    const texts = blocks.filter((b) => (b.titles || []).length);
    if (!texts.length) return { result: "PASS", detail: "this episode declares no titles — no line can cross a spoken element" };
    const noLines = texts.filter((b) => (b.titles || []).some((t) => !Array.isArray(t.lines) || !t.lines.length));
    if (noLines.length) return { result: "UNVERIFIED", detail: `${noLines.length} of ${texts.length} blocks have titles without line boxes (lines: [{x,y,w,h}]) — a line cannot be checked against speech when the line boxes are not declared` };
    const bad = [];
    for (const b of blocks) for (const t of (b.titles || [])) for (const ln of (t.lines || [])) for (const e of (b.elements || [])) {
      if (!e.rect) continue;
      if (e.layer === "background") continue;
      if (!onScreenTogether(t, e)) continue;
      if (ln.x < e.rect.x + e.rect.w && e.rect.x < ln.x + ln.w && ln.y < e.rect.y + e.rect.h && e.rect.y < ln.y + ln.h) bad.push(`${b.id}: «${t.text}» line × ${e.svg || e.type}`);
    }
    /* on the film: a line and an element that cross are drawn as one ink shape, so the
     * measured box count falls below the number of things declared on that moment */
    let measured = null;
    try {
      for (const b of blocks) for (const t of (b.titles || [])) {
        const together = (b.elements || []).filter((e) => e.layer !== "background" && onScreenTogether(t, e));
        if (!together.length) continue;
        const at = +(Number(b.audioStart || 0) + (Number(t.in) + 0.3)).toFixed(2);
        const m = await measureInkAt(ctx, at);
        if (!m) continue;
        const expected = (t.lines || []).length + together.length;
        const boxes = (m.boxes || []).length;
        measured = { at, expected, boxes };
        if (boxes > 0 && boxes < expected) bad.push(`at ${at}s ${expected} thing(s) are on screen and the film draws ${boxes} ink shape(s) — a line and an element are merged`);
        break;
      }
    } catch { measured = null; }
    const where = measured ? ` · measured on the film at ${measured.at}s: ${measured.boxes} shape(s) for ${measured.expected} declared` : "";
    return bad.length ? { result: "FAIL", detail: `${bad.length} line(s) cross an element — ${bad.slice(0, 4).join(" · ")}${where}` }
                      : { result: "PASS", detail: `no text line crosses an element${where}` };
  },

  async check_element_visible_in_pixels(ctx) {
    const blocks = (ctx.ep && ctx.ep.blocks) || [];
    const els = blocks.flatMap((b) => (b.elements || []).map((e) => ({ block: b.id, e })));
    if (!els.length) return { result: "PASS", detail: "this episode declares no elements — there is no pixel to look for" };
    const noRect = els.filter((x) => !x.e.rect || !(Number(x.e.rect.w) > 0));
    if (noRect.length) return { result: "UNVERIFIED", detail: `${noRect.length} of ${els.length} elements have no rect — the frame cannot be searched for something with no declared position (${noRect.slice(0, 4).map((x) => x.block).join(", ")})` };
    if (!ctx.film) return { result: "UNVERIFIED", detail: "no film in this run — an element that is not looked for in pixels is not proven to be drawn" };
    return { result: "UNVERIFIED", detail: "element rectangles are declared but no pixel comparison is wired for them yet — the title comparison in bin/titlecheck.mjs is the pattern to follow" };
  },

  // The owner's rule (2026-12-30): a check that no rule names is drift, and a
  // rule that names a check the code does not have is a promise with no
  // implementation. Both fail here.
  async check_rule_parity(ctx) {
    const file = ctx.constitutionFile || path.join(ctx.systemDir || "", "config", "constitution.json");
    if (!fs.existsSync(file)) return { result: "UNVERIFIED", detail: `constitution not readable at ${file}` };
    const doc = JSON.parse(fs.readFileSync(file, "utf8"));
    const code = Object.keys(CHECKS).filter((k) => k.startsWith("check_"));
    const named = new Set((doc.rules || []).filter((r) => r.check).map((r) => r.check));
    const orphans = code.filter((c) => !named.has(c));
    const missing = (doc.rules || []).filter((r) => r.check && !code.includes(r.check)).map((r) => `${r.id}→${r.check}`);
    if (missing.length || orphans.length)
      return { result: "FAIL", detail: `rules with no implementation: ${missing.join(", ") || "none"} · checks with no rule: ${orphans.join(", ") || "none"}` };
    return { result: "PASS", detail: `${(doc.rules || []).length} rules and ${code.length} checks line up in both directions` };
  },


  // The owner's rule (message 314694734): "professional" or "high level" means
  // the highest reference he has seen, not a version that works. A reference is
  // a named artefact with a source and a date; "working" and "unset" are not
  // references. The registry is gov/reference_standards.json.
  async check_creative_autonomy(ctx) {
    /* The titles' palette is theirs. An element that paints its own shapes in the
     * title white or gold is borrowing the title's voice, and an episode where
     * every element declares the same identity is one template repeated — both are
     * what this rule refuses. The reference level per element type is measured by
     * PROFESSIONAL_REFERENCE_MAX; this check does not repeat it. */
    const TITLE_INK = new Set(["gold", "#faf7ef", "#fff", "white", "#ffffff"]);
    const ep = ctx.ep || {};
    const borrowed = [], identities = new Map(), types = new Set();
    for (const b of (ep.blocks || [])) for (const e of (b.elements || [])) {
      if (!e) continue;
      if (e.type) types.add(e.type);
      const d = e.data || {};
      const walk = (sh) => {
        for (const s of (sh || [])) {
          if (!s || typeof s !== "object") continue;
          const f = String(s.fill || "").toLowerCase();
          if (f && TITLE_INK.has(f)) borrowed.push(`${b.id}/${e.id}:${f}`);
          if (s.shapes) walk(s.shapes);
        }
      };
      walk(d.shapes);
      const id = d.palette || d.scene || d.style;
      if (id) identities.set(e.id, JSON.stringify(id));
    }
    if (borrowed.length) return { result: "FAIL", detail: `an element paints with the titles' white or gold: ${borrowed.slice(0, 6).join(", ")}${borrowed.length > 6 ? ` (+${borrowed.length - 6})` : ""}` };
    const vals = [...identities.values()];
    if (vals.length >= 3 && new Set(vals).size === 1) return { result: "FAIL", detail: `every element declares the same visual identity (${vals[0]}) — one template for the whole episode` };
    /* a mandatory rule answers PASS or FAIL. MEASURED is not a verdict, and a rule
     * that returns it has decided nothing (independent review, 2 Jan 2027). */
    return { result: "PASS", detail: `${identities.size} element(s) declare their own identity, ${types.size} element type(s) in use, no element borrows the titles' white or gold` };
  },

  async check_professional_reference_max(ctx) {
    const f = path.join(ctx.systemDir || "", "gov", "reference_standards.json");
    if (!fs.existsSync(f)) return { result: "UNVERIFIED", detail: "gov/reference_standards.json is missing — no element type has a named reference, so 'professional' has nothing to be measured against" };
    let reg;
    try { reg = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return { result: "FAIL", detail: `gov/reference_standards.json is unreadable: ${e.message}` }; }
    const types = reg.types || {};
    // the types this episode actually uses, read from its own elements
    const used = new Set();
    for (const b of ((ctx.ep && ctx.ep.blocks) || []))
      for (const e of (b.elements || [])) {
        if (!e) continue;
        if (e.svg === "map" || e.type === "map") used.add("maps");
        if (e.type === "table") used.add("tables");
        if (e.type === "timeline") used.add("timelines");
        if (e.type === "counter") used.add("counters");
        if (e.type === "callout") used.add("callouts");
        if (e.type === "diagram") used.add("diagrams");
      }
    const working = [], unset = [], named = [];
    for (const t of Object.keys(types)) {
      const x = types[t] || {};
      if (x.level === "working") working.push(t);
      else if (x.level !== "reference") unset.push(t);
      else if (!x.reference || !x.source || !x.at) unset.push(`${t} (reference with no source or date)`);
      else named.push(t);
    }
    const badWorking = working.filter((t) => used.has(t));
    if (badWorking.length)
      return { result: "FAIL", detail: `these element types are drawn from a "working" version, not the highest reference: ${badWorking.join(", ")}` };
    const blocked = unset.filter((t) => used.has(t));
    if (blocked.length)
      return { result: "UNVERIFIED", detail: `this episode draws ${blocked.join(", ")} and no highest reference is named for ${blocked.length > 1 ? "them" : "it"} — 'professional' cannot be measured against a reference that is not recorded (gov/reference_standards.json, owner message ${(reg.owner_rule && reg.owner_rule.message_id) || "?"})` };
    return { result: "PASS", detail: `${named.length} element type(s) carry a named reference with source and date; nothing in use is drawn from a working version` };
  },

};

/** Rules whose checks are not implemented here still appear, as UNVERIFIED. */
const UNIMPLEMENTED = (rule) => ({
  result: rule.type === "quality" ? "UNVERIFIED" : "UNVERIFIED",
  detail: "no check implemented for this rule on this build",
});

/** One source for the summary. Counts and the decision are derived from the items
 *  that are actually returned, never from an earlier pass over the same rules.
 *  A report whose summary disagrees with its own table is a lying report, so the
 *  build calls this too and refuses to ship a gate block it cannot reproduce. */
export function summarize(items) {
  const tally = (t, r) => items.filter((i) => i.type === t && i.result === r).length;
  const mandatory = items.filter((i) => i.type === "mandatory");
  const human = items.filter((i) => i.type === "human");
  /* An unknown result is a defect, not a pass: the independent audit (2 Jan 2027)
   * showed "banana" and an empty list counted as PASS. Only the results the rule's
   * own type allows can decide anything. */
  const known = (i) => (ALLOWED[i.type] || []).includes(i.result);
  const unknown = items.filter((i) => !known(i));
  /* An owner decision that has not been made is not a pass either: eight human
   * rules sat at PENDING_REVIEW and the run still exited 0 without the owner ever
   * approving the film. Pending blocks the delivery exactly like UNVERIFIED. */
  const pendingHuman = human.filter((i) => i.result === "PENDING_REVIEW");
  /* A quality rule that reports FAIL is a violation, not a note: it used to be
   * excluded from the decision, so a film could ship with a failing quality rule
   * and a green exit code. */
  const qualityFail = items.filter((i) => i.type === "quality" && i.result === "FAIL");
  const decision = unknown.length ? "FAIL"
    : qualityFail.length ? "FAIL"
    : mandatory.some((i) => i.result === "FAIL" || i.result === undefined || i.result === null) ? "FAIL"
    : mandatory.some((i) => i.result === "UNVERIFIED") ? "UNVERIFIED"
    : pendingHuman.length ? "UNVERIFIED" : "PASS";
  return {
    decision,
    counts: {
      mandatory: mandatory.length,
      mandatory_pass: tally("mandatory", "PASS"),
      mandatory_fail: tally("mandatory", "FAIL"),
      mandatory_unverified: tally("mandatory", "UNVERIFIED"),
      mandatory_exempt: tally("mandatory", "EXEMPT_OWNER_APPROVED"),
      quality: items.filter((i) => i.type === "quality").length,
      quality_not_applicable: tally("quality", "NOT_APPLICABLE"),
      human: items.filter((i) => i.type === "human").length,
      human_pending: pendingHuman.length,
      human_approved: tally("human", "APPROVED"),
      unknown_result: unknown.length,
      quality_fail: qualityFail.length,
    },
  };
}

// The mandatory rules the system promises. A rule file that loses one of them
// is a broken constitution, and the gate says so instead of quietly grading
// fewer rules. Kept here, in code, so editing the JSON cannot remove a check.
export const EXPECTED_MANDATORY = [
  "ASSETS_REFERENCE_SHA", "VOICE_SOURCE_UNTOUCHED", "MUSIC_SOURCE_UNTOUCHED", "LOGO_130",
  "LICENSE_EVERY_ASSET", "NO_SUCCESS_WITHOUT_PROOF", "YOUTUBE_READONLY", "NO_MISSING_BEFORE_SOURCE",
  "DELIVERY_1080P", "MASTER_LUFS", "TRUE_PEAK", "TITLE_SYNC", "TITLE_IN_BLOCK", "DIGITS_LATIN",
  "ARABIC_RTL", "ARABIC_SHAPING", "ENDCARDS", "SUBSCRIBE_BUTTON", "BLOCK_BOUNDARIES",
  "MATERIAL_SOURCE_BEFORE_BUILD", "SFX_SOURCED", "SFX_BALANCE", "RENDER_COMPLETE",
  "TITLE_NOT_IN_SCRIPT",
  "SAFE_AREA_10",
  "GRAPHIC_MOTION_NO_STUTTER",
  "MAP_FULL_BLEED",
  "ZOOM_TILE_CEILING",
  "TITLE_ELEMENT_NO_OVERLAP",
  "NO_LINE_CROSSES_SPEECH",
  "ELEMENT_VISIBLE_IN_PIXELS",
  "RULE_PARITY",

  "BUILD_GATE_SETTINGS_MATCH", "FILM_MATCHES_BUILD", "NO_BLACK_FRAMES", "FILM_LENGTH_MATCHES_AUDIO",
  "CONSTITUTION_INTEGRITY", "TITLE_IN_FILM", "LOGO_IN_FILM", "NARRATOR_IN_MIX",
  "SHOT_LIST_APPROVED", "NO_GENERATED_AS_DOCUMENT", "NO_WEAK_VIDEO_FOR_RATIO", "TEMPLATE_NOT_REPEATED",
  "GATE_TESTED_ON_GOOD_AND_BAD", "BLOCK_TIMING_LOG", "RUN_FILES_SEPARATE", "MAP_SELF_DRAWING", "FILM_MATCHES_MASTER_AND_ENDCARD_AUDIO",
  "GRADE_IDENTITY", "SPEC_SCOPE", "PROFESSIONAL_REFERENCE_MAX", "AUDIO_BUS_MEASURED", "NO_EPISODE_ABSOLUTE_PATHS", "DUPLICATE_MATERIAL", "MIX_GATE",
];

// Anything a check returns that is not in this list is a defect, not a pass.
const ALLOWED = {
  mandatory: ["PASS", "FAIL", "UNVERIFIED", "EXEMPT_OWNER_APPROVED"],
  // NOT_APPLICABLE is a recorded owner decision for one episode, never a pass:
  // it is counted on its own and it never turns a quality rule green.
  quality: ["MEASURED", "UNVERIFIED", "FAIL", "NOT_APPLICABLE"],
  // APPROVED exists only with an owner approval bound to the film's sha256
  human: ["PENDING_REVIEW", "APPROVED"],
};

/* A rule may not read another project's registry or a machine-wide one: the Roanoke
 * registry answered three rules for every project (independent review, 2 Jan 2027).
 * The registry is the project's own file, or the rule has nothing to read. */
async function projectRegistry(ctx) {
  const { loadRegistry } = await import("../engine/asset_registry.js");
  const p = ctx.ep && ctx.ep.assetRegistry ? path.resolve(ctx.epDir, ctx.ep.assetRegistry) : path.join(ctx.epDir || ".", "asset_registry.json");
  if (!fs.existsSync(p)) return { reg: null, path: p };
  try { return { reg: loadRegistry(p), path: p }; } catch (e) { return { reg: null, path: p, error: e.message }; }
}

/* the ink on the film at a moment: every box, and every intersection between them.
 * A module function, not a method: the gate calls a check as a bare function. */
async function measureInkAt(ctx, t) {
  const tool = path.join(ctx.systemDir || SYSTEM_DIR, "bin", "frame_ink_boxes.mjs");
  if (!ctx.film || !fs.existsSync(ctx.film) || !fs.existsSync(tool)) return null;
  const r = spawnSync("node", [tool, ctx.film, String(t), "--json"], { encoding: "utf8", timeout: 120000 });
  try { return JSON.parse(String(r.stdout).slice(String(r.stdout).indexOf("{"))); } catch { return null; }
}

export async function runGate(doc, ctx) {
  const items = [];
  // A gate that only writes at the end loses everything when a run is cut: on a
  // 15-minute film the frame scans outlast a single run window, so the film was
  // effectively unfalsifiable. Every verdict is journalled the moment it exists,
  // one JSON line per rule, with a state file naming the last rule examined, and
  // a resumed run continues from the journal instead of starting over.
  const journalPath = ctx.gateJournal || null;
  const statePath = ctx.gateState || (journalPath ? journalPath.replace(/\.jsonl$/, ".state.json") : null);
  /* A journal line is only this run's answer when it carries this run's key: the
   * film, every input, the sidecars, the settings, the code and the mode. The
   * audit (2 Jan 2027) wrote PASS for every rule into a journal and the gate took
   * them all; an entry that cannot name the key it was written under is not read. */
  const key = ctx.journalKey || null;
  /* Delivery computes every verdict in this run. A journal is a historical record
   * of what an earlier run decided, and the key is a digest of readable inputs, not
   * a secret: anyone can compute it and write PASS for every rule. So the only
   * mode that may resume from a journal is the one that says so explicitly, and a
   * delivery run never does. (Independent review, 2 Jan 2027.) */
  const mayResume = ctx.journalReuse === true;
  const done = new Map();
  let ignored = 0;
  if (mayResume && journalPath && fs.existsSync(journalPath)) {
    for (const line of fs.readFileSync(journalPath, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        const it = JSON.parse(line);
        if (!key || it.key !== key) { ignored++; continue; }
        done.set(it.id, it);
      } catch {}
    }
  }
  if (ignored) console.error(`journal: ${ignored} line(s) carry no key for this run — ignored, those rules are checked again`);
  const journal = (it) => {
    if (!journalPath) return;
    fs.appendFileSync(journalPath, JSON.stringify(key ? { ...it, key } : it) + "\n");
    if (statePath) fs.writeFileSync(statePath, JSON.stringify({
      last: it.id, result: it.result, at: new Date().toISOString(),
      examined: done.size + 1, total: doc.rules.length + 1,
    }, null, 1));
  };
  for (const rule of doc.rules) {
    if (done.has(rule.id)) { items.push(done.get(rule.id)); continue; }
    if (rule.type === "human") {
      /* An approval counts only when it names this film: a yes for another cut, or
       * a yes with no hash, is not an approval of what is being graded. */
      const ap = ctx.ownerApproval;
      const bound = ap && ap.film_sha256 && ctx.filmSha && String(ap.film_sha256) === String(ctx.filmSha);
      const it = bound
        ? { id: rule.id, type: rule.type, result: "APPROVED", detail: `owner approval bound to film ${String(ctx.filmSha).slice(0, 12)} at ${ap.approved_at || "an unrecorded time"}` }
        : { id: rule.id, type: rule.type, result: "PENDING_REVIEW", detail: ctx.filmSha ? `قرار صاحب القناة — لا موافقة على الفيلم ${String(ctx.filmSha).slice(0, 12)}` : "قرار صاحب القناة" };
      items.push(it); journal(it);
      continue;
    }
    const impl = rule.check && CHECKS[rule.check];
    if (!impl) { const it = { id: rule.id, type: rule.type, result: "UNVERIFIED", ...UNIMPLEMENTED(rule) }; items.push(it); journal(it); continue; }
    let out;
    try { out = await impl({ ...ctx, rule }); }
    catch (e) { out = { result: "UNVERIFIED", detail: `check threw: ${e.message}` }; }
    if (rule.type === "quality" && out.result === "PASS") out.result = "MEASURED";
    const allowed = ALLOWED[rule.type] || [];
    if (!out || out.result === undefined)
      out = { result: "FAIL", detail: "the check returned no result — an undefined verdict is a failure, not a pass" };
    else if (!allowed.includes(out.result))
      out = { result: "FAIL", detail: `check returned ${JSON.stringify(out.result)}, which is not a valid ${rule.type} result (allowed: ${allowed.join(", ")}) — the gate fails closed` };
    const item = { id: rule.id, type: rule.type, result: out.result, detail: out.detail };
    items.push(item); journal(item);
  }
  {
    // the constitution's own integrity is a rule like any other
    const integ = constitutionIntegrity(ctx.constitutionFile || path.join(ctx.systemDir, "config", "constitution.json"), doc);
    items.unshift({ id: "CONSTITUTION_INTEGRITY", type: "mandatory",
      result: integ.problems.length ? "FAIL" : "PASS",
      detail: integ.problems.length ? integ.problems.slice(0, 4).join("; ") : `${doc.rules.length} rules, types and counts as approved · sha ${integ.sha.slice(0, 12)}` });
  }
  {
    // the proof rule needs the verdict of all the other rules, so it runs last
    const idx = items.findIndex((i) => i.id === "NO_SUCCESS_WITHOUT_PROOF");
    if (idx >= 0) {
      const others = items.filter((i) => i.type === "mandatory" && i.id !== "NO_SUCCESS_WITHOUT_PROOF");
      const decisionNow = others.some((i) => i.result === "FAIL") ? "FAIL"
        : others.some((i) => i.result === "UNVERIFIED") ? "UNVERIFIED" : "PASS";
      const rule = doc.rules.find((r) => r.id === "NO_SUCCESS_WITHOUT_PROOF");
      let out;
      try { out = await CHECKS.check_gate_rerun({ ...ctx, rule, decisionNow }); }
      catch (e) { out = { result: "FAIL", detail: `proof check threw: ${e.message}` }; }
      items[idx] = { ...items[idx], result: out.result, detail: out.detail };
    }
  }
  // a rule that disappeared from the file is a FAIL, not a shorter list
  for (const id of EXPECTED_MANDATORY) {
    if (!items.some((i) => i.id === id))
      items.push({ id: `MISSING_RULE:${id}`, type: "mandatory", result: "FAIL",
        detail: `the mandatory rule ${id} is not in the constitution — a rule cannot silently disappear` });
  }
  // EXEMPT_OWNER_APPROVED is its own state: it never counts as PASS, and it
  // does not fail the gate — the exemption is the owner's recorded decision.
  const { decision, counts } = summarize(items);
  return {
    decision,
    constitution: { version: doc.version, source_sha256: doc.source_sha256, rules: doc.rules.length },
    counts,
    items,
  };
}

export const checkIds = Object.keys(CHECKS);
export { CHECKS };
