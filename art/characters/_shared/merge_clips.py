"""Merge freshly built clips into a shipped hero sheet set without touching the rest (Tx* clips, Dash, Death...).
python merge_clips.py <build sheets dir> <public dir> <prefix> <clip,clip,...>   e.g. .../ren/f1/east/sheets public/art/ren-f1/east ren_east Idle,Run
Only the named clips' PNGs and manifest entries are replaced (a name prefixed with + may be added when the public set lacks it); each replaced entry gets explicit frame size and origin (the build's global ones)."""
import json, shutil, sys, os
src, dst, _prefix, clips = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4].split(",")
N = json.load(open(os.path.join(src, "manifest.json"))); pm = os.path.join(dst, "manifest.json"); M = json.load(open(pm))
for c in clips:
    add = c.startswith("+"); c = c.lstrip("+")
    if c not in N["animations"]: continue
    if c not in M["animations"]:
        if not add: continue
        e = dict(N["animations"][c]); name = os.path.basename(e["sheet"]); shutil.copy(os.path.join(src, name), os.path.join(dst, "sheets", name))
        for k in ("frame_width", "frame_height", "origin_px"): e.setdefault(k, N[k])
        M["animations"][c] = e; continue
    e = dict(N["animations"][c]); name = os.path.basename(e["sheet"])
    shutil.copy(os.path.join(src, name), os.path.join(dst, "sheets", name))
    old = M["animations"][c]
    assert old["frames"] == e["frames"] and old["fps"] == e["fps"] and old["loop"] == e["loop"] and old.get("events") == e.get("events"), f"contract change in {c}"
    for k in ("frame_width", "frame_height", "origin_px"): e.setdefault(k, N[k])
    M["animations"][c] = e
json.dump(M, open(pm, "w"), indent=1); print("merged", dst, clips)
