#!/usr/bin/env node
/* A chunk's key covers what the picture is made of, and only that block. */
import { blockInputKey, chunkPlan } from "../engine/chunk_key.mjs";

let fails = 0;
const t = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const base = () => ({
  block: { id: "b01", seconds: 8, titles: [{ text: "مرحبا بالعالم", in: 0.6, out: 3.4 }, { text: "عالم جديد", in: 4.2, out: 6 }], elements: [] },
  chunkSeconds: 10, settingsFingerprint: "3a6359333e50f985", codeDigest: "c".repeat(64), plateSha: "p".repeat(64),
});
const key = (mut) => { const a = base(); mut && mut(a); return blockInputKey(a); };

const k0 = key();
t("the same inputs give the same key", k0 === key());
t("a title's text changes the key", k0 !== key((a) => { a.block.titles[1].text = "تاني"; }));
t("a title's timing changes the key", k0 !== key((a) => { a.block.titles[0].out = 3.9; }));
t("an element changes the key", k0 !== key((a) => { a.block.elements.push({ type: "map" }); }));
t("the plate changes the key", k0 !== key((a) => { a.plateSha = "q".repeat(64); }));
t("a settings change changes the key", k0 !== key((a) => { a.settingsFingerprint = "other"; }));
t("a code change changes the key", k0 !== key((a) => { a.codeDigest = "d".repeat(64); }));
t("a change in another block does not change this block's key", k0 === key((a) => { a.otherBlock = { id: "b02", titles: [{ text: "x" }] }; }));

t("no stored key rebuilds once", chunkPlan({ currentKey: k0, storedKey: null, chunkCount: 3 }).rebuild);
t("a changed key rebuilds", chunkPlan({ currentKey: k0, storedKey: "0".repeat(64), chunkCount: 3 }).rebuild);
t("a matching key with chunks does not rebuild", !chunkPlan({ currentKey: k0, storedKey: k0, chunkCount: 3 }).rebuild);
t("a matching key with no chunks rebuilds", chunkPlan({ currentKey: k0, storedKey: k0, chunkCount: 0 }).rebuild);

process.exit(fails ? 1 : 0);
