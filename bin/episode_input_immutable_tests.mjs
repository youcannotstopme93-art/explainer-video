#!/usr/bin/env node
/* episode.json is an input; a run never writes over it. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { persistEpisode } from "../engine/episode_persist.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const mk = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "imm-")); return { epDir: path.join(d, "p"), outDir: path.join(d, "p", "out") }; };

{ const { epDir, outDir } = mk();
  const r = persistEpisode({ id: "x" }, { epDir, outDir });
  t("a project with no episode gets one", r.wrote === "input" && fs.existsSync(path.join(epDir, "episode.json")));
}
{ const { epDir, outDir } = mk();
  const ep = { id: "x", blocks: [{ id: "b01" }] };
  fs.mkdirSync(epDir, { recursive: true });
  fs.writeFileSync(path.join(epDir, "episode.json"), JSON.stringify(ep, null, 1));
  const r = persistEpisode(ep, { epDir, outDir });
  t("an unchanged episode is not rewritten", r.wrote === "nothing" && r.changed === false, r.wrote);
}
{ const { epDir, outDir } = mk();
  const ep = { id: "x", blocks: [{ id: "b01", title: "approved words" }] };
  fs.mkdirSync(epDir, { recursive: true });
  const before = JSON.stringify(ep, null, 1);
  fs.writeFileSync(path.join(epDir, "episode.json"), before);
  const r = persistEpisode({ ...ep, blocks: [{ id: "b01", title: "approved words", frames: [0, 45] }] }, { epDir, outDir, reason: "frames" });
  t("a changed episode goes to out/, not over the input", r.wrote === "derived", r.wrote);
  t("the input is byte-identical afterwards", fs.readFileSync(path.join(epDir, "episode.json"), "utf8") === before);
  t("the derived copy carries the new state", JSON.parse(fs.readFileSync(r.path, "utf8")).blocks[0].frames.length === 2);
}
process.exit(fails ? 1 : 0);
