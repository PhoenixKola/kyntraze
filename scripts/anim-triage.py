"""Animation triage aid (Phase 06 M0): for every directional hero manifest under public/art, cut each clip's sheet into frames and flag
   frames whose opaque pixels touch a cell edge (cropped extremity), empty frames, and runs of byte-identical neighbouring frames.
   These are pointers for visual review, not verdicts: a deliberate hold or a ground-touching foot is legitimate.
   python scripts/anim-triage.py <out-dir> [folder-prefix ...]"""
import hashlib, json, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "art")
out_dir = sys.argv[1]; prefixes = sys.argv[2:]
os.makedirs(out_dir, exist_ok=True)
ALPHA = 24      # opaque enough to count as drawn
EDGE = 1        # px band at the cell border

def manifests():
    for top in sorted(os.listdir(ROOT)):
        if prefixes and not any(top.startswith(p) for p in prefixes): continue
        for d in ("south", "east", "north", "west"):
            m = os.path.join(ROOT, top, d, "manifest.json")
            if os.path.isfile(m): yield top, d, m
    for oid in sorted(os.listdir(os.path.join(ROOT, "outfits"))) if not prefixes or "outfits" in prefixes else []:
        base = os.path.join(ROOT, "outfits", oid)
        if not os.path.isdir(base): continue
        for st in sorted(os.listdir(base)):
            for d in ("south", "east", "north", "west"):
                m = os.path.join(base, st, d, "manifest.json")
                if os.path.isfile(m): yield f"outfits/{oid}/{st}", d, m

rows = []
for folder, d, mpath in manifests():
    try: man = json.load(open(mpath, encoding="utf-8"))
    except Exception as e: rows.append(dict(folder=folder, dir=d, clip="*", issue="manifest-unreadable", detail=str(e))); continue
    for clip, a in (man.get("animations") or {}).items():
        fw = a.get("frame_width", man.get("frame_width")); fh = a.get("frame_height", man.get("frame_height")); n = a.get("frames", 0)
        sheet = os.path.join(os.path.dirname(mpath), a.get("sheet", ""))
        if not os.path.isfile(sheet): rows.append(dict(folder=folder, dir=d, clip=clip, issue="sheet-missing", detail=a.get("sheet"))); continue
        im = np.array(Image.open(sheet).convert("RGBA")); H, W = im.shape[:2]
        cols = max(1, W // fw) if fw else 1
        if not fw or not fh or cols * fh * ((n + cols - 1) // cols) > H * cols and W < fw * n and H < fh * ((n + cols - 1) // cols):
            rows.append(dict(folder=folder, dir=d, clip=clip, issue="sheet-too-small", detail=f"{W}x{H} for {n} of {fw}x{fh}")); continue
        hashes = []
        for i in range(n):
            x, y = (i % cols) * fw, (i // cols) * fh
            if y + fh > H or x + fw > W: rows.append(dict(folder=folder, dir=d, clip=clip, frame=i, issue="frame-outside-sheet", detail=f"{x},{y}")); break
            al = im[y:y + fh, x:x + fw, 3] > ALPHA
            hashes.append(hashlib.md5(im[y:y + fh, x:x + fw].tobytes()).hexdigest())
            if not al.any(): rows.append(dict(folder=folder, dir=d, clip=clip, frame=i, issue="empty-frame", detail="")); continue
            touch = [s for s, band in (("left", al[:, :EDGE]), ("right", al[:, -EDGE:]), ("top", al[:EDGE, :])) if band.sum() >= 2]
            if touch: rows.append(dict(folder=folder, dir=d, clip=clip, frame=i, issue="edge-touch", detail="+".join(touch), px=int(sum(al[:, :EDGE].sum() * (s == "left") + al[:, -EDGE:].sum() * (s == "right") + al[:EDGE, :].sum() * (s == "top") for s in touch))))
        run = 1
        for i in range(1, len(hashes)):
            run = run + 1 if hashes[i] == hashes[i - 1] else 1
            if run == 3: rows.append(dict(folder=folder, dir=d, clip=clip, frame=i, issue="identical-run>=3", detail=""))
        uniq = len(set(hashes))
        if n >= 6 and uniq <= n // 3: rows.append(dict(folder=folder, dir=d, clip=clip, issue="few-unique-frames", detail=f"{uniq}/{n}"))

json.dump(rows, open(os.path.join(out_dir, "triage.json"), "w"), indent=0)
from collections import Counter
c = Counter(r["issue"] for r in rows)
by = Counter((r["folder"].split("/")[0] if not r["folder"].startswith("outfits") else "outfits", r["issue"]) for r in rows)
with open(os.path.join(out_dir, "triage.md"), "w") as f:
    f.write("# Animation triage\n\n" + "\n".join(f"- {k}: {v}" for k, v in c.most_common()) + "\n\n| folder | issue | count |\n|---|---|---|\n")
    f.write("\n".join(f"| {k[0]} | {k[1]} | {v} |" for k, v in sorted(by.items())) + "\n")
print(dict(c))
