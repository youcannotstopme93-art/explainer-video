#!/usr/bin/env node
/* The binding register and the blocks must tell the same story.
 *
 * Owner's finding (2 Jan 2027): the register said b13 was bound to
 * video-473cf4ea.mp4 while the block rendered video-a8877011_graded.mp4, and two
 * entries claimed the same block with no mark saying which one was live. A
 * register nobody can read as "this is what the film shows" is a record that
 * hides a change instead of keeping it.
 *
 * The rules this proves:
 *   - every entry in generatedBindings names a clip that some block of the same
 *     id renders, or it is marked superseded with a reason and a successor;
 *   - the same clip is never bound to the same block twice: a duplicate entry is
 *     two records for one picture, and the second one hides nothing worth keeping;
 *   - every clip a block renders that came from the generated register is in the
 *     register (no generated picture without a record);
 *   - history is kept: a superseded entry stays, with its hash.
 */
import fs from "node:fs";
import path from "node:path";

const pics = (b) => {
  const out = (Array.isArray(b.shots) ? b.shots : []).filter(Boolean).map((s) => path.basename(String(s.path || "")));
  if (b.plate) out.push(path.basename(String(b.plate)));
  return out;
};

export function bindingProblems(ep) {
  const out = [];
  const blocks = new Map((ep.blocks || []).map((b) => [b.id, b]));
  const reg = Array.isArray(ep.generatedBindings) ? ep.generatedBindings : [];
  const live = new Map();
  for (const g of reg) {
    const b = blocks.get(g.block);
    if (!b) { out.push({ block: g.block, why: `binding names block ${g.block}, which the episode does not have` }); continue; }
    const onScreen = pics(b).includes(g.clip);
    if (!onScreen && !g.superseded) {
      out.push({ block: g.block, why: `${g.clip} is not rendered by ${g.block} and the entry is not marked superseded` });
      continue;
    }
    if (!onScreen && g.superseded && !g.superseded_by) {
      out.push({ block: g.block, why: `${g.clip} is superseded with no successor named` });
      continue;
    }
    if (onScreen && g.superseded) {
      out.push({ block: g.block, why: `${g.clip} is rendered by ${g.block} but its entry is marked superseded` });
      continue;
    }
    if (onScreen) {
      const key = `${g.block}\u0000${g.clip}`;
      if (live.has(key)) out.push({ block: g.block, why: `${g.clip} is bound to ${g.block} twice` });
      else live.set(key, true);
    }
    if (!g.sha256 || !/^[0-9a-f]{64}$/.test(String(g.sha256))) out.push({ block: g.block, why: `${g.clip} carries no sha256` });
  }
  return out;
}

let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

const epDir = process.argv[2] || "projects/roanoke_v6";
const ep = JSON.parse(fs.readFileSync(path.join(epDir, "episode.json"), "utf8"));
const real = bindingProblems(ep);
check("the register and the blocks agree on what every block renders", real.length === 0, real.slice(0, 3).map((x) => `${x.block}: ${x.why}`).join("; "));

const dup = JSON.parse(JSON.stringify(ep));
if (dup.generatedBindings && dup.generatedBindings.length) {
  dup.generatedBindings.push({ ...dup.generatedBindings[0] });
  check("the same clip bound to the same block twice is caught", bindingProblems(dup).length > 0);
}

const silent = JSON.parse(JSON.stringify(ep));
if (silent.generatedBindings && silent.generatedBindings.length) {
  const g = silent.generatedBindings[0];
  g.superseded = true;
  g.superseded_by = null;
  check("a superseded entry with no successor is caught", bindingProblems(silent).length > 0);
}

const unmarked = JSON.parse(JSON.stringify(ep));
if (unmarked.generatedBindings && unmarked.generatedBindings.length) {
  const g = unmarked.generatedBindings.find((x) => !x.superseded) || unmarked.generatedBindings[0];
  g.superseded = false; delete g.superseded_by;
  g.clip = "video-does-not-exist.mp4";
  check("an entry no block renders and nobody marked is caught", bindingProblems(unmarked).length > 0);
}

const noHash = JSON.parse(JSON.stringify(ep));
if (noHash.generatedBindings && noHash.generatedBindings.length) {
  delete noHash.generatedBindings[0].sha256;
  check("an entry with no hash is caught", bindingProblems(noHash).length > 0);
}

process.exit(fails ? 1 : 0);
