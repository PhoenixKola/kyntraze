"""Compose clips from key poses into runtime sheets + manifests: python build_sheets.py [form...]  -> public/art/astra{,-f1,-f2}/<dir>/{manifest.json,sheets/astra_<dir>_<clip>.png}. west = mirrored east."""
import json, math, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from clips import CLIPS, TRANSFORM, SWAY_CYCLES, SWAY_HAIR_FROM, SWAY_STRENGTH
from sway import hair_colours, sway
from crown import crowned
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ROOT = os.environ.get("ASTRA_OUT_ROOT") or os.path.abspath(os.path.join(HERE, "..", "..", ".."))
FORMS = [("base", "astra"), ("dom", "astra-f1"), ("emp", "astra-f2")]; VIEWS = ("south", "east", "north")
def breathe(im, part=0.45):
    # P07 breath pose: the neutral pose with everything above `part` of her height raised 1 px (shoulders, waist, then hips: the breath rolls down); head angle and feet untouched
    a = np.array(im); ys = np.nonzero(a[:, :, 3].max(axis=1))[0]; cut = int(ys[0] + (ys[-1] - ys[0]) * part)
    b = a.copy(); b[:cut - 1] = a[1:cut]; return Image.fromarray(b)
# drawings whose view is wrong in one set -> the correct drawing of that moment: the transformed forms' first ultimate sheet faced the viewer in the north view, and their gather pose 5 was mirrored in the side view
SWAP = {("dom", "north"): {"p5_1": "p15_2", "p5_2": "p15_3", "p5_3": "p15_4", "p5_4": "p15_6"}, ("dom", "east"): {"p15_5": "p15_4"}}
SWAP[("emp", "north")] = SWAP[("dom", "north")]; SWAP[("emp", "east")] = SWAP[("dom", "east")]
def load(form, view):
    d = os.path.join(HERE, "poses", form, view, "frames"); info = json.load(open(os.path.join(d, "frames.json"))); lib = {k: (Image.open(os.path.join(d, k + ".png")).convert("RGBA"), tuple(v["anchor"])) for k, v in info.items()}
    if form == "emp": lib = {**crowned(lib, view), "bare": lib["p1_1"]}
    for a, b in SWAP.get((form, view), {}).items(): lib[a] = lib[b]
    lib.update({"p1_1" + k: (breathe(lib["p1_1"][0], part), lib["p1_1"][1]) for k, part in (("s", 0.28), ("b", 0.45), ("w", 0.6))})
    return lib
def extents(lib):
    l = r = u = dn = 0
    for im, (ax, ay) in lib.values(): l = max(l, ax); r = max(r, im.width - ax); u = max(u, ay); dn = max(dn, im.height - ay)
    return l, r, u, dn
def flash(im, k):
    a = np.array(im).astype(np.float32); m = a[..., 3] > 0; a[m, :3] = a[m, :3] + (255 - a[m, :3]) * k; return Image.fromarray(a.clip(0, 255).astype(np.uint8))
def place(canvas, im, anchor, origin, dx, dy):
    x = int(round(origin[0] + dx - anchor[0])); y = int(round(origin[1] + dy - anchor[1]))
    sx, sy = max(0, -x), max(0, -y); ex, ey = min(im.width, canvas.width - x), min(im.height, canvas.height - y)
    if ex > sx and ey > sy: canvas.alpha_composite(im.crop((sx, sy, ex, ey)), (x + sx, y + sy))
def build(only=None):
    libs = {(f, v): load(f, v) for f, _ in FORMS for v in VIEWS}
    ext = [extents(l) for l in libs.values()]; L = max(e[0] for e in ext); R = max(e[1] for e in ext); U = max(e[2] for e in ext) + 14; D = max(e[3] for e in ext) + 6   # + lift room (floating clips)
    half = int(math.ceil(max(L, R))) + 4; FW = half * 2; FH = int(U + D) + 4; origin = (half, int(U) + 2)
    print("frame", FW, FH, "origin", origin)
    for fi, (form, folder) in enumerate(FORMS):
        if only and form not in only: continue
        prev = FORMS[max(0, fi - 1)][0]
        for view in VIEWS:
            lib, plib = libs[(form, view)], libs[(prev, view)]; out = os.path.join(ROOT, "public", "art", folder, view); os.makedirs(os.path.join(out, "sheets"), exist_ok=True)
            man = {"direction": view, "frame_width": FW, "frame_height": FH, "origin_px": [float(origin[0]), float(origin[1])], "root_motion": {"baked": False, "contract": "frames are in place; Phaser owns movement, collision, hitboxes and damage; events are frame indices only"}, "animations": {}}
            hair = hair_colours(lib.get("bare", lib["p1_1"])[0])
            def sheet(name, frames, fps, loop, events, extra=None, flashes=None, srclib=None, cycles=0, hair_from=None):
                ext = []
                for i, (p, dx, dy) in enumerate(frames):
                    im, an = (srclib[i] if srclib else lib)[p]; ext.append((an[0] - dx, im.width - an[0] + dx, an[1] - dy, im.height - an[1] + dy))   # left, right, above, below the ground point
                cl = int(math.ceil(max(e[0] for e in ext))) + 1; cr = int(math.ceil(max(e[1] for e in ext))) + 1; ca = int(math.ceil(max(e[2] for e in ext))) + 3; cb = int(math.ceil(max(e[3] for e in ext))) + 3
                cr = min(cr, 4096 // len(frames) - cl)   # a strip must fit one 4096 px texture; only the empty front margin of the long ultimate is cut
                cfw, cfh, co = cl + cr, ca + cb, (cl, ca)
                strip = Image.new("RGBA", (cfw * len(frames), cfh), (0, 0, 0, 0))
                for i, (p, dx, dy) in enumerate(frames):
                    im, an = (srclib[i] if srclib else lib)[p]
                    if flashes and flashes.get(i): im = flash(im, flashes[i])
                    if cycles: im = sway(im, an, 2 * math.pi * cycles * i / len(frames), view, hair, SWAY_STRENGTH.get(name, 1.0), hair_from)
                    c = Image.new("RGBA", (cfw, cfh), (0, 0, 0, 0)); place(c, im, an, co, dx, dy); strip.alpha_composite(c, (i * cfw, 0))
                fn = f"sheets/astra_{view}_{name.lower()}.png"; strip.save(os.path.join(out, fn), optimize=True)
                a = {"sheet": fn, "frames": len(frames), "fps": fps, "loop": loop, "duration_s": round(len(frames) / fps, 4), "blender_action": name, "events": events, "frame_width": cfw, "frame_height": cfh, "origin_px": [float(co[0]), float(co[1])]}
                a.update(extra or {}); man["animations"][name] = a
            for name, c in CLIPS.items():
                sheet(name, c["frames"], c["fps"], c["loop"], c["events"], {"terminal": c["terminal"]} if "terminal" in c else None, cycles=SWAY_CYCLES.get(name, 0), hair_from=SWAY_HAIR_FROM.get(name))
            T = TRANSFORM; pre, post = T["pre"], T["post"]; frames = pre + post; srcs = [plib] * len(pre) + [lib] * len(post)
            fl = {len(pre): 0.85, len(pre) + 1: 0.55, len(pre) + 2: 0.25, len(pre) - 1: 0.35}
            sheet("Transform", frames, T["fps"], False, T["events"](len(pre)), flashes=fl, srclib=srcs)
            idle = man["animations"]["Idle"]; man["frame_width"], man["frame_height"], man["origin_px"] = idle["frame_width"], idle["frame_height"], idle["origin_px"]
            json.dump(man, open(os.path.join(out, "manifest.json"), "w"), indent=1)
    # west = mirrored east
    for form, folder in FORMS:
        if only and form not in only: continue
        src = os.path.join(ROOT, "public", "art", folder, "east"); out = os.path.join(ROOT, "public", "art", folder, "west"); os.makedirs(os.path.join(out, "sheets"), exist_ok=True)
        m = json.load(open(os.path.join(src, "manifest.json"))); m["direction"] = "west"; m["origin_px"][0] = m["frame_width"] - m["origin_px"][0]
        for n, a in m["animations"].items():
            fn = a["sheet"].replace("_east_", "_west_"); im = Image.open(os.path.join(src, a["sheet"])); W = a["frame_width"]; strip = Image.new("RGBA", im.size)
            for i in range(a["frames"]): strip.paste(im.crop((i * W, 0, (i + 1) * W, im.height)).transpose(Image.FLIP_LEFT_RIGHT), (i * W, 0))
            strip.save(os.path.join(out, fn), optimize=True); a["sheet"] = fn; a["origin_px"][0] = a["frame_width"] - a["origin_px"][0]
        json.dump(m, open(os.path.join(out, "manifest.json"), "w"), indent=1)
if __name__ == "__main__": build(sys.argv[1:] or None)
