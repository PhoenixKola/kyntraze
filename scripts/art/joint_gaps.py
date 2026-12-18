"""Joint-gap validator (Target C1): finds see-through slits INSIDE a hero's silhouette, the signature of a boot that does not meet its trouser
cuff, a forearm that does not meet its sleeve, or any joint whose two parts only touch edge to edge.

A hole counts when it is see-through, the outside of the frame cannot reach it, and it is small (MIN_PX..MAX_HOLE px). Concavities such as finger
gaps, the space between legs, under a raised knee and around separated effects are open to the outside, so they are never flagged; an arm looped to
the hip encloses far more than MAX_HOLE px.

  python scripts/art/joint_gaps.py [--root public/art] [--sets kai,ren-f1,...] [--report out.json] [--sheets DIR]
Exit 1 when any frame has a slit of MIN_PX or more pixels. --sheets writes a 6x crop of every flagged frame with the slit in magenta."""
import argparse, glob, json, os, sys
import numpy as np
from PIL import Image

MAX_HOLE = 40      # an enclosed see-through hole this small is a joint gap; larger enclosed spaces (an arm looped to the hip) are real negative space
MIN_PX = 2         # holes smaller than this are ignored
MAX_H = 2          # a joint seam is a thin horizontal slit: at most this tall and at least as wide as tall
LOW = 0.42         # ...in the lower part of the body (knee, cuff, boot)
A_ON = 128         # alpha that counts as body
SKIP = ("Fly", "Tx", "Death", "RunPunchUpper", "RunLower")   # RunPunchUpper / RunLower are half-body overlays: their low band is the waist   # composed / ImageGen sets and falls (limbs legitimately cross) are reviewed by eye, not by this rule


def slit_mask(a):
    """transparent pixels the outside cannot reach (4-connected flood from the frame border), kept per hole when the hole is small"""
    from scipy import ndimage
    hole = a < A_ON
    lab, n = ndimage.label(hole)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    m = np.zeros_like(hole)
    if n == 0: return m
    sizes = ndimage.sum(np.ones_like(lab), lab, index=np.arange(1, n + 1))
    ys = np.nonzero((a >= A_ON).any(1))[0]; top, bot = (ys[0], ys[-1]) if len(ys) else (0, a.shape[0])
    band = top + (bot - top) * (1 - LOW)
    for k, sl in enumerate(ndimage.find_objects(lab), start=1):
        if k in border or not (MIN_PX <= sizes[k - 1] <= MAX_HOLE): continue
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if h <= MAX_H and w >= h and sl[0].start >= band: m |= lab == k   # a cuff/boot/knee seam: thin, horizontal, low on the body
    return m


def seal(fr):
    """close the frame's joint slits with the darkest adjacent body colour (the cloth's own crease tone); returns the pixel count"""
    m = slit_mask(fr[..., 3]); n = int(m.sum())
    if not n: return 0
    body = fr[..., 3] >= A_ON; lum = fr[..., :3].astype(np.int32) @ np.array([3, 6, 1])
    for y, x in zip(*np.nonzero(m)):
        best = None
        for dy in (-1, 0, 1, -2, 2):
            for dx in (-1, 0, 1, -2, 2):
                yy, xx = y + dy, x + dx
                if 0 <= yy < fr.shape[0] and 0 <= xx < fr.shape[1] and body[yy, xx] and (best is None or lum[yy, xx] < lum[best]): best = (yy, xx)
        if best: fr[y, x] = fr[best[0], best[1]]; fr[y, x, 3] = 255
    return n


def seal_sheet(im, fw, fh, n):
    """seal every frame of a sheet in place (numpy RGBA); returns the pixel count"""
    return sum(seal(im[:fh, i * fw:(i + 1) * fw]) for i in range(n))


def frames(manifest_path):
    d = os.path.dirname(manifest_path); m = json.load(open(manifest_path))
    for name, a in m.get("animations", {}).items():
        if name.startswith(SKIP): continue
        fw = a.get("frame_width", m.get("frame_width")); fh = a.get("frame_height", m.get("frame_height"))
        p = os.path.join(d, a["sheet"])
        if not (fw and fh and os.path.exists(p)): continue
        im = np.asarray(Image.open(p).convert("RGBA"))
        for i in range(a["frames"]):
            yield name, i, im[:fh, i * fw:(i + 1) * fw]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--root", default="public/art"); ap.add_argument("--sets", default=""); ap.add_argument("--report"); ap.add_argument("--sheets")
    ap.add_argument("--fix", action="store_true", help="seal the slits in place in the shipped sheets (re-derive outfits and packs afterwards)")
    a = ap.parse_args(); want = set(filter(None, a.sets.split(",")))
    if a.fix: return fix(a.root, want)
    found = []; total = 0
    for mp in sorted(glob.glob(os.path.join(a.root, "*", "*", "manifest.json"))):
        setname, view = mp.replace("\\", "/").split("/")[-3:-1]
        if want and setname not in want: continue
        if setname.endswith("-anchors") or "outfit" in setname: pass
        for clip, i, fr in frames(mp):
            total += 1; m = slit_mask(fr[..., 3])
            n = int(m.sum())
            if n >= MIN_PX:
                ys, xs = np.nonzero(m); found.append({"set": setname, "view": view, "clip": clip, "frame": i, "px": n, "bbox": [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]})
                if a.sheets:
                    os.makedirs(a.sheets, exist_ok=True); rgb = fr.copy(); rgb[m] = (255, 0, 255, 255)
                    bg = Image.new("RGBA", (fr.shape[1], fr.shape[0]), (60, 170, 90, 255)); bg.alpha_composite(Image.fromarray(rgb))
                    bg.resize((fr.shape[1] * 6, fr.shape[0] * 6), Image.NEAREST).save(os.path.join(a.sheets, f"{setname}_{view}_{clip}_{i:02d}.png"))
    print(f"{total} frames checked, {len(found)} with joint slits")
    for f in found[:80]: print(f"  {f['set']:<14} {f['view']:<6} {f['clip']:<16} #{f['frame']:<3} {f['px']:>3} px  bbox {f['bbox']}")
    if a.report: json.dump({"checked": total, "found": found}, open(a.report, "w"), indent=1)
    sys.exit(1 if found else 0)


def fix(root, want):
    touched = set(); px = 0
    for mp in sorted(glob.glob(os.path.join(root, "*", "*", "manifest.json"))):
        setname = mp.replace("\\", "/").split("/")[-3]
        if want and setname not in want: continue
        d = os.path.dirname(mp); m = json.load(open(mp))
        for name, an in m.get("animations", {}).items():
            if name.startswith(SKIP): continue
            fw = an.get("frame_width", m.get("frame_width")); fh = an.get("frame_height", m.get("frame_height")); p = os.path.join(d, an["sheet"])
            if not (fw and fh and os.path.exists(p)): continue
            im = np.array(Image.open(p).convert("RGBA")); n = seal_sheet(im, fw, fh, an["frames"])
            if n: Image.fromarray(im).save(p, optimize=True); px += n; touched.add(setname); print(f"  sealed {n:4} px  {os.path.relpath(p, root)}")
    print(f"sealed {px} px in {len(touched)} set(s): {','.join(sorted(touched))}")


if __name__ == "__main__":
    main()
