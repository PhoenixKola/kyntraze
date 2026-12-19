"""Derive the outfit sprite sets from the CURRENT base sheets (Phase 06 pipeline; replaces running scripts/b22-outfit-recolor.py in place).

An outfit is a palette re-colour of the base set it covers: same clips, frames, geometry, origins and events. This tool re-colours every clip of
the base manifests into a staging folder, checks the staged set against the base, prints what would change, and only with --publish swaps each
outfit form folder into public/art/outfits atomically (the previous folder is kept in the staging run as a backup and restored on failure).

  python scripts/art/outfits.py [--outfit ID ...] [--form FOLDER ...] [--publish]

Colour rules and palettes come from scripts/b22-outfit-recolor.py (unchanged). Coverage (which forms an outfit re-skins) must match
OUTFIT_STAGES in src/assets/skin.ts. Deterministic: the same base sheets give byte-identical outputs."""
import argparse, hashlib, importlib.util, json, os, shutil, sys, time
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ART = os.path.join(ROOT, "public", "art")
spec = importlib.util.spec_from_file_location("b22recolor", os.path.join(ROOT, "scripts", "b22-outfit-recolor.py"))
rc = importlib.util.module_from_spec(spec); spec.loader.exec_module(rc)
DIRS = ("south", "north", "east", "west")

def sha(p):
    with open(p, "rb") as f: return hashlib.sha256(f.read()).hexdigest()[:16]

def derive(oid, folder, stage_root):
    hero, p, sc = rc.OUTFITS[oid]; prim, sec = rc.hx(p), rc.hx(sc)
    out = os.path.join(stage_root, "new", oid, folder); report = {"clips": 0, "sheets": 0}
    for d in DIRS:
        bdir = os.path.join(ART, folder, d); man = json.load(open(os.path.join(bdir, "manifest.json"), encoding="utf-8"))
        odir = os.path.join(out, d); os.makedirs(os.path.join(odir, "sheets"), exist_ok=True)
        done = set()
        for clip, a in sorted(man["animations"].items()):
            sheet = a["sheet"]; src = os.path.normpath(os.path.join(bdir, sheet)); dst = os.path.normpath(os.path.join(odir, sheet))
            if not src.startswith(bdir + os.sep) or not dst.startswith(odir + os.sep): raise SystemExit(f"{folder}/{d} {clip}: sheet path escapes the set: {sheet}")
            if sheet in done: continue
            im = Image.open(src).convert("RGBA"); os.makedirs(os.path.dirname(dst), exist_ok=True)
            rc.save_q(rc.remap(im, hero, prim, sec, (a.get("frame_width", man["frame_width"]), a.get("frame_height", man["frame_height"]))), dst); done.add(sheet)
            if Image.open(dst).size != im.size: raise SystemExit(f"{oid}/{folder}/{d} {clip}: staged size {Image.open(dst).size} differs from base {im.size}")
            report["sheets"] += 1
        report["clips"] += len(man["animations"])
        shutil.copyfile(os.path.join(bdir, "manifest.json"), os.path.join(odir, "manifest.json"))   # identical contract: the outfit only re-colours pixels
    return out, report

def diff(oid, folder, new):
    cur = os.path.join(ART, "outfits", oid, folder); rel = lambda base: {os.path.relpath(os.path.join(r, f), base).replace(os.sep, "/") for r, _, fs in os.walk(base) for f in fs} if os.path.isdir(base) else set()
    a, b = rel(cur), rel(new)
    changed = sum(1 for f in a & b if sha(os.path.join(cur, f)) != sha(os.path.join(new, f)))
    return {"added": sorted(b - a), "removed": sorted(a - b), "changed": changed, "unchanged": len(a & b) - changed}

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--outfit", nargs="*"); ap.add_argument("--form", nargs="*"); ap.add_argument("--publish", action="store_true"); args = ap.parse_args()
    ids = args.outfit or list(rc.OUTFITS)
    for i in ids:
        if i not in rc.OUTFITS: raise SystemExit(f"unknown outfit {i}; known: {', '.join(rc.OUTFITS)}")
    run = time.strftime("outfits-%Y%m%d-%H%M%S") + f"-{os.getpid()}"; stage = os.path.join(ROOT, ".art-stage", run); os.makedirs(stage)
    plan = []
    for oid in ids:
        hero = rc.OUTFITS[oid][0]
        for folder in rc.SETS[hero]:
            if args.form and folder not in args.form: continue
            new, r = derive(oid, folder, stage); d = diff(oid, folder, new); plan.append((oid, folder, new, d))
            print(f"{oid:24} {folder:7} {r['clips']:3} clips {r['sheets']:3} sheets | +{len(d['added'])} -{len(d['removed'])} ~{d['changed']} ={d['unchanged']}")
    json.dump([{"outfit": o, "folder": f, **d} for o, f, _, d in plan], open(os.path.join(stage, "plan.json"), "w"), indent=1)
    if not args.publish: print(f"dry run: staged in {stage}; pass --publish to replace public/art/outfits/<id>/<form>"); return
    done = []
    try:
        for oid, folder, new, _ in plan:
            dst = os.path.join(ART, "outfits", oid, folder); bak = os.path.join(stage, "backup", oid, folder)
            if os.path.isdir(dst): os.makedirs(os.path.dirname(bak), exist_ok=True); shutil.move(dst, bak)
            done.append((dst, bak)); shutil.copytree(new, dst)
    except BaseException:
        for dst, bak in reversed(done):
            shutil.rmtree(dst, ignore_errors=True)
            if os.path.isdir(bak): shutil.move(bak, dst)
        raise
    print(f"published {len(done)} outfit form folders; previous folders kept in {os.path.join(stage, 'backup')}")

if __name__ == "__main__": main()
