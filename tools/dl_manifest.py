#!/usr/bin/env python3
"""Download a manifest-listed library and verify every file against the manifest's
sha256, computed from the disk (never copied from the manifest).
Resumable: the report is written after every file, so a run cut short keeps its work."""
import argparse, csv, hashlib, json, os, subprocess, time

ap = argparse.ArgumentParser()
ap.add_argument("--csv", required=True); ap.add_argument("--root", required=True); ap.add_argument("--report", required=True)
ap.add_argument("--subdir", default="folder"); ap.add_argument("--url", default="file_url"); ap.add_argument("--file", default="file")
ap.add_argument("--budget", type=int, default=85); ap.add_argument("--pace", type=float, default=6)
ap.add_argument("--host", default=None, help="only rows whose file_url host matches")
a = ap.parse_args()
t0 = time.time()
UA = "BasiraArchiveImport/1.0 (research use; contact via the channel owner)"

with open(a.csv, encoding="utf-8-sig", newline="") as f:
    rows = list(csv.DictReader(f))
if a.host:
    from urllib.parse import urlparse
    rows = [r for r in rows if a.host in urlparse(r.get(a.url) or "").netloc]
prev = {}
if os.path.exists(a.report):
    try: prev = json.load(open(a.report, encoding="utf-8")).get("rows", {})
    except Exception: prev = {}
rec = {"at": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "csv": a.csv, "rows": prev}

def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as fh:
        for b in iter(lambda: fh.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()

def save():
    allr = list(rec["rows"].values())
    cnt = lambda s: sum(1 for x in allr if x["status"] == s)
    os.makedirs(os.path.dirname(a.report), exist_ok=True)
    json.dump({**rec, "summary": {"manifest_rows": len(rows), "IMPORTED": cnt("IMPORTED"),
        "MISMATCH": cnt("MISMATCH"), "UNIMPORTED": cnt("UNIMPORTED"), "recorded": len(allr)}},
        open(a.report, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return cnt

imported = held = 0
for r in rows:
    if time.time() - t0 > a.budget:
        print("… budget reached, run again to continue"); break
    file = (r.get(a.file) or "").strip()
    want = (r.get("sha256") or "").strip().lower()
    if not file or not want: continue
    d = os.path.join(a.root, (r.get(a.subdir) or "misc").strip())
    dest = os.path.join(d, file)
    if prev.get(file, {}).get("status") == "IMPORTED" and os.path.exists(dest) and sha(dest) == want:
        held += 1; continue
    os.makedirs(d, exist_ok=True)
    url = (r.get(a.url) or "").strip()
    for attempt in range(2):
        p = subprocess.run(["curl", "-sS", "-L", "--fail", "--max-time", "240", "-A", UA, "-o", dest, url], capture_output=True, text=True)
        if p.returncode == 0 or "429" not in (p.stderr or ""): break
        time.sleep(15)
    time.sleep(a.pace)
    if p.returncode != 0:
        rec["rows"][file] = {"file": file, "folder": r.get(a.subdir), "status": "UNIMPORTED",
            "reason": f"the link did not answer: curl exit {p.returncode} {(p.stderr or '').strip()[-140:]}", "url": url, "sha256_manifest": want}
        save(); continue
    got, size = sha(dest), os.path.getsize(dest)
    if got != want:
        rec["rows"][file] = {"file": file, "folder": r.get(a.subdir), "status": "MISMATCH",
            "reason": "the file on disk does not match the manifest hash", "url": url,
            "sha256_manifest": want, "sha256_disk": got, "bytes": size}
        save(); continue
    imported += 1
    rec["rows"][file] = {"file": file, "folder": r.get(a.subdir), "status": "IMPORTED", "reason": None, "url": url,
        "sha256_manifest": want, "sha256_disk": got, "bytes": size, "title": r.get("title"), "institution": r.get("institution"),
        "inventory": r.get("inventory"), "date": r.get("date"), "rights_status": r.get("rights_status"),
        "width": r.get("width"), "height": r.get("height"), "source_page": r.get("source_page"),
        "author": r.get("author"), "credit_line": r.get("credit_line"), "notes": r.get("notes")}
    save()

cnt = save()
print(f"this run: {imported} downloaded+verified, {held} already held · overall IMPORTED {cnt('IMPORTED')}/{len(rows)} · MISMATCH {cnt('MISMATCH')} · UNIMPORTED {cnt('UNIMPORTED')}")
