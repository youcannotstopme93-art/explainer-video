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

/* The critical path real_test.sh owns is not a duplicate of the test files: it is
 * the only place the python selftests, the asset chain, the edit-copy guard and
 * the film evidence tool are exercised at all. Running the files without it left
 * fifteen critical steps unrun behind a green exit code, so the one command runs
 * it too, as one step with its own exit code. */
const rt = spawnSync("bash", ["real_test.sh"], { cwd: ROOT, encoding: "utf8", timeout: 600000 });
const rtOut = `${rt.stdout || ""}${rt.stderr || ""}`;
rows.push({ kind: "integration", name: "real_test.sh", code: rt.status === null ? "TIMEOUT" : rt.status, last: String(rt.stdout || "").trim().split("\n").filter(Boolean).slice(-1)[0] || String(rt.stderr || "").slice(-160) });
/* A step that did not run is not a step that passed: every SKIPPED line becomes a
 * BLOCKED row with the reason the script itself printed. */
for (const line of rtOut.split("\n")) {
  const m = /^SKIPPED\s+(\S+):\s*(.*)$/.exec(line.trim());
  if (m) rows.push({ kind: "integration", name: m[1], code: "BLOCKED", last: m[2] || "skipped without a reason" });
}

const cardsDir = path.join(ROOT, "assets/fixed/cards");
const cards = fs.existsSync(cardsDir) ? fs.readdirSync(cardsDir).filter((f) => f.endsWith(".mp4")).sort() : [];
const git = (a) => spawnSync("git", a, { cwd: ROOT, encoding: "utf8" }).stdout.trim();
const head = git(["rev-parse", "HEAD"]);
const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
const dirty = git(["status", "--porcelain"]);

const blocked = rows.filter((r) => r.code === "BLOCKED");
const failed = rows.filter((r) => r.code !== 0 && r.code !== "BLOCKED");
const md = [];
md.push("# Check report", "");
md.push(`- generated: ${new Date().toISOString()}`);
md.push(`- repo: ${ROOT}`);
md.push(`- branch: ${branch} · HEAD: ${head}`);
md.push(`- working tree: ${dirty ? `${dirty.split("\n").length} changed path(s)` : "clean"}`);
md.push(`- episode: ${epDir}`);
md.push(`- checks: ${rows.length - failed.length - blocked.length} passed, ${failed.length} failed, ${blocked.length} blocked`, "");
md.push("## Every check", "", "| check | kind | exit | last line |", "| --- | --- | --- | --- |");
for (const r of rows) md.push(`| ${r.name} | ${r.kind} | ${r.code} | ${String(r.last).replace(/\|/g, "\\|").slice(0, 200)} |`);
md.push("", `## Fixed assets on disk (${cards.length})`, "", "| file | sha256 | bytes |", "| --- | --- | --- |");
for (const c of cards) { const p = path.join(cardsDir, c); md.push(`| ${c} | ${sha(p)} | ${fs.statSync(p).size} |`); }
md.push("", "## git status", "", "```", dirty || "(clean)", "```");
md.push("");
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, md.join("\n"));
console.log(`checks: ${rows.length - failed.length - blocked.length} passed, ${failed.length} failed, ${blocked.length} blocked`);
for (const f of failed) console.log(`  FAIL ${f.name} (exit ${f.code}) — ${String(f.last).slice(0, 160)}`);
for (const b of blocked) console.log(`  BLOCKED ${b.name} — ${String(b.last).slice(0, 160)}`);
console.log(`report: ${path.relative(ROOT, reportPath)}`);
/* blocked is not green: a step that could not run leaves the build unproven */
process.exit(failed.length || blocked.length ? 1 : 0);
