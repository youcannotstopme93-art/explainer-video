/* The look test must fail a black block and a frozen one, and pass a moving one.
 * Without both halves it proves nothing: a check that only ever says PASS is
 * worse than no check. */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { look, format } from "./block_look.mjs";

let fails = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };
const dir = "/tmp/look_fix";
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const ff = (out, args) => { const r = spawnSync("ffmpeg", ["-y", "-v", "error", ...args, out], { timeout: 180000 }); if (r.status !== 0) throw new Error(String(r.stderr).slice(-300)); return out; };

/* a clip with real per-frame change: the frozen-pattern testsrc moves too little
 * for the owner's 0.5 mean-step bar, so the moving case uses a clip that does move */
const moving = ff(path.join(dir, "moving.mp4"), ["-f", "lavfi", "-i", "color=c=#101010:size=640x360:rate=30:duration=4", "-vf", "drawbox=x=250:y=130:w=100:h=100:color=white:t=fill,rotate=0.9*t:c=none:ow=640:oh=360,noise=alls=5:allf=t", "-c:v", "libx264", "-pix_fmt", "yuv420p"]);
const black = ff(path.join(dir, "black.mp4"), ["-f", "lavfi", "-i", "color=c=black:size=640x360:rate=30:duration=4", "-c:v", "libx264", "-pix_fmt", "yuv420p"]);
const still = ff(path.join(dir, "still.mp4"), ["-loop", "1", "-i", ff(path.join(dir, "one.png"), ["-f", "lavfi", "-i", "testsrc=size=640x360:rate=1:duration=1", "-frames:v", "1"]), "-t", "4", "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p"]);
const halfBlack = ff(path.join(dir, "halfblack.mp4"), ["-f", "lavfi", "-i", "testsrc=size=640x360:rate=30:duration=2", "-f", "lavfi", "-i", "color=c=black:size=640x360:rate=30:duration=2", "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0", "-c:v", "libx264", "-pix_fmt", "yuv420p"]);

const rMove = look(moving), rBlack = look(black), rStill = look(still), rHalf = look(halfBlack);
check("a moving clip passes", rMove.ok, format(rMove));
check("an all-black clip fails on black frames", !rBlack.ok && /black frame/.test(rBlack.reasons.join(" ")), format(rBlack));
check("a frozen clip fails on the still run", !rStill.ok && /frozen run/.test(rStill.reasons.join(" ")), format(rStill));
check("a clip that goes black halfway fails", !rHalf.ok && /black frame/.test(rHalf.reasons.join(" ")), format(rHalf));
check("the failure names the number, not a feeling", rBlack.blackFrames === rBlack.frames && rBlack.frames > 100, `${rBlack.blackFrames}/${rBlack.frames}`);
/* the smoke case: motion and brightness, but nothing in the frame */
const smoke = ff(path.join(dir, "smoke.mp4"), ["-f", "lavfi", "-i", "color=c=gray:size=640x360:rate=30:duration=3",
  "-vf", "noise=alls=18:allf=t", "-c:v", "libx264", "-pix_fmt", "yuv420p"]);
const subject = ff(path.join(dir, "subject.mp4"), ["-f", "lavfi", "-i", "color=c=#101010:size=640x360:rate=30:duration=3",
  "-vf", "drawbox=x=260:y=120:w=90:h=90:color=white:t=fill,noise=alls=6:allf=t", "-c:v", "libx264", "-pix_fmt", "yuv420p"]);
const rSmoke = look(smoke), rSubject = look(subject);
check("a moving but subjectless frame fails on prominence", !rSmoke.ok && /nothing stands out|no subject/.test(rSmoke.reasons.join(" ")), format(rSmoke));
check("a frame with a subject in it passes the detail rule", rSubject.prominence >= 70, format(rSubject));

process.exit(fails ? 1 : 0);
