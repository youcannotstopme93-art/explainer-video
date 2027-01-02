#!/usr/bin/env node
/* A mandatory rule answers one of four things. Anything else is a defect. */
import { runGate, summarize, CHECKS } from "./constitution_v2.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };

/* the real check must answer a mandatory verdict, not a quality one */
const autonomy = await CHECKS.check_creative_autonomy({ ep: { blocks: [] } });
t("BASIRA_CREATIVE_AUTONOMY answers PASS on an empty episode", autonomy.result === "PASS", autonomy.result);

/* a rule that returns a quality verdict from a mandatory slot fails closed */
CHECKS.check_fake_measured = async () => ({ result: "MEASURED", detail: "not a mandatory verdict" });
const doc = { rules: [{ id: "FAKE_MEASURED", type: "mandatory", check: "check_fake_measured" }] };
const items = (await runGate(doc, { systemDir: process.cwd(), epDir: process.cwd(), outDir: "/tmp", ep: { blocks: [] }, rule: {} })).items;
const fake = items.find((i) => i.id === "FAKE_MEASURED");
t("a mandatory rule returning MEASURED fails closed", fake && fake.result === "FAIL", fake && fake.detail.slice(0, 90));
t("the refusal names the allowed values", fake && /allowed: PASS, FAIL, UNVERIFIED, EXEMPT_OWNER_APPROVED/.test(fake.detail), fake && fake.detail.slice(0, 120));

const s = summarize([{ id: "x", type: "mandatory", result: "banana", detail: "" }]);
t("an unknown value is a defect in the summary too", s.decision === "FAIL", s.decision);
delete CHECKS.check_fake_measured;

process.exit(fails ? 1 : 0);
