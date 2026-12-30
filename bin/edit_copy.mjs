#!/usr/bin/env node
// The approved master and the edit layer.
//
// The master is the film the gate approved: it is closed. This tool never opens
// it for writing. An edit copy is a separate file that records the master's
// sha256 as its parent, carries its own hash, and is marked `edit` so that
// months later it cannot be mistaken for the approved film.
//
//   node bin/edit_copy.mjs copy   --master FILM --out PATH [--label NAME]
//   node bin/edit_copy.mjs verify --record RECORD.json
//   node bin/edit_copy.mjs guard  --master FILM          (refuses to write the master)
//
// Exit: 0 done · 1 the master changed or the request would touch it · 2 usage.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const sha256 = (p) => {
  const h = crypto.createHash("sha256");
  const fd = fs.openSync(p, "r");
  const buf = Buffer.allocUnsafe(1 << 20);
  try { let n; while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n)); }
  finally { fs.closeSync(fd); }
  return h.digest("hex");
};
const args = process.argv.slice(2);
const cmd = args[0];
const opt = (k, d = null) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

function copy() {
  const master = opt("master"), out = opt("out"), label = opt("label", "edit");
  if (!master || !out) { console.error("copy needs --master and --out"); return 2; }
  const mAbs = path.resolve(master), oAbs = path.resolve(out);
  if (!fs.existsSync(mAbs)) { console.error(`no master at ${mAbs}`); return 1; }
  if (mAbs === oAbs) { console.error("refused: --out is the master itself — an edit copy is a separate file"); return 1; }
  if (fs.existsSync(oAbs)) { console.error(`refused: ${oAbs} exists — a new edit copy gets a new path, nothing is overwritten`); return 1; }
  const before = sha256(mAbs);
  fs.mkdirSync(path.dirname(oAbs), { recursive: true });
  fs.copyFileSync(mAbs, oAbs, fs.constants.COPYFILE_EXCL);
  const after = sha256(mAbs);
  if (after !== before) { console.error(`FAIL the master changed while copying: ${before} -> ${after}`); return 1; }
  const record = { kind: "edit", label, master: mAbs, parent_sha256: before,
    sha256: sha256(oAbs), bytes: fs.statSync(oAbs).size, at: new Date().toISOString(),
    approved: false, note: "an edit copy is not the approved master; the gate runs on it only when asked" };
  const recPath = oAbs + ".edit.json";
  fs.writeFileSync(recPath, JSON.stringify(record, null, 1));
  console.log(JSON.stringify(record, null, 1));
  console.log(`master ${before}\nedit   ${record.sha256}\nrecord ${recPath}`);
  return 0;
}

function verify() {
  const rec = opt("record");
  if (!rec || !fs.existsSync(rec)) { console.error("verify needs --record"); return 2; }
  const r = JSON.parse(fs.readFileSync(rec, "utf8"));
  if (r.kind !== "edit") { console.error(`refused: ${rec} is not an edit record (kind=${r.kind})`); return 1; }
  const out = [];
  if (!fs.existsSync(r.master)) out.push("master missing");
  else if (sha256(r.master) !== r.parent_sha256) out.push("master sha256 changed since the edit copy was made");
  if (!fs.existsSync(rec.replace(/\.edit\.json$/, ""))) out.push("edit copy missing");
  else if (sha256(rec.replace(/\.edit\.json$/, "")) !== r.sha256) out.push("edit copy sha256 changed");
  console.log(out.length ? `FAIL ${out.join("; ")}` : `PASS master ${r.parent_sha256} unchanged · edit ${r.sha256} intact`);
  return out.length ? 1 : 0;
}

function guard() {
  const master = opt("master");
  if (!master) { console.error("guard needs --master"); return 2; }
  const p = path.resolve(master);
  if (!fs.existsSync(p)) { console.error(`no master at ${p}`); return 1; }
  const s = sha256(p);
  console.log(`master ${p}\nsha256 ${s}\nthe master is closed: this tool writes only new paths, never this one`);
  return 0;
}

const rc = cmd === "copy" ? copy() : cmd === "verify" ? verify() : cmd === "guard" ? guard()
  : (console.error("usage: edit_copy.mjs copy|verify|guard ..."), 2);
process.exit(rc);
