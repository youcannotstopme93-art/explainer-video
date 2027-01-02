#!/usr/bin/env node
/* A machine without a browser is BLOCKED, not broken: one sentence and the exact command. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { browserProblem } from "./produce.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const mk = (cfg) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "browser-")); fs.writeFileSync(path.join(d, "config.json"), JSON.stringify(cfg)); return d; };

{ const d = mk({ playwrightPath: "/nope/playwright", chromePath: "/nope/chrome" });
  const p = browserProblem(d);
  t("a missing playwrightPath is named", /playwrightPath/.test(p), String(p));
  fs.rmSync(d, { recursive: true, force: true }); }
{ const d = mk({ chromePath: "/nope/chrome" });
  const p = browserProblem(d);
  t("a missing chromePath is named", /chromePath/.test(p), String(p));
  fs.rmSync(d, { recursive: true, force: true }); }
{ const d = mk({});
  t("a config with no browser at all is named", /no playwrightPath and no chromePath/.test(browserProblem(d)), String(browserProblem(d)));
  fs.rmSync(d, { recursive: true, force: true }); }
{ const d = fs.mkdtempSync(path.join(os.tmpdir(), "browser-"));
  t("an unreadable config is named, not thrown", /could not be read/.test(browserProblem(d)), String(browserProblem(d)));
  fs.rmSync(d, { recursive: true, force: true }); }
{ const d = mk({ playwrightPath: d0(), chromePath: d0() });
  t("a browser that exists is not a problem", browserProblem(d) === null, String(browserProblem(d)));
  fs.rmSync(d, { recursive: true, force: true }); }
function d0() { return fs.mkdtempSync(path.join(os.tmpdir(), "exists-")); }

process.exit(fails ? 1 : 0);
