"""Sora's side and back views: draw the undershirt between the jacket hem and the belt wherever the torso lifts off the hips (takeoff, transform, victory, dashes).

Her torso and hips are separate parts, so a stretched pose opens a see-through slit at the waist. This follows the spine and pelvis bones and only paints empty
pixels of a staged re-render (clipstage.py render-rig), which is then published as usual.

    python scripts/art/sora_waist.py STAGE FORM DIR            report
    python scripts/art/sora_waist.py STAGE FORM DIR --apply    write into the stage; prints the touched clips
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MIN_FILL = 12   # a clip is touched when one frame has a slit this large; then every frame gets its fill, so nothing flickers
TONES = {"f2": ((81, 53, 119), (67, 43, 100))}
TONE = ((48, 39, 88), (31, 27, 72))   # cloth, shade and outline


def rot(deg): a = math.radians(deg); c, s = math.cos(a), math.sin(a); return np.array([[c, s], [-s, c]])


def world(bones, ch, name):
    par, head, _ = bones[name]; c = ch.get(name, {}); R = rot(c.get("rot", 0.0)); l = np.array(c.get("loc", (0, 0)), float); h = np.array(head, float)
    if par is None: return R, h + l - R @ h
    A, t = world(bones, ch, par); return A @ R, A @ (h + l) + t - A @ R @ h


def edge(img, bottom, inset, depth):
    """Left and right end of a part's bottom or top edge, pulled in from its corners and into the cloth."""
    op = np.array(img)[..., 3] > 0; ys = [np.nonzero(op[:, x])[0] for x in range(op.shape[1])]; lim = [(x, (y.max() if bottom else y.min())) for x, y in enumerate(ys) if len(y)]
    a, b = lim[inset], lim[-1 - inset]; s = -depth if bottom else depth
    return (a[0], a[1] + s), (b[0], b[1] + s)


def main():
    stage, form, d = sys.argv[1:4]; sfx = "" if form == "base" else f"-{form}"; src = os.path.join(ROOT, f"art/characters/sora/dirs{sfx}", d)
    cfg = json.load(open(os.path.join(src, "rig/config.json"))); data = json.load(open(os.path.join(src, "rig/anim-data.json"))); clips = {c["name"]: c for c in (data["clips"] if isinstance(data, dict) else data)}
    man = json.load(open(os.path.join(stage, d, "manifest.json"))); part = {p["id"]: p for p in cfg["parts"]}; img = lambda n: Image.open(os.path.join(src, "parts", n + ".png")).convert("RGBA")
    tp, hp = part["torso"], part["hips"]; hem, belt = edge(img("torso"), True, 3, 5), edge(img("hips"), False, 5, 4); cloth, shade = TONES.get(form, TONE); touched = []
    for name, a in man["animations"].items():
        if name not in clips or name in ("RunLower", "RunPunchUpper"): continue
        w, h = a.get("frame_width", man["frame_width"]), a.get("frame_height", man["frame_height"]); org = np.array(a.get("origin_px") or man["origin_px"], float) - np.array(cfg["root"], float)
        path = os.path.join(stage, d, a["sheet"]); A = np.array(Image.open(path).convert("RGBA")); out = {}
        for i in range(a["frames"]):
            ch = clips[name]["frames"][i]["bones"]; pts = []
            for bone, p, ends in (("spine", tp, hem), ("pelvis", hp, belt)):
                M, t = world(cfg["bones"], ch, bone); rest = np.array(cfg["bones"][bone][1], float) - np.array(p["pivot"], float)
                pts.append([M @ (np.array(e, float) + rest) + t + org for e in ends])
            (hl, hr), (bl, br) = pts; mid = lambda u, v, s: (u + v) / 2 + np.array([s, 0.0])
            poly = Image.new("L", (w, h)); ImageDraw.Draw(poly).polygon([tuple(q) for q in (hl, hr, mid(hr, br, -1.5), br, bl, mid(hl, bl, 1.5))], fill=255)
            X = A[:h, i * w:i * w + w]; gap = (np.array(poly) > 0) & (X[..., 3] == 0)
            if not gap.any(): continue
            X[gap] = (*cloth, 255); empty = X[..., 3] == 0
            under = gap & (nd.shift((~gap & ~empty).astype(float), (1, 0), order=0) > 0)
            X[under | (gap & nd.binary_dilation(empty))] = (*shade, 255); out[i] = int(gap.sum())
        if out and max(out.values()) >= MIN_FILL:
            touched.append(name); print(f"{form}-{d} {name} {out}", file=sys.stderr)
            if "--apply" in sys.argv: Image.fromarray(A).save(path, optimize=True)
    print(",".join(touched))


if __name__ == "__main__": main()
