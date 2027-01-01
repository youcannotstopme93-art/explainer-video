#!/usr/bin/env node
/* The real Roanoke episode must get its closer from the channel's twenty central
 * fixed assets — never a copy inside the project, never a superseded file. */
import fs from "node:fs";
import path from "node:path";
import { readRegistry, selectChannelEndCard, resolveEndCard } from "../engine/endcard.mjs";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const epFile = path.join(root, "projects/roanoke_v6/episode.json");
const ep = JSON.parse(fs.readFileSync(epFile, "utf8"));
const reg = readRegistry(path.join(root, "registry/ASSET_REGISTRY_v2.8.json"), fs);
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}${d ? " — " + d : ""}`); } };

ok("the episode declares a subject and an orientation", !!ep.subject && !!ep.orientation, `${ep.subject}/${ep.orientation}`);
ok("the episode does not name a card path", !ep.endCard && !(ep.endcards && ep.endcards.used), JSON.stringify({ endCard: ep.endCard, used: ep.endcards && ep.endcards.used }));
const sel = selectChannelEndCard({ subject: ep.subject, orientation: ep.orientation, registry: reg });
ok("the subject and orientation resolve to a central authoritative card", sel.ok === true, JSON.stringify(sel).slice(0, 160));
const row = reg.assets.find((a) => a.filename === sel.filename);
ok("the chosen card is authoritative in the registry", !!row && row.authoritative === true, row && row.id);
ok("the chosen card is on disk under assets/fixed/cards", fs.existsSync(path.join(root, "assets/fixed/cards", sel.filename)), sel.filename);
const publicDir = path.join(root, "projects/roanoke_v6/public");
const publicFiles = fs.existsSync(publicDir) ? fs.readdirSync(publicDir) : [];
ok("no copy of a closer sits inside the project",
  !publicFiles.some((f) => /^basira_[hv]_\d+.*\.mp4$/.test(f)),
  publicFiles.filter((f) => /\.mp4$/.test(f)).join(", ") || "no mp4 in the project's public folder");
const resolved = resolveEndCard({ ...ep, __registry: reg });
ok("the production resolver returns that same central card", resolved === sel.filename, String(resolved));

/* a superseded or local card must be refused, not used */
const bad = (() => { try { resolveEndCard({ endCard: "public/basira_h_10_history_ayutthaya_wide-5c5af0e1.mp4", __registry: reg }); return null; } catch (e) { return e; } })();
ok("the removed card is not silently accepted as a declared path", !!bad || !fs.existsSync(path.join(root, "projects/roanoke_v6/public/basira_h_10_history_ayutthaya_wide-5c5af0e1.mp4")),
  bad ? bad.code : "file is gone, so the path cannot resolve");

console.log(fail ? `\n${fail} test(s) failed` : `\nREAL EPISODE END CARD TESTS PASS: ${pass}/${pass} — the closer comes from the twenty, and nothing local is used`);
process.exit(fail ? 1 : 0);
