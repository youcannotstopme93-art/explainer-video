#!/usr/bin/env node
/* The generated-clip pool belongs to the episode, never to the machine. */
import fs from "node:fs";
import path from "node:path";
import { CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const root = process.cwd();

/* a project that declares no pool is not judged on another project's folder */
let r = await CHECKS.check_generated_video_accounted({ ep: { blocks: [] }, epDir: path.join(root, "projects", "_cleanroom"), systemDir: root });
t("no declaration means no pool", r.result === "UNVERIFIED" && /declares no generatedVideoSourceDirs/.test(r.detail), `${r.result}: ${String(r.detail).slice(0, 90)}`);

/* the machine-wide default is not consulted */
const src = fs.readFileSync(path.join(root, "bin", "constitution_v2.mjs"), "utf8");
t("the check does not read config.json's sourceVideoDirs", !/machine\.sourceVideoDirs/.test(src));

/* Roanoke declares its own, and gets a real answer */
const ep = JSON.parse(fs.readFileSync(path.join(root, "projects", "roanoke_v6", "episode.json"), "utf8"));
t("roanoke declares its own pool", Array.isArray(ep.generatedVideoSourceDirs) && ep.generatedVideoSourceDirs.length > 0, JSON.stringify(ep.generatedVideoSourceDirs));
r = await CHECKS.check_generated_video_accounted({ ep, epDir: path.join(root, "projects", "roanoke_v6"), systemDir: root });
t("roanoke is still accounted for", r.result !== undefined && !/declares no generatedVideoSourceDirs/.test(String(r.detail)), `${r.result}`);

process.exit(fails ? 1 : 0);
