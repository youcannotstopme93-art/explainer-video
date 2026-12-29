// SFX layer: pick a documented sound for each on-screen event, and prove the
// library is sourced. Nothing enters a mix without a manifest record.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

export function loadLibrary(systemDir) {
  const dir = path.join(systemDir, "assets", "sfx");
  const man = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  const map = JSON.parse(fs.readFileSync(path.join(systemDir, "engine", "sfx-map.json"), "utf8"));
  return { dir, man, map };
}

export function validateLibrary(systemDir) {
  const { dir, man } = loadLibrary(systemDir);
  const problems = [];
  for (const it of man.items) {
    const p = path.join(dir, it.file);
    if (!fs.existsSync(p)) { problems.push(`${it.file}: missing`); continue; }
    if (sha256(p) !== it.sha256) problems.push(`${it.file}: sha mismatch`);
    // An asset the owner supplied himself — the button's own audio, the end
    // card's own audio — carries no third-party licence to show, and inventing
    // Mixkit fields for it would be a false licence record. It is held to its
    // own record instead: the sha of the file, the source asset it was taken
    // from and that asset's sha, the owner's approval reference, and how it was
    // extracted. A record missing any of them is rejected like any other
    // incomplete asset — the owner path is narrower than the library path, not
    // wider.
    if (it.provenance === "owner_asset") {
      for (const k of ["sha256", "extraction"]) if (!it[k]) problems.push(`${it.file}: owner asset without ${k}`);
      if (!it.source_ref || !it.source_ref.file || !it.source_ref.sha256)
        problems.push(`${it.file}: owner asset without a source asset and its sha`);
      if (!it.approval_ref || !it.approval_ref.owner || !it.approval_ref.date || !it.approval_ref.message)
        problems.push(`${it.file}: owner asset without the owner's approval reference`);
      continue;
    }
    for (const k of ["source", "license", "license_url", "license_file", "downloaded_at"]) {
      if (!it[k]) problems.push(`${it.file}: ${k} missing`);
    }
    if (!it.asset_url && !it.download_url) problems.push(`${it.file}: no download url`);
    if (!it.source_page) problems.push(`${it.file}: no source page`);
    if (it.provenance === "exception_old_file" && (!it.exception || !it.exception.approval_ref || !it.exception.reason))
      problems.push(`${it.file}: exception without approval reference or reason`);
    if (!it.license_file || !fs.existsSync(path.join(dir, it.license_file))) problems.push(`${it.file}: licence record file missing`);
    if (it.commercial_use !== true || it.monetized_youtube !== true) problems.push(`${it.file}: licence does not clear monetised YouTube use`);
  }
  return { total: man.items.length, problems, libraries: man.source_libraries };
}

// deterministic pick: same event + same index always gives the same file
export function pickSfx(event, index = 0, systemDir) {
  const { map } = loadLibrary(systemDir);
  const e = map.events[event] || map.events.transition;
  return e.files[index % e.files.length];
}

// plan cues for one block: every element and title gets a sound, tied to its time
export function planBlock(block, systemDir, levelDb = -26) {
  const cues = [];
  const events = [];
  for (const t of block.titles || []) events.push({ at: t.in, event: t.gold ? "reveal" : "transition", ref: `title:${t.text}` });
  for (const el of block.elements || []) events.push({ at: el.in, event: el.svg || "transition", ref: `element:${el.svg}` });
  events.sort((a, b) => a.at - b.at);
  events.forEach((e, i) => {
    const file = pickSfx(e.event, i, systemDir);
    cues.push({ at: +e.at.toFixed(3), file, event: e.event, ref: e.ref, level_db: levelDb, track: "sfx" });
  });
  return cues;
}
