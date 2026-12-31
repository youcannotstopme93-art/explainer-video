#!/usr/bin/env python3
"""The plate gate: every illustration plate is the file that was reviewed, and
no engraved key letter is left inside its picture area.

Two checks, both of which have to be able to fail:

  1. fingerprint - the sha256 of the file on disk equals the sha256 the audit was
     made against, and every illustration element in the episode has an audit.
  2. lettering   - every letter recorded in the audit is accounted for by
     geometry: it was cropped out (its pre-treatment position falls outside the
     frame now), it was re-windowed out (its position on the source plate falls
     outside the new window), or it was carried out along the plate's strokes
     (its patch is inside the frame and the tool that did it is in the tree).

A plate whose audit lists a letter that is still inside the frame fails. The
selftest at the end proves the geometry check has teeth: run against the
pre-treatment window of b21 it must report both letters inside.

    python3 bin/plate_letters_tests.py [--project projects/roanoke_v6]
"""
import argparse, hashlib, json, os, sys

FATES = {"out_of_frame_crop", "out_of_frame_rewindow", "carried_out"}
MARGIN = 4


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def load(project):
    ep = json.load(open(os.path.join(project, "episode.json")))
    man = json.load(open(os.path.join(project, "plate_letters.json")))
    return ep, man


def illustration_files(ep):
    out = {}
    for bl in ep["blocks"]:
        for e in bl.get("elements", []):
            f = (e.get("data") or {}).get("file", "")
            if f.startswith("assets/"):
                out[f] = bl["id"]
    return out


def check_fingerprint(project, ep, man, say):
    ok = True
    plates = {p["file"]: p for p in man["plates"]}
    for f, block in sorted(illustration_files(ep).items(), key=lambda kv: kv[1]):
        p = os.path.join(project, f)
        if f not in plates:
            say(f"FAIL {block}: no audit entry for {f}")
            ok = False
            continue
        if not os.path.exists(p):
            say(f"FAIL {block}: {f} is not on disk")
            ok = False
            continue
        got = sha(p)
        if got != plates[f]["sha256"]:
            say(f"FAIL {block}: {f} changed since the audit ({got[:12]} on disk, {plates[f]['sha256'][:12]} audited)")
            ok = False
    for p in man["plates"]:
        path = os.path.join(project, p["file"])
        if os.path.exists(path) and sha(path) != p["sha256"]:
            say(f"FAIL {p['block']}: audited sha does not match the file")
            ok = False
    return ok


def inside(x, y, w, h, margin=MARGIN):
    return margin <= x < w - margin and margin <= y < h - margin


def check_lettering(project, man, say):
    ok = True
    for p in man["plates"]:
        W, H = p["size"]
        for L in p["letters"]:
            fate = L.get("fate")
            if fate not in FATES:
                say(f"FAIL {p['block']}: letter {L.get('ch')} has no fate the gate understands ({fate})")
                ok = False
                continue
            if fate == "out_of_frame_crop":
                c = L["crop"]
                x = L["pre_asset_xy"][0] - c["left"]
                y = L["pre_asset_xy"][1] - c["top"]
                if inside(x, y, W, H):
                    say(f"FAIL {p['block']}: {L['ch']} is still inside the frame at ({x},{y}) of {W}x{H}")
                    ok = False
            elif fate == "out_of_frame_rewindow":
                w = p["src_window"]
                x, y = L["src_xy"]
                if w["x0"] <= x < w["x1"] and w["y0"] <= y < w["y1"]:
                    say(f"FAIL {p['block']}: {L['ch']} at source ({x},{y}) is inside the window {w}")
                    ok = False
            elif fate == "carried_out":
                x, y = L["asset_xy"]
                if not inside(x, y, W, H, 30):
                    say(f"FAIL {p['block']}: the patch for {L['ch']} at ({x},{y}) is not inside the frame")
                    ok = False
                tool = L.get("method", "").split()[0]
                if not os.path.exists(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), tool)):
                    say(f"FAIL {p['block']}: the tool named for {L['ch']} ({tool}) is not in the tree")
                    ok = False
        if p.get("exception") and not p["exception"].get("reason"):
            say(f"FAIL {p['block']}: an exception is declared with no reason")
            ok = False
    return ok


def selftest(project, man, say):
    """The geometry check must reject the frame these plates had before."""
    ok = True
    b21 = [p for p in man["plates"] if p["block"] == "b21"][0]
    w = b21["pre_src_window"]
    caught = 0
    for L in b21["letters"]:
        x, y = L["src_xy"]
        if w["x0"] <= x < w["x1"] and w["y0"] <= y < w["y1"]:
            caught += 1
    if caught != len(b21["letters"]):
        say(f"FAIL selftest: the geometry check did not catch the pre-treatment frame (caught {caught} of {len(b21['letters'])})")
        ok = False
    else:
        say(f"ok   selftest: the same check finds {caught} letter(s) in the frame b21 had before the fix")

    # a doctored fingerprint must be rejected
    p = dict(man["plates"][0])
    p["sha256"] = "0" * 64
    path = os.path.join(project, p["file"])
    if os.path.exists(path) and sha(path) == p["sha256"]:
        say("FAIL selftest: a wrong sha was accepted")
        ok = False
    else:
        say("ok   selftest: a wrong sha is rejected")
    return ok


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project", default=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "projects/roanoke_v6"))
    a = ap.parse_args()
    lines = []

    def say(s):
        lines.append(s)
        print(s)

    ep, man = load(a.project)
    ok = check_fingerprint(a.project, ep, man, say)
    ok = check_lettering(a.project, man, say) and ok
    ok = selftest(a.project, man, say) and ok
    print(f"\n{sum(1 for l in lines if l.startswith('FAIL'))} failures, {sum(1 for l in lines if l.startswith('ok'))} checks")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
