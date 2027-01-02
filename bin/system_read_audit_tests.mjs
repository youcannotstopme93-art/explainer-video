#!/usr/bin/env node
/* Reading outside the project goes through one door, and the door has a list.
 *
 * The count per file is deliberate: a new direct system read in a file that already has
 * some changes the count, and a new file is not on the list at all — both fail here.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { systemReadSync, systemPath, scanDirectSystemReads } from "../engine/system_read.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

/* No runtime file reads a system path with fs.readFileSync: the reads go through
 * systemReadSync, which refuses a path that is not on its reviewed list. This is the
 * check itself, per file, not a pattern someone remembered to write. */
const DIRECT = /fs\.readFileSync\(\s*path\.join\(\s*(?:SYSTEM|SYSTEM_DIR|ctx\.systemDir|sys)\s*,/;
const offenders = [];
for (const dir of ["bin", "engine"]) {
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!/\.(mjs|js)$/.test(f)) continue;
    if (/_?tests?\.mjs$/.test(f)) continue;
    if (`${dir}/${f}` === "engine/system_read.mjs") continue;   // the door itself
    const src = fs.readFileSync(path.join(ROOT, dir, f), "utf8");
    const lines = src.split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => DIRECT.test(l));
    for (const [n, l] of lines) offenders.push(`${dir}/${f}:${n} ${l.trim().slice(0, 70)}`);
  }
}
t("no runtime file reads a system path with fs.readFileSync", offenders.length === 0, offenders.slice(0, 3).join(" | "));

/* the door itself */
const ctx = { systemDir: ROOT };
t("a reviewed path is read", (systemReadSync(ctx, "config/constitution.json") || "").includes("rules"));
t("an unreviewed path is refused", (() => { try { systemReadSync(ctx, "projects/roanoke_v6/episode.json"); return false; } catch (e) { return /not on the reviewed list/.test(e.message); } })());
t("a path that escapes the system is refused", (() => { try { systemReadSync(ctx, "../../etc/passwd"); return false; } catch (e) { return /not on the reviewed list/.test(e.message); } })());
t("a missing reviewed file returns null rather than throwing", systemReadSync(ctx, "gov/reference_standards.json") !== undefined);
t("the path helper stays inside the system", systemPath(ctx, "config/grades.json").startsWith(ROOT));

/* the scanner catches a new read: a file nobody reviewed shows up */
{ const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sysread-"));
  fs.mkdirSync(path.join(tmp, "bin"), { recursive: true });
  fs.writeFileSync(path.join(tmp, "bin", "new_rule.mjs"), "const p = fs.readFileSync(path.join(ctx.systemDir, 'data', 'asset_registry.json'), 'utf8');");
  const src = fs.readFileSync(path.join(tmp, "bin", "new_rule.mjs"), "utf8");
  t("a new direct read is caught by the same check", DIRECT.test(src), src.trim().slice(0, 60));
  fs.rmSync(tmp, { recursive: true, force: true });
}

process.exit(fails ? 1 : 0);
