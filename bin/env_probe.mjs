#!/usr/bin/env node
/* env_probe — what this machine actually has, in one line.
 *
 *   node bin/env_probe.mjs playwright [--root DIR]
 *
 * Prints "OK <detail>" or "MISSING <detail>" and exits 0/1. scripts/install.sh reads
 * that line, so the environment check and the renderer cannot disagree about what
 * "Playwright Chromium" means: this reads the same two settings engine/browser.mjs
 * reads — PLAYWRIGHT_PATH (env) over config.json playwrightPath, and CHROME_PATH (env)
 * or config.json chromePath for the binary, falling back to Playwright's own Chromium
 * exactly as browser.mjs does when the configured path does not exist.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const isExecutable = (p) => {
  try { fs.accessSync(p, fs.constants.X_OK); return fs.statSync(p).isFile(); } catch { return false; }
};

export function probePlaywright(root) {
  const cfgFile = path.join(root, "config.json");
  let cfg = {};
  if (fs.existsSync(cfgFile)) {
    try { cfg = JSON.parse(fs.readFileSync(cfgFile, "utf8")); } catch { return { ok: false, detail: `config.json is not valid JSON (${cfgFile})` }; }
  }
  const base = process.env.PLAYWRIGHT_PATH || cfg.playwrightPath;
  if (!base) return { ok: false, detail: "playwrightPath is not configured (set it in config.json or PLAYWRIGHT_PATH)" };

  let chromium, version = "unknown";
  try {
    const req = createRequire(path.join(base, "noop.js"));
    const mod = req("playwright-core");
    chromium = mod.chromium;
    try { version = req("playwright-core/package.json").version; } catch { /* version is a detail, not a requirement */ }
  } catch (e) {
    return { ok: false, detail: `playwright-core is not resolvable from ${base} (${e.code || String(e.message).split("\n")[0]})` };
  }
  if (!chromium || typeof chromium.executablePath !== "function") return { ok: false, detail: `playwright-core ${version} from ${base} has no chromium launcher` };

  const configured = process.env.CHROME_PATH || cfg.chromePath;
  if (configured && isExecutable(configured)) return { ok: true, detail: `playwright-core ${version} · chromium ${configured} (configured chromePath)` };

  let bundled = "";
  try { bundled = chromium.executablePath(); } catch { /* not installed */ }
  if (bundled && isExecutable(bundled)) return { ok: true, detail: `playwright-core ${version} · chromium ${bundled} (playwright's own)` };

  const why = configured ? `${configured} does not exist or is not executable` : "chromePath is not set";
  return { ok: false, detail: `playwright-core ${version} is present but there is no chromium binary: ${why}, and playwright's own chromium is not installed` };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const what = args.find((a) => !a.startsWith("--"));
  const rootArg = (args.find((a) => a.startsWith("--root=")) || "").split("=")[1];
  const root = path.resolve(rootArg || path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  if (what !== "playwright") { console.log(`MISSING probe — unknown probe ${JSON.stringify(what ?? null)} (known: playwright)`); process.exit(2); }
  const r = probePlaywright(root);
  console.log(`${r.ok ? "OK" : "MISSING"} ${r.detail}`);
  process.exit(r.ok ? 0 : 1);
}
