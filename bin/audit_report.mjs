#!/usr/bin/env node
/* Regenerate the audit report and the project inventory from the working tree,
 * and state on every page which branch and commit produced them. A report that
 * does not name its own HEAD is a claim, not evidence.
 *
 *   node bin/audit_report.mjs
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const git = (a) => spawnSync("git", a, { cwd: ROOT, encoding: "utf8" }).stdout.trim();
const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
const head = git(["rev-parse", "HEAD"]);
const dirty = git(["status", "--porcelain"]);
const files = git(["ls-files"]).split("\n").filter(Boolean);
const sha = (p) => { try { return crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, p))).digest("hex"); } catch { return null; } };
const at = new Date().toISOString();
const CMD = "node bin/audit_report.mjs";

const byExt = {};
for (const f of files) { const e = path.extname(f).toLowerCase() || "(none)"; byExt[e] = (byExt[e] || 0) + 1; }
const fixed = files.filter((f) => f.startsWith("assets/fixed/"));
const cards = files.filter((f) => /^assets\/fixed\/cards\/.*\.mp4$/.test(f));
const inputs = fs.existsSync(path.join(ROOT, "projects/roanoke_v6/inputs.manifest.json"))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, "projects/roanoke_v6/inputs.manifest.json"), "utf8")).inputs : [];

const md = [];
md.push("# Audit report", "");
md.push(`- branch: \`${branch}\``);
md.push(`- HEAD: \`${head}\``);
md.push(`- generated: ${at}`);
md.push(`- command: \`${CMD}\``);
md.push(`- working tree: ${dirty ? `${dirty.split("\n").length} changed path(s)` : "clean"}`);
md.push(`- tracked files: ${files.length}`, "");
md.push("## Assets in custody", "", `- fixed assets: ${fixed.length}`, `- closer cards: ${cards.length}`, "");
md.push("| closer card | sha256 | bytes |", "| --- | --- | --- |");
for (const c of cards.sort()) md.push(`| ${path.basename(c)} | ${sha(c)} | ${fs.statSync(path.join(ROOT, c)).size} |`);
md.push("", `## Episode inputs (${inputs.length})`, "", "| path | bytes | sha256 |", "| --- | --- | --- |");
for (const i of inputs) md.push(`| projects/roanoke_v6/${i.path} | ${i.bytes} | ${i.sha256} |`);
md.push("", "## Files by type", "", "| ext | count |", "| --- | --- |");
for (const [e, n] of Object.entries(byExt).sort((a, b) => b[1] - a[1])) md.push(`| ${e} | ${n} |`);
md.push("", "## git status", "", "```", dirty || "(clean)", "```", "");
fs.writeFileSync(path.join(ROOT, "AUDIT_REPORT.md"), md.join("\n"));

const inv = {
  generated: at, command: CMD, branch, head,
  working_tree: dirty || "clean",
  tracked_files: files.length, by_type: byExt,
  closer_cards: cards.sort().map((c) => ({ file: path.basename(c), path: c, bytes: fs.statSync(path.join(ROOT, c)).size, sha256: sha(c) })),
  episode_inputs: inputs.map((i) => ({ path: `projects/roanoke_v6/${i.path}`, bytes: i.bytes, sha256: i.sha256, source: i.source })),
};
fs.writeFileSync(path.join(ROOT, "PROJECT_INVENTORY.json"), JSON.stringify(inv, null, 2) + "\n");
console.log(`audit report + inventory regenerated at ${branch} ${head.slice(0, 12)} — ${files.length} files, ${cards.length} cards, ${inputs.length} inputs`);
