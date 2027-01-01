#!/usr/bin/env node
/* protocol_boot — prove the rules load in a fresh process, and say which file they came from.
 *
 *   node bin/protocol_boot.mjs [--root DIR] [--json]
 *
 * This is the session-start check. scripts/install.sh runs it, so an environment that
 * cannot load the protocol fails its own environment check. It resolves the repository
 * from its own path, not from the current directory, so it behaves the same in any
 * fresh shell.
 *
 * It exits 1 — with one line naming the reason — when the canonical file is missing,
 * a pointer is missing or stale, or a rule id is absent from what a session loads.
 * It proves the loader path and the content binding. It does not prove that an agent
 * obeyed the rules; that is what bin/protocol_audit.mjs is for.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CANONICAL, POINTERS, checkSync, readCanonical, ruleIds } from "./protocol_sync.mjs";

export function bootCheck(root) {
  const lines = [];
  let canonical;
  try { canonical = readCanonical(root); } catch (e) { return { result: "FAIL", lines: [`PROTOCOL_MISSING: ${CANONICAL}`], rules: [], pointers: [] }; }
  const rules = ruleIds(canonical.text);
  if (!rules.length) lines.push(`PROTOCOL_MISSING: no rule ids (OP-n) in ${CANONICAL}`);

  const sync = checkSync(root);
  for (const d of sync.drift) lines.push(`PROTOCOL_STALE: ${d.path} — ${d.reason}`);

  const loaded = [];
  for (const p of POINTERS) {
    const abs = path.join(root, p);
    if (!fs.existsSync(abs)) { lines.push(`PROTOCOL_MISSING: ${p}`); continue; }
    const text = fs.readFileSync(abs, "utf8");
    const missing = rules.filter((r) => !text.includes(`## ${r} — `));
    for (const r of missing) lines.push(`PROTOCOL_RULE_MISSING: ${p} lacks ${r}`);
    if (!missing.length && !sync.drift.some((d) => d.path === p)) loaded.push(p);
  }
  const result = lines.length ? "FAIL" : "PASS";
  if (result === "PASS") {
    lines.push(`PROTOCOL_LOADED rules=${rules.length} [${rules.join(",")}] source=${CANONICAL} sha256=${canonical.sha256}`);
    lines.push(`PROTOCOL_POINTERS loaded=${loaded.length}/${POINTERS.length} [${loaded.join(",")}]`);
    lines.push("PROTOCOL_AUDIT reports are checked with: node bin/protocol_audit.mjs <claims.json>");
  }
  return { result, lines, rules, pointers: loaded, sha256: canonical.sha256 };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const rootArg = (args.find((a) => a.startsWith("--root=")) || "").split("=")[1];
  const root = path.resolve(rootArg || path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  const r = bootCheck(root);
  if (args.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else for (const l of r.lines) console.log(l);
  if (r.result !== "PASS") console.log(`protocol_boot: FAIL — ${r.lines.length} problem(s)`);
  process.exit(r.result === "PASS" ? 0 : 1);
}
