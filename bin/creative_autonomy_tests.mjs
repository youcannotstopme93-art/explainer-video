#!/usr/bin/env node
/* creative_autonomy_tests — BASIRA_CREATIVE_AUTONOMY, both ways.
 *
 * The rule says the titles own white and gold, every element type carries its own
 * identity, and no single template covers the whole episode. A rule that has never
 * refused anything is unproven, so this runs the constitution's own check against
 * a clean episode and against two that break it.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS } from "./constitution_v2.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const ok = (n, c, e = "") => { if (c) { pass++; console.log(`PASS  ${n}`); } else { fail++; console.log(`FAIL  ${n} ${e}`); } };

const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "constitution.json"), "utf8"));
const rule = doc.rules.find((r) => r.id === "BASIRA_CREATIVE_AUTONOMY");
ok("the constitution carries the rule", Boolean(rule) && rule.type === "mandatory", rule ? rule.type : "(missing)");
ok("the rule names the titles' palette, the per-type identity and the no-template clause",
  Boolean(rule) && /الأبيض والدهبي/.test(rule.text) && /هوية/.test(rule.text) && /قالب واحد/.test(rule.text), rule && rule.text.slice(0, 80));
ok("the rule is wired to a check that exists", Boolean(rule) && typeof CHECKS[rule.check] === "function", rule && rule.check);

const ep = (blocks) => ({ blocks });
const el = (id, shapes, extra = {}) => ({ id, type: "illustration", data: Object.assign({ viewBox: [400, 300], shapes }, extra) });

/* 1 · clean: each element paints its own ink and declares its own identity */
{
  const e = ep([{ id: "b01", elements: [el("a", [{ kind: "text", text: "x", fill: "#D2691E" }], { palette: "ember" })] }]);
  const r = await CHECKS[rule.check]({ ep: e, rule, systemDir: ROOT, epDir: ROOT });
  ok("an element with its own ink passes", r.result === "MEASURED", JSON.stringify(r));
}

/* 2 · negative: an element painting in the titles' gold */
{
  const e = ep([{ id: "b01", elements: [el("a", [{ kind: "text", text: "نار", fill: "gold" }])] }]);
  const r = await CHECKS[rule.check]({ ep: e, rule, systemDir: ROOT, epDir: ROOT });
  ok("an element painted in the titles' gold is refused", r.result === "FAIL" && /gold/.test(r.detail), JSON.stringify(r));
}

/* 3 · negative: an element painting in the titles' white */
{
  const e = ep([{ id: "b02", elements: [el("a", [{ kind: "text", text: "x", fill: "#FAF7EF" }])] }]);
  const r = await CHECKS[rule.check]({ ep: e, rule, systemDir: ROOT, epDir: ROOT });
  ok("an element painted in the titles' white is refused", r.result === "FAIL" && /#faf7ef/.test(r.detail), JSON.stringify(r));
}

/* 4 · negative: one identity for every element is one template */
{
  const same = { palette: "one-template" };
  const e = ep([{ id: "b01", elements: [el("a", [{ kind: "text", fill: "#123" }], same), el("b", [{ kind: "text", fill: "#123" }], same), el("c", [{ kind: "text", fill: "#123" }], same)] }]);
  const r = await CHECKS[rule.check]({ ep: e, rule, systemDir: ROOT, epDir: ROOT });
  ok("every element declaring the same identity is refused", r.result === "FAIL" && /one template/.test(r.detail), JSON.stringify(r));
}

/* 5 · the real episode */
{
  const real = JSON.parse(fs.readFileSync(path.join(ROOT, "projects", "roanoke_v6", "episode.json"), "utf8"));
  const r = await CHECKS[rule.check]({ ep: real, rule, systemDir: ROOT, epDir: path.join(ROOT, "projects", "roanoke_v6") });
  ok("the real episode passes the rule", r.result === "MEASURED", JSON.stringify(r));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
