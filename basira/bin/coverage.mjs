#!/usr/bin/env node
// Regenerate docs/COVERAGE.md from an episode's last build_log.json.
// The table is derived from the file the gate actually wrote, never typed by hand.
import fs from "node:fs";
import path from "node:path";
const epDir = path.resolve(process.argv[2] || ".");
const logFile = path.join(epDir, "out", "build_log.json");
const log = JSON.parse(fs.readFileSync(logFile, "utf8"));
const g = log.gate;
if (!g || !g.items) { console.error("no gate result in", logFile); process.exit(2); }
const c = g.counts;
const rows = g.items.map((it, i) => `| ${i + 1} | \`${it.id}\` | ${it.type} | ${it.result} | ${(it.detail || "").replace(/\|/g, "\\|")} |`);
const unv = g.items.filter((x) => x.result === "UNVERIFIED");
const fails = g.items.filter((x) => x.result === "FAIL");
const exempt = g.items.filter((x) => x.result === "EXEMPT_OWNER_APPROVED");
const cons = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "config", "constitution.json"), "utf8"));
const byId = new Map(cons.rules.map((r) => [r.id, r]));
const sysAdded = g.items.filter((it) => (byId.get(it.id) || {}).origin === "system_addition");
const ownerInstr = g.items.filter((it) => (byId.get(it.id) || {}).origin === "owner_instruction");
const ownerFile = g.items.filter((it) => (byId.get(it.id) || {}).origin === "owner_file");
const originBlock = `
## أصل كل قاعدة

- من ملف صاحب القناة: ${ownerFile.length}
- بتعليم مباشر منه أثناء الشغل: ${ownerInstr.length}
- **قواعد أضافها النظام مش صاحب القناة: ${sysAdded.length}**

${sysAdded.length ? sysAdded.map((it) => `- \`${it.id}\` — ${(byId.get(it.id) || {}).origin_reason || ""} (${(byId.get(it.id) || {}).origin_date || ""})`).join("\n") : "_لا يوجد._"}
`;
const out = `# تغطية قواعد الدستور

مولَّد آليًا من \`${path.relative(process.cwd(), logFile)}\` بـ \`node bin/coverage.mjs <episodeDir>\`.
متحررش يدويًا: أي تعديل يدوي بيتلغي في أول تشغيل.
${originBlock}

- الحلقة: \`${log.episode}\`
- الملف المفحوص: \`${g.film}\`${log.output ? ` — \`${log.output.sha256}\` — ${log.output.bytes} بايت` : ""}
- ملف الدستور: \`${g.constitution_file}\` — بصمة \`${g.constitution_sha256}\`
- القرار: **${g.decision}**
- العدد: إلزامية ${c.mandatory} (PASS ${c.mandatory_pass} · FAIL ${c.mandatory_fail} · UNVERIFIED ${c.mandatory_unverified} · EXEMPT ${c.mandatory_exempt ?? 0}) · جودة ${c.quality} · مراجعة بشرية ${c.human}

## الجدول الكامل

| # | القاعدة | النوع | النتيجة | التفصيل |
|---|---------|------|--------|---------|
${rows.join("\n")}

## UNVERIFIED (${unv.length}) — بسبب البيانات مش الكود

${unv.length ? unv.map((x) => `- \`${x.id}\` — ${x.detail}`).join("\n") : "- لا شيء"}

## EXEMPT_OWNER_APPROVED (${exempt.length}) — موافقة صاحب القناة، مش PASS

${exempt.length ? exempt.map((x) => `- \`${x.id}\` — ${x.detail}`).join("\n") : "- لا شيء"}

## FAIL (${fails.length})

${fails.length ? fails.map((x) => `- \`${x.id}\` — ${x.detail}`).join("\n") : "- لا شيء"}
`;
fs.writeFileSync(path.join("docs", "COVERAGE.md"), out);
console.log("wrote docs/COVERAGE.md —", g.decision, `${c.mandatory_pass}/${c.mandatory} mandatory PASS`);
