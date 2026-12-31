/* materials_tests — a material keeps the fields the gate reads, whichever file declared it.
 *
 *   node bin/materials_tests.mjs
 *
 * The defect: the manifest writes src/role, the gate reads path/kind, and the
 * loader swapped the manifest in unchanged. NO_WEAK_VIDEO_FOR_RATIO then said "no
 * video materials declared" on a project declaring four 1080p clips.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normaliseMaterials, materialKind } from "../engine/materials.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n}${d ? ` — ${d}` : ""}`); } };
const here = path.dirname(fileURLToPath(import.meta.url));

const stock = { id: "s1", role: "stock source", src: "/x/clip.mp4", sha256: "a", license: "Pexels", license_status: "STATED" };
const rec = { id: "a1", role: "approved recording", src: "public/music.mp3", sha256: "b", license_status: "OWN_OR_DERIVED" };
const n = normaliseMaterials([stock, rec]);
check("src becomes path", n[0].path === "/x/clip.mp4");
check("a video role or extension gives kind video", n[0].kind === "video");
check("an audio extension gives kind audio", n[1].kind === "audio");
check("the licence fields are kept", n[0].license === "Pexels" && n[0].license_status === "STATED");
check("an explicit kind is not overwritten", normaliseMaterials([{ kind: "image", src: "a.mp4" }])[0].kind === "image");
check("a declared path is not overwritten", normaliseMaterials([{ path: "/p.mp4", src: "/q.mp4" }])[0].path === "/p.mp4");
check("junk is dropped", normaliseMaterials([null, 5, { src: "a.mp4" }]).length === 1);
check("an absent list is empty", normaliseMaterials().length === 0);
check("a still image is an image", materialKind({ src: "map.jpg" }) === "image");
check("an unknown role with no extension is other", materialKind({ role: "notes" }) === "other");

const src = fs.readFileSync(path.join(here, "basira_v2.mjs"), "utf8");
const spec = (src.match(/import \{[^}]*\} from "(\.\.\/engine\/materials\.mjs)"/) || [])[1] || "";
check("basira_v2.mjs imports the normaliser", Boolean(spec), spec || "no import");
check("and the import resolves", Boolean(spec) && fs.existsSync(path.resolve(here, spec)), spec);
check("and the manifest is normalised before it replaces EP.materials", /EP\.materials = normaliseMaterials\(/.test(src));

console.log(`\nmaterials_tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
