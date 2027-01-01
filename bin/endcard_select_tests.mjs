#!/usr/bin/env node
/* The twenty closers are the channel's fixed assets: a run chooses one by subject
 * and orientation, with no path named and nothing re-uploaded (owner, 1 Jan 2027).
 * A subject the channel does not have is a declared refusal, never a silent pick. */
import fs from "node:fs";
import path from "node:path";
import { selectChannelEndCard, resolveEndCard } from "../engine/endcard.mjs";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const reg = JSON.parse(fs.readFileSync(path.join(root, "registry/ASSET_REGISTRY_v2.8.json"), "utf8"));
let pass = 0, fail = 0;
const ok = (n, c, d = "") => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}${d ? " — " + d : ""}`); } };

const wide = selectChannelEndCard({ subject: "world.skyline", orientation: "wide", registry: reg });
ok("a wide subject resolves to its card", wide.ok && wide.filename === "basira_h_04_world_skyline_wide-8ef7699c.mp4", JSON.stringify(wide).slice(0, 140));
ok("a vertical subject resolves to the vertical card, not the wide one",
  (() => { const v = selectChannelEndCard({ subject: "world.skyline", orientation: "vertical", registry: reg }); return v.ok && /_vertical-/.test(v.filename); })());
ok("subject spelling does not matter (dots, spaces, case)",
  (() => { const v = selectChannelEndCard({ subject: "Secrets Fog", orientation: "vertical", registry: reg }); return v.ok && v.filename === "basira_v_01_secrets_fog_vertical-e2748f25.mp4"; })());
const unknown = selectChannelEndCard({ subject: "ocean", orientation: "wide", registry: reg });
ok("an unknown subject is refused, with the known subjects named",
  !unknown.ok && unknown.code === "ENDCARD_NO_SUBJECT_MATCH" && (unknown.known_subjects || []).length === 10, JSON.stringify(unknown).slice(0, 160));
ok("no subject at all is refused", selectChannelEndCard({ orientation: "wide", registry: reg }).code === "ENDCARD_NO_SUBJECT");
ok("a bad orientation is refused", selectChannelEndCard({ subject: "world.skyline", orientation: "square", registry: reg }).code === "ENDCARD_NO_ORIENTATION");
ok("a declared endCard still wins over the automatic choice",
  resolveEndCard({ endCard: "cards/mine.mp4", subject: "world.skyline", __registry: reg }) === "cards/mine.mp4");
let threw = null;
try { resolveEndCard({ subject: "ocean", orientation: "wide", __registry: reg }); } catch (e) { threw = e; }
ok("the production resolver refuses an unknown subject instead of picking one", threw && threw.code === "ENDCARD_NO_SUBJECT_MATCH");
ok("the twenty authoritative cards cover ten subjects in both orientations",
  new Set(reg.assets.filter((a) => a.authoritative === true).map((a) => a.filename)).size === 20);

console.log(fail ? `\n${fail} test(s) failed` : `\nENDCARD SELECT TESTS PASS: ${pass}/${pass} — the card follows the subject, and an unknown subject is refused`);
process.exit(fail ? 1 : 0);
