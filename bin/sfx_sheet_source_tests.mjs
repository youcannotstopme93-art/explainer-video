#!/usr/bin/env node
/* One sheet, one comparison: SFX_SOURCED and the mix read the same file. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const root = process.cwd();

const src = fs.readFileSync(path.join(root, "bin", "constitution_v2.mjs"), "utf8");
t("the rule compares the episode's own sheet, not the system's", /const approved = borrow \? systemSheet : mine/.test(src));
t("borrowing needs the declaration", /const borrow = ctx\.ep && ctx\.ep\.sfxCues === "system"/.test(src));

/* a project with its own sheet is judged against that sheet */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sfx-"));
fs.mkdirSync(path.join(dir, "out"));
const cues = [{ block: "c01", file: "click_01.mp3", at: 1.0, level_db: -24, kind: "click", reason: "fixture" }];
fs.writeFileSync(path.join(dir, "sfx-cues.json"), JSON.stringify(cues));
fs.writeFileSync(path.join(dir, "out", "sfx-cues.json"), JSON.stringify(cues));
fs.writeFileSync(path.join(dir, "episode.json"), JSON.stringify({ id: "x", blocks: [{ id: "c01", titles: [{ text: "a", in: 0, out: 2 }] }] }));
const ctx = { systemDir: root, epDir: dir, outDir: path.join(dir, "out"), ep: JSON.parse(fs.readFileSync(path.join(dir, "episode.json"), "utf8")) };
let r = await CHECKS.check_sfx_sourced(ctx);
t("a project with its own sheet is not told to use the system's", !/not the approved sheet/.test(String(r.detail)), `${r.result}: ${String(r.detail).slice(0, 80)}`);

/* a declared hash that does not match is caught */
const ep2 = { ...ctx.ep, sfxCuesSha256: "0".repeat(64) };
r = await CHECKS.check_sfx_sourced({ ...ctx, ep: ep2 });
t("a sheet that is not the one the episode records is caught", r.result === "FAIL" && /records/.test(String(r.detail)), String(r.detail).slice(0, 90));

fs.rmSync(dir, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
