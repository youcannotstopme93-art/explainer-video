#!/usr/bin/env node
/* One command: run every check, then write a report.
 *
 *   node bin/check.mjs [--episode projects/roanoke_v6] [--report out/CHECK_REPORT.md]
 *
 * It runs every bin/*tests*.mjs and every guard, records each result with its exit
 * code and its own last line (the reason), the sha256 of every fixed asset, and the
 * git state. A failing check is never summarised away: it is listed with its reason
 * and the command exits non-zero. Nothing here renders or touches a master.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const epDir = opt("episode", "projects/roanoke_v6");
const reportPath = path.resolve(ROOT, opt("report", "out/CHECK_REPORT.md"));
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

const tests = fs.readdirSync(path.join(ROOT, "bin")).filter((f) => /tests\.mjs$/.test(f)).sort();
const guards = fs.existsSync(path.join(ROOT, "bin/guards"))
  ? fs.readdirSync(path.join(ROOT, "bin/guards")).filter((f) => f.endsWith(".mjs")).sort() : [];

const rows = [];
for (const t of tests) {
  const r = spawnSync("node", [path.join("bin", t)], { cwd: ROOT, encoding: "utf8", timeout: 240000 });
  const lines = String(r.stdout || "").trim().split("\n").filter(Boolean);
  rows.push({ kind: "test", name: t, code: r.status, last: lines.slice(-1)[0] || String(r.stderr || "").slice(-160) });
}
for (const g of guards) {
  const r = spawnSync("node", [path.join("bin/guards", g), ROOT], { cwd: ROOT, encoding: "utf8", timeout: 240000 });
  const lines = String(r.stdout || "").trim().split("\n").filter(Boolean);
  rows.push({ kind: "guard", name: g, code: r.status, last: lines.slice(-1)[0] || String(r.stderr || "").slice(-160) });
}

const cardsDir = path.join(ROOT, "assets/fixed/cards");
const cards = fs.existsSync(cardsDir) ? fs.readdirSync(cardsDir).filter((f) => f.endsWith(".mp4")).sort() : [];
const git = (a) => spawnSync("git", a, { cwd: ROOT, encoding: "utf8" }).stdout.trim();
const head = git(["rev-parse", "HEAD"]);
const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
const dirty = git(["status", "--porcelain"]);

const failed = rows.filter((r) => r.code !== 0);
const md = [];
md.push("# Check report", "");
md.push(`- generated: ${new Date().toISOString()}`);
md.push(`- repo: ${ROOT}`);
md.push(`- branch: ${branch} · HEAD: ${head}`);
md.push(`- working tree: ${dirty ? `${dirty.split("\n").length} changed path(s)` : "clean"}`);
md.push(`- episode: ${epDir}`);
md.push(`- checks: ${rows.length - failed.length} passed, ${failed.length} failed`, "");
md.push("## Every check", "", "| check | kind | exit | last line |", "| --- | --- | --- | --- |");
for (const r of rows) md.push(`| ${r.name} | ${r.kind} | ${r.code} | ${String(r.last).replace(/\|/g, "\\|").slice(0, 200)} |`);
md.push("", `## Fixed assets on disk (${cards.length})`, "", "| file | sha256 | bytes |", "| --- | --- | --- |");
for (const c of cards) { const p = path.join(cardsDir, c); md.push(`| ${c} | ${sha(p)} | ${fs.statSync(p).size} |`); }
md.push("", "## git status", "", "```", dirty || "(clean)", "```");
md.push("");
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, md.join("\n"));
console.log(`checks: ${rows.length - failed.length} passed, ${failed.length} failed`);
for (const f of failed) console.log(`  FAIL ${f.name} (exit ${f.code}) — ${String(f.last).slice(0, 160)}`);
console.log(`report: ${path.relative(ROOT, reportPath)}`);
process.exit(failed.length ? 1 : 0);
