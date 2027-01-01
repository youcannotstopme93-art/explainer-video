/* plate_source_tests — one source for a block's picture.
 * Positive and negative on synthetic episodes; the real episode is audited too.
 */
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import crypto from "node:crypto";
import { resolvePlate, auditPlates, assertPlates, plateIdsFor } from "../engine/plate_source.mjs";
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "plate-src-"));
let pass=0, fail=0;
const ok=(n,c,d="")=>{ if(c){pass++;console.log(`PASS ${n}`);} else {fail++;console.log(`FAIL ${n}${d?" — "+d:""}`);} };
const sha=p=>crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const caught=f=>{try{f();return null;}catch(e){return e;}};
const dir=path.join(ROOT,"ep"); fs.mkdirSync(dir,{recursive:true});
const f1=path.join(dir,"a.mp4"); fs.writeFileSync(f1,"PICTURE-A");
const mk=(extra={})=>({ blocks:[{ id:"b01", plateMaterial:"b01_plate", plate:"a.mp4", ...extra }],
  materials:[{ id:"b01_plate", path:"a.mp4", sha256:sha(f1), ...(extra.material||{}) }] });
const call=(ep)=>resolvePlate(ep.blocks[0], ep, dir, { fsImpl: fs, pathImpl: path });

ok("1 a declared material with matching bytes resolves", call(mk())?.id==="b01_plate");
{ const ep=mk(); ep.blocks[0].plateMaterial=undefined;
  const e=caught(()=>call(ep)); ok("2 no declared material -> PLATE_NOT_DECLARED", e&&e.code==="PLATE_NOT_DECLARED", e&&e.code); }
{ const ep=mk(); ep.blocks[0].plateMaterial="nope";
  const e=caught(()=>call(ep)); ok("3 unknown material id -> PLATE_MATERIAL_UNKNOWN", e&&e.code==="PLATE_MATERIAL_UNKNOWN", e&&e.code); }
{ const ep=mk(); ep.materials.push({ id:"b01_plate_generated", path:"a.mp4", sha256:sha(f1) });
  const e=caught(()=>call(ep)); ok("4 two ids claiming one block -> PLATE_MULTIPLE_RECORDS", e&&e.code==="PLATE_MULTIPLE_RECORDS", e&&e.code); }
{ const ep=mk({ material:{ sha256:"0".repeat(64) } });
  const e=caught(()=>call(ep)); ok("5 file bytes differ from the record -> PLATE_SHA_MISMATCH", e&&e.code==="PLATE_SHA_MISMATCH", e&&e.code); }
{ const ep=mk(); ep.materials[0].path="missing.mp4";
  const e=caught(()=>call(ep)); ok("6 record names a file that is not on disk -> PLATE_MATERIAL_MISSING", e&&e.code==="PLATE_MATERIAL_MISSING", e&&e.code); }
{ const ep=mk(); ep.blocks[0].plate="other.mp4";
  const e=caught(()=>call(ep)); ok("7 derived path disagrees with the record -> PLATE_PATH_DISAGREES", e&&e.code==="PLATE_PATH_DISAGREES", e&&e.code); }
{ const ep=mk(); ep.materials[0].superseded=true; ep.materials[0].superseded_by="b01_plate";
  const e=caught(()=>call(ep)); ok("8 a superseded record is refused", e&&e.code==="PLATE_MATERIAL_SUPERSEDED", e&&e.code); }
{ const ep=mk(); ep.blocks[0].shots=[{ material:"a.mp4" }]; ep.blocks[0].plate="b01.mp4";
  const r=caught(()=>call(ep)); ok("9 a shot-built plate is proven by its shots, not its name", r===null, r&&r.code); }
{ const ep=mk(); const a=auditPlates(ep,dir,{fsImpl:fs,pathImpl:path}); ok("10 audit passes a clean episode", a.ok && a.okCount===1);
  const e=caught(()=>assertPlates(ep,dir,{fsImpl:fs,pathImpl:path})); ok("10 assertPlates passes", e===null, e&&e.code); }
{ const ep=mk(); ep.blocks[0].plateMaterial="nope";
  const e=caught(()=>assertPlates(ep,dir,{fsImpl:fs,pathImpl:path})); ok("11 assertPlates throws PLATE_AUDIT_FAILED", e&&e.code==="PLATE_AUDIT_FAILED", e&&e.code); }
{ const repo=path.resolve(new URL("..",import.meta.url).pathname);
  const ep=JSON.parse(fs.readFileSync(path.join(repo,"projects/roanoke_v6/episode.json"),"utf8"));
  const a=auditPlates(ep,path.join(repo,"projects/roanoke_v6"),{fsImpl:fs,pathImpl:path});
  console.log(`   12 real episode: ${a.okCount}/${a.total} blocks prove their picture`);
  ok("12 every block of the real episode proves its picture", a.ok, a.bad.map(b=>b.block+":"+b.code).join(", "));
  ok("12 no block has two material ids", ep.blocks.every(b=>plateIdsFor(ep,b.id).length<=1)); }
fs.rmSync(ROOT,{recursive:true,force:true});
console.log(`\nplate_source_tests: ${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
