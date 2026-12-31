/* asset_registry_tests — no input that is available may vanish from the census.
 *
 *   node bin/asset_registry_tests.mjs
 *
 * The seven cases the owner named: files in different folders, attachments, random
 * names, duplicates, unknown types, an unreachable source, and the reload. Each one
 * asserts a state that would be wrong if the registry matched on names or places.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { importSource, mergeInto, completeness, saveRegistry, loadRegistry, kindOf, sha256File } from "../engine/asset_registry.js";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };

const root = fs.mkdtempSync(path.join(os.tmpdir(), "registry-"));
const mk = (dir, name, body) => { fs.mkdirSync(dir, { recursive: true }); const p = path.join(dir, name); fs.writeFileSync(p, body); return p; };

/* 1. the same content in two different folders is one asset with two paths */
const a1 = mk(path.join(root, "downloads"), "clip.mp4", "SAME-BYTES");
const a2 = mk(path.join(root, "project", "public"), "copy.mp4", "SAME-BYTES");
/* 2. a file with a random name and an attachment-shaped name */
const a3 = mk(path.join(root, "downloads"), "x7f2a91c0.bin", "RANDOM-NAME");
const a4 = mk(path.join(root, "attachments"), "video-deadbeef.mp4", "ATTACHMENT");
/* 3. an unknown type is indexed, not dropped */
const a5 = mk(path.join(root, "downloads"), "mystery.zzz", "UNKNOWN-TYPE");

let reg = mergeInto({ entries: {}, sources: [] }, importSource({ id: "downloads", path: path.join(root, "downloads") }));
reg = mergeInto(reg, importSource({ id: "project", path: path.join(root, "project") }));
reg = mergeInto(reg, importSource({ id: "attachments", path: path.join(root, "attachments") }));

check("same content in two folders is one entry", Object.keys(reg.entries).length === 4, String(Object.keys(reg.entries).length));
const dup = Object.values(reg.entries).find((e) => e.sha256 === sha256File(a1));
check("the duplicate keeps both paths", dup && dup.paths.length === 2, JSON.stringify(dup && dup.paths));
check("the duplicate keeps both names", dup && dup.names.length === 2, JSON.stringify(dup && dup.names));

const randomEntry = Object.values(reg.entries).find((e) => e.sha256 === sha256File(a3));
check("a randomly named file is indexed by its content", Boolean(randomEntry), "missing");
check("an attachment-shaped name is indexed too", Object.values(reg.entries).some((e) => e.sha256 === sha256File(a4)));
const unknown = Object.values(reg.entries).find((e) => e.sha256 === sha256File(a5));
check("an unknown file type is indexed, not dropped", Boolean(unknown) && unknown.kind === "unknown", unknown && unknown.kind);
check("kindOf reads the extension, not the name's meaning", kindOf("a.MP4") === "video" && kindOf("notes") === "unknown");

/* 4. an unreachable source is UNIMPORTED with a reason, never absent */
const gone = importSource({ id: "phone-attachments", path: path.join(root, "no-such-folder") });
check("an unreachable source is UNIMPORTED", gone.status === "UNIMPORTED", gone.status);
check("and it carries a reason", Boolean(gone.reason) && /not reachable/.test(gone.reason), gone.reason);
reg = mergeInto(reg, gone);
const rep0 = completeness(reg);
check("the report lists the unimported source", rep0.unimportered_sources.length === 1, JSON.stringify(rep0.unimportered_sources));

/* 5. a source declared unavailable with a reason is UNIMPORTED, not an unknown asset */
const decl = importSource({ id: "telegram", kind: "unavailable", why: "no telegram connector in this environment" });
check("a declared-unavailable source keeps its own reason", decl.status === "UNIMPORTED" && /telegram connector/.test(decl.reason), decl.reason);

/* 6. used / unused / rejected are counted from a usage map, by sha */
const usedSha = sha256File(a1);
const rejectedSha = sha256File(a5);
const rep = completeness(reg, { usedShas: new Set([usedSha]), rejected: new Map([[rejectedSha, "unknown provenance"]]) });
check("used counts the content, not the path", rep.used === 1, String(rep.used));
check("rejected carries its reason", rep.rejected === 1 && rep.rows.find((r) => r.sha256 === rejectedSha).reason === "unknown provenance");
check("every entry lands in exactly one state", rep.used + rep.unused + rep.unverified + rep.rejected === rep.indexed,
  `${rep.used}+${rep.unused}+${rep.unverified}+${rep.rejected} vs ${rep.indexed}`);
check("the duplicate is reported", rep.duplicate === 1, String(rep.duplicate));

/* 7. the registry survives a reload: the file on disk is the source of truth */
const file = path.join(root, "data", "asset_registry.json");
saveRegistry(file, reg);
const back = loadRegistry(file);
check("the reloaded registry has the same entries", Object.keys(back.entries).length === Object.keys(reg.entries).length);
check("the reloaded registry keeps the unimported source", completeness(back).unimportered_sources.length === 1);

fs.rmSync(root, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
