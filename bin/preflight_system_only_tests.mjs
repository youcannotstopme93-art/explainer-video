#!/usr/bin/env node
/* The package is the system, never an episode. */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const root = process.cwd();
const src = fs.readFileSync(path.join(root, "bin", "preflight.mjs"), "utf8");
const list = [...src.matchAll(/^\s{2}"([^"]+)",$/gm)].map((m) => m[1]);

t("the package requires no project inside it", !list.some((f) => f.startsWith("projects/")), list.filter((f) => f.startsWith("projects/")).join(", "));
t("the package still requires the engine and the assets it reads", list.includes("engine/block.html") && list.includes("assets/logo130.png") && list.includes("config/constitution.json"), `${list.length} required file(s)`);
const missing = list.filter((f) => !fs.existsSync(path.join(root, f)));
t("every required file is on disk", missing.length === 0, missing.join(", "));

const r = spawnSync("node", ["bin/preflight.mjs"], { cwd: root, encoding: "utf8" });
t("preflight passes on this tree", r.status === 0, (r.stdout || "").trim().split("\n").slice(-1)[0]);

process.exit(fails ? 1 : 0);
