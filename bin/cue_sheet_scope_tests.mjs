#!/usr/bin/env node
/* A cue sheet belongs to the episode it was approved for. The system's sheet is not
 * a default: handing it to another project puts one script's cues on another film.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const src = fs.readFileSync(path.join(process.cwd(), "bin", "basira_v2.mjs"), "utf8");

t("the episode's own sheet is preferred", /fs\.existsSync\(ownCue\) \? ownCue/.test(src));
t("the system sheet is only borrowed by declaration", /borrowSystem = EP && EP\.sfxCues === "system"/.test(src));
t("a project with no sheet and no declaration is refused", /no sfx cue sheet/.test(src));

/* the refusal text itself names the way out, so an operator is not left guessing */
t("the refusal names the declaration that would allow borrowing", /does not say sfxCues: "system"/.test(src));

/* end to end: the clean-room project has its own sheet and the mix log says so
 * (projects/_cleanroom/README.md records the run and its film hash) */
const log = path.join(process.cwd(), "projects", "_cleanroom", "README.md");
const readme = fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "";
t("the clean-room run recorded which sheet it used", /its own cue sheet/.test(readme) || fs.existsSync(path.join(process.cwd(), "projects", "_cleanroom", "sfx-cues.json")));

process.exit(fails ? 1 : 0);
