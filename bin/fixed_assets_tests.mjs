/* The custody rule must refuse a receipt that is only a hash, and pass a store
 * that actually holds the files. Both halves, or it proves nothing. */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { fixedAssetsPersisted, STORE, MANIFEST, REGISTRY } from "./fixed_assets.mjs";

let fails = 0;
const check = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) fails++; };
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

/* 1 · the real repo today: the check must REFUSE, and name what is only a hash.
 * The two reference frames below are recorded received and have no file on disk
 * (the 20 closers were supplied on 1 Jan 2027 and are kept). The positive case is
 * the store built below, not the repo. */
{
  /* The two reference frames were recovered from the reference video in the repo
   * (frames 1150 and 350) and hash to the values the registry recorded, so the real
   * repo now holds every received asset. The refusal is still exercised, on the
   * synthetic stores below — a check that only ever passes proves nothing. */
  const r = fixedAssetsPersisted({ sys: root });
  check("the real repo holds every received asset", r.result === "PASS", r.detail.slice(0, 160));
}

/* 2 · a receipt with a hash and no file is refused */
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fixed_"));
  fs.mkdirSync(path.join(tmp, "registry"), { recursive: true });
  fs.mkdirSync(path.join(tmp, STORE), { recursive: true });
  const body = Buffer.from("not really a card");
  const h = sha(body);
  fs.writeFileSync(path.join(tmp, REGISTRY), JSON.stringify({ assets: [
    { id: "h01", sha256: h, local_sha256: h, in_custody: true } ] }));
  fs.writeFileSync(path.join(tmp, MANIFEST), JSON.stringify({ assets: [] }));
  const r = fixedAssetsPersisted({ sys: tmp });
  check("a received asset with only a hash is refused", r.result === "FAIL" && /exist only as a hash/.test(r.detail), r.detail);

  /* 3 · put the file in the store and the same registry passes */
  fs.writeFileSync(path.join(tmp, STORE, "h01.mp4"), body);
  fs.writeFileSync(path.join(tmp, MANIFEST), JSON.stringify({ assets: [{ id: "h01", file: "h01.mp4", sha256: h }] }));
  const r2 = fixedAssetsPersisted({ sys: tmp });
  check("the same receipt passes once the file is in the store", r2.result === "PASS", r2.detail);

  /* 4 · a file whose bytes changed is refused, even though it is present */
  fs.writeFileSync(path.join(tmp, STORE, "h01.mp4"), Buffer.from("different bytes"));
  const r3 = fixedAssetsPersisted({ sys: tmp });
  check("a store file whose hash no longer matches is refused", r3.result === "FAIL" && /disagrees with itself|not the manifest/.test(r3.detail), r3.detail);

  /* 5 · no store at all is refused, not UNVERIFIED */
  const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), "fixed2_"));
  fs.mkdirSync(path.join(tmp2, "registry"), { recursive: true });
  fs.writeFileSync(path.join(tmp2, REGISTRY), JSON.stringify({ assets: [{ id: "h01", sha256: h, local_sha256: h, in_custody: true }] }));
  const r4 = fixedAssetsPersisted({ sys: tmp2 });
  check("a missing store is a refusal", r4.result === "FAIL" && /no permanent store/.test(r4.detail), r4.detail);
}

/* 6 · the rule is NOT a constitutional rule: it is a project guard, and the
 * approved constitution stays at a fixed count (owner via main, 1 Jan 2027).
 * The count moved from 97/70 to 99/72 by two owner decisions of 1 Jan 2027:
 * TITLE_GAP (f1cd5bd) and WORDS_ALIGNMENT_COMPLETE (9e37e39), and to 100/73 by
 * BASIRA_CREATIVE_AUTONOMY (owner, 2 Jan 2027). The pin names every rule that
 * moved it, so a rule added without a name here still fails. */
{
  const cons = JSON.parse(fs.readFileSync(path.join(root, "config/constitution.json"), "utf8"));
  const rules = cons.rules || [];
  check("the approved constitution stays at 100 rules", rules.length === 100, String(rules.length));
  check("and 73 of them mandatory", rules.filter((r) => r.type === "mandatory").length === 73,
    String(rules.filter((r) => r.type === "mandatory").length));
  check("FIXED_ASSETS_PERSISTED is not one of them", !rules.some((r) => r.id === "FIXED_ASSETS_PERSISTED"));
  const guardFile = path.join(root, "bin/guards/fixed_assets_persist.mjs");
  check("the guard exists as its own module", fs.existsSync(guardFile));
  const g = await import("./guards/fixed_assets_persist.mjs");
  check("the guard says in code that it is not a constitutional rule", g.NOT_A_CONSTITUTION_RULE === true);
  const r5 = g.runGuard({ sys: root });
  check("the guard passes the real repo and names no missing asset", r5.result === "PASS" && r5.lines.length === 0, r5.lines.join(" | ") || r5.detail.slice(0, 120));
  const tmpMissing = fs.mkdtempSync(path.join(os.tmpdir(), "guardmiss_"));
  fs.mkdirSync(path.join(tmpMissing, "registry"), { recursive: true });
  fs.mkdirSync(path.join(tmpMissing, STORE), { recursive: true });
  fs.writeFileSync(path.join(tmpMissing, REGISTRY), JSON.stringify({ assets: [{ id: "zz", sha256: "ab".repeat(32), in_custody: true, filename: "zz.mp4" }] }));
  fs.writeFileSync(path.join(tmpMissing, MANIFEST), JSON.stringify({ assets: [] }));
  const r6 = g.runGuard({ sys: tmpMissing });
  check("the guard still refuses a repo that is missing an asset, by name", r6.result === "FAIL"
    && r6.lines.some((l) => /^MISSING_ASSET: zz \(zz\.mp4\)$/.test(l)), r6.lines.join(" | "));
}

process.exit(fails ? 1 : 0);
