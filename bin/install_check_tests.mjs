/* install_check_tests — every requirement install.sh claims to check is checked,
 * and a missing one is noticed when it is the only thing missing.
 *
 *   node bin/install_check_tests.mjs
 *
 * scripts/install.sh is run in a sandbox: a copy of the script and the probe, a
 * config.json, dummy constitution/registry files, and a PATH that holds nothing but
 * the stubs this test writes. One requirement is then removed — or made too old, or
 * given an ffmpeg without libx264, or a playwright-core with no browser — and the
 * script must name that requirement and exit 1. A test that only proved the success
 * path would have passed on the old script that checked neither libx264 nor
 * Playwright, which is exactly the defect this file exists to keep closed.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { probePlaywright } from "./env_probe.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, "..");
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

function writeStub(dir, name, body) {
  const p = path.join(dir, name);
  fs.writeFileSync(p, "#!/bin/sh\n" + body, { mode: 0o755 });
  return p;
}

/* A sandbox root: script + probe + config + a PATH with only these stubs.
   opts.node: "real" | "old" | false · opts.ffmpeg: "x264" | "no-x264" | false
   opts.python3: "new" | "old" | false · opts.playwright: "ok" | false
   opts.chromium: true | false · opts.constitution / opts.registry: true | false */
function sandbox(opts = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "install-check-"));
  for (const d of ["scripts", "bin", "config", "registry", "binpath"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.copyFileSync(path.join(REPO, "scripts/install.sh"), path.join(root, "scripts/install.sh"));
  fs.copyFileSync(path.join(REPO, "bin/env_probe.mjs"), path.join(root, "bin/env_probe.mjs"));
  for (const f of ["bin/protocol_boot.mjs", "bin/protocol_sync.mjs", "docs/OPERATING_PROTOCOL.md", "AGENTS.md", "CLAUDE.md", ".cursor/rules/operating-protocol.mdc"]) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.copyFileSync(path.join(REPO, f), path.join(root, f));
  }
  if (opts.constitution !== false) fs.writeFileSync(path.join(root, "config/constitution.json"), "{}\n");
  if (opts.registry !== false) fs.writeFileSync(path.join(root, "registry/ASSET_REGISTRY.json"), "{}\n");
  if (opts.protocol === false) fs.rmSync(path.join(root, "AGENTS.md"));

  const binpath = path.join(root, "binpath");
  if (opts.node !== false) {
    if (opts.node === "old") {
      writeStub(binpath, "node", `case "$1" in\n  -p) echo 18.19.0 ;;\n  -e) exit 1 ;;\n  *) echo v18.19.0 ;;\nesac\nexit 0\n`);
    } else {
      fs.symlinkSync(process.execPath, path.join(binpath, "node"));
    }
  }
  if (opts.ffmpeg !== false) {
    const encoders = opts.ffmpeg === "no-x264" ? " V....D libvpx               libvpx VP8" : " V....D libx264              libx264 H.264";
    writeStub(binpath, "ffmpeg", `if [ "$1" = "-hide_banner" ]; then\n  echo "Encoders:"\n  echo "${encoders}"\n  exit 0\nfi\nexit 0\n`);
  }
  if (opts.ffprobe !== false) writeStub(binpath, "ffprobe", "echo ffprobe version 6.0\nexit 0\n");
  if (opts.python3 !== false) {
    const gate = opts.python3 === "old" ? 1 : 0;
    writeStub(binpath, "python3", `if [ "$1" = "-c" ]; then\n  case "$2" in\n    *sys.exit*) exit ${gate} ;;\n    *) ${opts.python3 === "old" ? "echo 3.7.9" : "echo 3.10.12"} ;;\n  esac\nfi\nexit 0\n`);
  }

  const pwBase = path.join(root, "node_modules");
  fs.mkdirSync(pwBase, { recursive: true });
  if (opts.playwright !== false) {
    const pkg = path.join(pwBase, "playwright-core");
    fs.mkdirSync(pkg);
    fs.writeFileSync(path.join(pkg, "package.json"), JSON.stringify({ name: "playwright-core", version: "1.99.0", main: "index.js" }));
    const exe = path.join(pkg, "chromium");
    fs.writeFileSync(path.join(pkg, "index.js"), `module.exports = { chromium: { executablePath: () => ${JSON.stringify(exe)} } };\n`);
    if (opts.chromium !== false) fs.writeFileSync(exe, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  }
  fs.writeFileSync(path.join(root, "config.json"), JSON.stringify({ playwrightPath: pwBase, chromePath: "" }, null, 1));
  return { root, binpath };
}

function run(sb) {
  const r = spawnSync("/bin/sh", [path.join(sb.root, "scripts/install.sh")], {
    cwd: os.tmpdir(),
    encoding: "utf8",
    env: { PATH: sb.binpath, HOME: os.tmpdir() },
  });
  return { code: r.status, out: `${r.stdout || ""}${r.stderr || ""}` };
}
const missingLines = (out) => out.split("\n").filter((l) => l.startsWith("MISSING ")).map((l) => l.split(" ")[1]);

/* the success path: all eight requirements present */
const good = sandbox({});
const goodRun = run(good);
check("all nine requirements present → exit 0", goodRun.code === 0, `exit ${goodRun.code}: ${missingLines(goodRun.out).join(",")}`);
check("and the count is printed", /CHECKED 9\/9 requirements/.test(goodRun.out), goodRun.out.trim().split("\n").slice(-2)[0]);
check("and it says the run only checked, it did not install", /nothing was installed, downloaded or changed/.test(goodRun.out));
check("and every requirement has its own status line", (goodRun.out.match(/^ok      /gm) || []).length === 9, String((goodRun.out.match(/^ok      /gm) || []).length));
for (const name of ["node", "ffmpeg", "ffprobe", "libx264", "python3", "playwright", "constitution", "registry", "protocol"]) {
  check(`the success output names ${name}`, new RegExp(`^ok      ${name} — `, "m").test(goodRun.out));
}

/* one requirement removed at a time: it must be the one named, and nothing else */
const ALL = ["node", "ffmpeg", "ffprobe", "libx264", "python3", "playwright", "constitution", "registry", "protocol"];
const dependsOn = { node: ["playwright", "protocol"], ffmpeg: ["libx264"] };
const cases = [
  ["node missing", { node: false }, "node"],
  ["node too old", { node: "old" }, "node"],
  ["ffmpeg missing", { ffmpeg: false }, "ffmpeg"],
  ["ffmpeg without libx264", { ffmpeg: "no-x264" }, "libx264"],
  ["ffprobe missing", { ffprobe: false }, "ffprobe"],
  ["python3 missing", { python3: false }, "python3"],
  ["python3 too old", { python3: "old" }, "python3"],
  ["playwright-core missing", { playwright: false }, "playwright"],
  ["playwright-core present, no chromium", { chromium: false }, "playwright"],
  ["constitution missing", { constitution: false }, "constitution"],
  ["registry missing", { registry: false }, "registry"],
  ["protocol pointer missing", { protocol: false }, "protocol"],
];
for (const [name, opts, target] of cases) {
  const r = run(sandbox(opts));
  const missing = missingLines(r.out);
  const stillOk = ALL.filter((n) => n !== target && !(dependsOn[target] || []).includes(n));
  check(`${name} → exit 1`, r.code === 1, `exit ${r.code}`);
  check(`${name} → named as MISSING ${target}`, missing.includes(target), missing.join(",") || "nothing reported");
  const collateral = stillOk.filter((n) => missing.includes(n));
  check(`${name} → the other requirements are still reported present`, collateral.length === 0, `also reported missing: ${collateral.join(",")}`);
}

/* the messages say what is wrong, not just that something is */
const oldNode = run(sandbox({ node: "old" }));
check("an old node says the version and the requirement", /MISSING node — v18\.19\.0 is older than 22/.test(oldNode.out), oldNode.out.split("\n").find((l) => l.startsWith("MISSING node")));
const noX264 = run(sandbox({ ffmpeg: "no-x264" }));
check("an ffmpeg without libx264 says the film cannot be encoded", /MISSING libx264 — ffmpeg has no libx264 encoder, so the film cannot be encoded/.test(noX264.out), noX264.out.split("\n").find((l) => l.startsWith("MISSING libx264")));
const noChrome = run(sandbox({ chromium: false }));
check("a playwright-core with no browser says no chromium binary", /MISSING playwright — .*no chromium binary/.test(noChrome.out), noChrome.out.split("\n").find((l) => l.startsWith("MISSING playwright")));

/* a configured chromePath that exists is accepted, exactly as engine/browser.mjs does */
const sbChrome = sandbox({ chromium: false });
const fakeChrome = path.join(sbChrome.root, "chrome");
fs.writeFileSync(fakeChrome, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
const prevChrome = process.env.CHROME_PATH;
process.env.CHROME_PATH = fakeChrome;
const probeConfigured = probePlaywright(sbChrome.root);
if (prevChrome === undefined) delete process.env.CHROME_PATH; else process.env.CHROME_PATH = prevChrome;
check("a configured CHROME_PATH is accepted when it exists", probeConfigured.ok === true && /configured chromePath/.test(probeConfigured.detail), probeConfigured.detail);
check("and the probe names the reason when it does not", (() => {
  process.env.CHROME_PATH = path.join(sbChrome.root, "not-there");
  const r = probePlaywright(sbChrome.root);
  if (prevChrome === undefined) delete process.env.CHROME_PATH; else process.env.CHROME_PATH = prevChrome;
  return r.ok === false && /does not exist or is not executable/.test(r.detail);
})());

/* the script checks; it does not install, and it does not touch the tree */
const script = fs.readFileSync(path.join(REPO, "scripts/install.sh"), "utf8");
for (const banned of ["npm", "pip", "pip3", "apt-get", "brew", "curl", "wget", "git clone"]) {
  check(`install.sh does not run ${banned}`, !new RegExp(`(^|[;&|(\\s])${banned.replace("-", "\\-")}(\\s|$)`, "m").test(script));
}
const before = {};
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile()) before[p] = sha(p); } };
walk(good.root);
run(good);
const after = {};
for (const p of Object.keys(before)) after[p] = sha(p);
check("running the check leaves every file in the tree unchanged", Object.keys(after).length === Object.keys(before).length && Object.keys(before).every((p) => before[p] === after[p]), "a file changed");

/* README and the script cannot drift apart: each names the same requirements */
const readme = fs.readFileSync(path.join(REPO, "README.md"), "utf8");
const reqSection = (readme.match(/## Requirements([\s\S]*?)## /) || [, ""])[1];
const requirements = { node: /Node 22/, ffmpeg: /ffmpeg/, ffprobe: /ffprobe/, libx264: /libx264/, "playwright chromium": /Playwright Chromium/, "python 3": /Python 3/ };
const probeSrc = fs.readFileSync(path.join(REPO, "bin/env_probe.mjs"), "utf8");
for (const [name, re] of Object.entries(requirements)) {
  check(`README § Requirements lists ${name}`, re.test(reqSection), "not in the Requirements section");
  const haystack = `${script}\n${probeSrc}`;
  const checked = name === "playwright chromium" ? /playwright/.test(script) && /chromium/.test(probeSrc)
    : name === "python 3" ? /python3/.test(script)
      : name === "libx264" ? /libx264/.test(script)
        : new RegExp(name.replace(/\s+/g, "")).test(script) || new RegExp(name).test(script);
  check(`install.sh actually checks ${name}`, checked, "not checked by the script");
}

console.log(`\ninstall_check_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
