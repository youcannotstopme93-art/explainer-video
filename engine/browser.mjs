/* Basira engine — headless Chromium launcher.
 * playwright-core is resolved from config.playwrightPath so the system can be
 * unpacked anywhere; CHROME_PATH overrides the browser binary. */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

export async function launch({ playwrightPath, chromePath }) {
  // the environment wins over config.json: a machine-local path in a committed
  // file must not stop the system from running anywhere else
  const base = process.env.PLAYWRIGHT_PATH || playwrightPath;
  if (!base) throw new Error("playwright-core not configured: set playwrightPath in config.json or PLAYWRIGHT_PATH");
  const req = createRequire(path.join(base, "noop.js"));
  const { chromium } = req("playwright-core");
  const exe = chromePath || process.env.CHROME_PATH;
  const opts = { headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text"] };
  if (exe && fs.existsSync(exe)) opts.executablePath = exe;
  return chromium.launch(opts);
}
