#!/usr/bin/env node
/* The logo is looked for in the film's content, never under the end card. */
import fs from "node:fs";
import path from "node:path";

let fails = 0;
const t = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const src = fs.readFileSync(path.join(process.cwd(), "bin", "constitution_v2.mjs"), "utf8");
t("the sample window excludes the end card", /const content = Math\.max\(0\.5, dur - card\)/.test(src));
t("the samples are taken inside the content window", /const times = \[content \* 0\.1, content \* 0\.5, content \* 0\.9\]/.test(src));
t("a film shorter than its card still has a window", /Math\.max\(0\.5, dur - card\)/.test(src));

/* the arithmetic, as the check does it */
const card = 3, dur = 11, content = Math.max(0.5, dur - card);
const times = [content * 0.1, content * 0.5, content * 0.9].map((x) => +Math.min(x, content - 0.2).toFixed(2));
t("an 11 s film with a 3 s card is sampled at 8 s or earlier", times.every((x) => x <= content), times.join(", "));
t("the old sample at 90% of the whole film was inside the card", +(dur * 0.9).toFixed(2) > content, `${(dur * 0.9).toFixed(2)}s vs content end ${content}s`);

process.exit(fails ? 1 : 0);
