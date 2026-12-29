#!/usr/bin/env python3
"""Basira asset & governing-file verifier.

Identity is id + sha256, never a path. A file is matched by its HASH, so a local
copy with a different name or in a different folder is still recognised.

Exit codes: 0 only when every approved asset and every system file is MATCH.
1 = mismatch or substitution. 2 = an approved/system item is ABSENT. 3 = both.

Usage:
  verify_assets.py [root ...]        verify (default roots: this dir)
  verify_assets.py --selftest        prove it rejects tampering
"""
import json,hashlib,os,sys,shutil,tempfile

HERE=os.path.dirname(os.path.abspath(__file__))
_CAND=[os.path.join(HERE,"ASSET_REGISTRY.json"),
       os.path.join(HERE,"..","registry","ASSET_REGISTRY.json")]
REG=next((p for p in _CAND if os.path.exists(p)),_CAND[0])

def sha(p):
    h=hashlib.sha256()
    with open(p,'rb') as f:
        for b in iter(lambda:f.read(1<<20),b''): h.update(b)
    return h.hexdigest()

def index(roots):
    """size -> [paths], so hashing only touches plausible candidates."""
    by=dict()
    for r in roots:
        for dp,_,fns in os.walk(r):
            for fn in fns:
                p=os.path.join(dp,fn)
                try: by.setdefault(os.path.getsize(p),[]).append(p)
                except OSError: pass
    return by

def resolve(item,by):
    """Identity is the hash. A file is recognised wherever it sits and whatever it
    is called. If no file carries the right hash, a file wearing the registered
    name is reported as a substitution, not as absent."""
    sz=item.get("bytes"); target=item.get("sha256")
    cands=list(by.get(sz,[])) if sz else [p for ps in by.values() for p in ps]
    for p in cands:
        try:
            if sha(p)==target: return p,"hash"
        except OSError: pass
    names={item.get("filename"),item.get("local_file")}
    names.discard(None)
    for ps in by.values():
        for p in ps:
            if os.path.basename(p) in names: return p,"name-only"
    return None,None

def check(reg,roots,verbose=True):
    by=index(roots)
    rows=[]
    for kind in ("assets","system"):
        for it in reg.get(kind,[]):
            p,how=resolve(it,by)
            if p is None:
                rows.append((kind,it["id"],"ABSENT","-",it["sha256"][:16],it.get("status","")))
            else:
                ok=sha(p)==it["sha256"]
                verdict="MATCH" if ok else "MISMATCH"
                if not ok and how=="name-only": verdict="MISMATCH"
                rows.append((kind,it["id"],verdict,os.path.basename(p)[:28],
                             it["sha256"][:16],it.get("status","")))
                # a different file wearing a registered name is a substitution even
                # when the real file is also present: the approved file is not the
                # one that answers to that name, and the rule rejects any copy that
                # does not carry the registered hash.
                if verdict=="MATCH":
                    names={it.get("filename"),it.get("local_file")}
                    names.discard(None)
                    for q in [x for ps in by.values() for x in ps]:
                        if q==p or os.path.basename(q) not in names: continue
                        try:
                            if sha(q)!=it["sha256"]:
                                rows.append((kind,it["id"]+"/shadow","MISMATCH",os.path.basename(q)[:28],
                                             it["sha256"][:16],"a different file wears this name"))
                        except OSError: pass
    return rows

def report(rows):
    w=max(len(r[1]) for r in rows)
    print(f"{'group':<8}{'id':<{w}}  {'verdict':<9}{'file found':<30}{'registry':<18}status")
    for r in rows:
        print(f"{r[0]:<8}{r[1]:<{w}}  {r[2]:<9}{r[3]:<30}{r[4]:<18}{r[5]}")
    mis=sum(1 for r in rows if r[2]=="MISMATCH")
    ab =sum(1 for r in rows if r[2]=="ABSENT")
    print(f"\ntotal={len(rows)} match={len(rows)-mis-ab} mismatch={mis} absent={ab}")
    return mis,ab

def selftest():
    """The tests build their own registry, so they run in any clean checkout: a
    test that needs a file from one particular machine is not a test."""
    reg=json.load(open(REG,encoding='utf-8'))
    tmp=tempfile.mkdtemp()
    ok=True
    total=len(reg.get("assets",[]))+len(reg.get("system",[]))
    def counts(r):
        rows=check(r,[tmp])
        return {"match":sum(1 for x in rows if x[2]=="MATCH"),
                "mismatch":sum(1 for x in rows if x[2]=="MISMATCH"),
                "absent":sum(1 for x in rows if x[2]=="ABSENT")}
    # 1 an empty space: every registered item, assets AND system, must be ABSENT
    got=counts(reg)
    good=(got["absent"]==total and got["match"]==0 and got["mismatch"]==0)
    ok&=good
    print(f"[{'PASS' if good else 'FAIL'}] empty space, all {total} absent (assets+system): {got}")
    # a registry of one, built here, so tests 2-5 need nothing from outside
    src=os.path.join(tempfile.mkdtemp(),"t.bin")
    open(src,'wb').write(os.urandom(4096))
    one={"assets":[{"id":"selftest.asset","filename":"t.bin","bytes":os.path.getsize(src),
                    "sha256":sha(src),"in_custody":True,"status":"approved"}],"system":[]}
    def put(name,data=None,path=None):
        dst=os.path.join(tmp,name)
        if path: shutil.copy(path,dst)
        else: open(dst,'wb').write(data)
        return dst
    # 2 the same bytes under a different name must MATCH
    put("renamed.bin",path=src)
    got=counts(one); good=(got["match"]==1 and got["mismatch"]==0 and got["absent"]==0)
    ok&=good; print(f"[{'PASS' if good else 'FAIL'}] correct bytes under a different filename: {got}")
    os.remove(os.path.join(tmp,"renamed.bin"))
    # 3 one byte changed, same size: MISMATCH, never MATCH
    b=bytearray(open(src,'rb').read()); b[len(b)//2]^=0xFF
    put("t.bin",data=bytes(b))
    got=counts(one); good=(got["mismatch"]==1 and got["match"]==0)
    ok&=good; print(f"[{'PASS' if good else 'FAIL'}] modified copy, same size: {got}")
    os.remove(os.path.join(tmp,"t.bin"))
    # 4 a different file wearing the approved name: MISMATCH, never MATCH
    put("t.bin",data=b"\x00"*os.path.getsize(src))
    got=counts(one); good=(got["mismatch"]==1 and got["match"]==0)
    ok&=good; print(f"[{'PASS' if good else 'FAIL'}] substitute with the approved filename: {got} — the replaced file must not be MATCH")
    # 5 the real file and a substitute side by side: one MATCH and one MISMATCH
    put("renamed.bin",path=src)
    got=counts(one); good=(got["match"]>=1 and got["mismatch"]>=1)
    ok&=good; print(f"[{'PASS' if good else 'FAIL'}] real file and a substitute side by side: {got}")
    shutil.rmtree(tmp)
    print("\nSELFTEST","PASS" if ok else "FAIL")
    return 0 if ok else 1

if __name__=="__main__":
    if "--selftest" in sys.argv: sys.exit(selftest())
    roots=[a for a in sys.argv[1:] if not a.startswith("-")] or [HERE]
    reg=json.load(open(REG,encoding='utf-8'))
    mis,ab=report(check(reg,roots))
    sys.exit(3 if (mis and ab) else 1 if mis else 2 if ab else 0)
