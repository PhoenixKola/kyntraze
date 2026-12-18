"""P03 pose kit: ImageGen full-body key-pose sheets for any existing hero form -> native-scale frames -> runtime clips merged into public/art/<folder>/<view>/manifest.json.

  python art/p03/tools/posekit.py ref <folder> <view>                 identity reference (existing Idle/Run/Dash frames, x4 nearest, on magenta)
  python art/p03/tools/posekit.py prompts <folder> <view> <set>       write the pose-sheet prompts of a set (see SETS)
  bash   art/p03/tools/gen.sh <folder> "<views>" <set>                generate every missing sheet of the set
  python art/p03/tools/posekit.py extract <folder> <view> <set>       sheets -> frames/<set>_<sheet>_<n>.png + frames.json (anchor = ground point under the figure)
  python art/p03/tools/posekit.py build <folder> <set>                compose the set's clips for south/east/north (west = mirrored east) into the live manifests

Scale and palette come from the form's own approved sheets: a figure is reduced so its upright reference pose matches the Idle height of that form and view, and every
pixel is mapped onto that form's palette, so a new clip can sit beside the original clips without a size or colour jump. Source sheets, prompts and frames stay here."""
import importlib.util, json, math, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))          # art/p03
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
KX = os.path.join(ROOT, "art", "characters", "kai", "base", "production-south-candidate", "tools", "extract.py")
spec = importlib.util.spec_from_file_location("kx", KX); kx = importlib.util.module_from_spec(spec); spec.loader.exec_module(kx)
VIEWS = ("south", "east", "north")
VIEW_DESC = {"south": "in the SOUTH view (three-quarter front view, the character faces the viewer, exactly like the attached south reference)",
             "east": "in pure SIDE PROFILE facing RIGHT (exactly like the attached side reference)",
             "north": "in the NORTH view (seen from behind, exactly like the attached back reference)"}
FWD = {"south": "toward the viewer (foreshortened, the head and leading fist nearest the viewer, the legs trailing up and behind)", "east": "to the RIGHT", "north": "away from the viewer (seen from behind, the head and leading arm furthest away, the legs trailing toward the viewer)"}

IDENT = {
 "kai-f1": "KAI in his FLAREBOUND form: a young martial artist with spiky golden-blond hair, a dark charcoal gi jacket with white trim, wide grey trousers with darker stripes, an orange sash belt, white hand wraps and dark boots",
 "kai-f2": "KAI in his COMETHEART form: a young martial artist with tall bright-gold spiky hair, a dark charcoal gi jacket with white trim, wide grey trousers with darker stripes, an orange sash belt, white hand wraps and dark boots",
 "kai-f3": "KAI in his STILLFIRE APEX form: a young martial artist with silver-white spiky hair, an open dark charcoal gi showing the chest, wide grey trousers, an orange sash belt, white hand wraps and dark boots; calm and composed",
 "ren-f1": "REN in his CRIMSON ASCENDANT form: a lean fighter with spiky crimson-red hair, a dark red and black brawler outfit with straps, red bracers and dark red boots; predatory and aggressive",
 "ren-f2": "REN in his ASHEN ECLIPSE form: a lean fighter with long wild dark auburn hair, a ragged ash-white and black brawler outfit with bandages and dark boots; feral, low and wide",
 "sora-f1": "SORA in her AZURE SOVEREIGN form: a young fighter with spiky electric-blue hair, a dark navy bodysuit with white stripe lines and white gloves; graceful and precise",
 "sora-f2": "SORA in her EVENTIDE SERAPH form: a young fighter with spiky pale pink-lavender hair, a violet bodysuit with white stripe lines and white gloves; serene and majestic",
 "vex-f1": "VEX in his RIFTBOUND form: a fighter with spiky violet hair, a dark navy armoured outfit with silver bracers and a short blade; weighty and guarded",
 "vex-f2": "VEX in his VOIDHEART EXILE form: a fighter with long silver-grey hair, a desaturated grey and black armoured outfit and a short blade; weightless and cold",
 "astra-f1": "ASTRA in her ASTRAL DOMINION form: a sovereign woman with silver-white hair with deep teal tips, a black and ivory coat-gown with gold trim and a small halo ornament; poised and ordered",
 "astra-f2": "ASTRA in her SINGULARITY EMPRESS form: a sovereign woman with molten-gold hair fading to ivory, a regal gold and ivory armoured gown with teal accents and a fractured halo crown; monumental and majestic",
}
PRE = ("Pixel-art KEY-POSE SHEET of ONE existing game character for a top-down action game (the camera looks down at about 35 degrees). Attached: the character's own approved pixel sprites magnified 4x "
       "(identity, scale, palette and pixel style: chunky pixel blocks, thin dark outline, 3-4 tone cel shading, limited palette, no anti-aliasing). Keep the identity EXACTLY: same face, hair shape and colour, costume, proportions and palette. "
       "Draw {ident}, full body {view}, EIGHT different poses in a clean 4 columns x 2 rows grid (reading order 1-4 top row, 5-8 bottom row), every figure the same size as the reference sprites, "
       "same pixel-block size, the whole figure including hair and cloth fully inside its cell, all on flat solid magenta #ff00ff with generous clear gaps, no pose touching another. "
       "The figure ONLY: no energy effects, no aura, no glow, no motion lines, no speed lines, no ground shadow, no grid lines, no numbers, no labels, no text, no watermark. Poses in order: ")
SETS = {
 # flight: A = lift / airborne loop / bank, B = brake / descent / slam / landing / air casts
 "fly": [
  "1 GATHER: deep crouch on the ground, knees bent, fists clenched beside the hips, leaning slightly forward, about to launch upward; "
  "2 LAUNCH: springing upward, feet just leaving the ground, one knee driven up, both arms thrust down and back at the sides, body stretched tall; "
  "3 RISE: airborne and rising, legs tucked under the body with knees bent, arms opening outward at shoulder height, hair and clothes pushed downward by the rise; "
  "4 HOVER A: floating upright in the air, legs relaxed and slightly bent hanging below with the toes pointing down, arms held loosely ready at the sides, hair and clothes floating gently; "
  "5 HOVER B: the same floating pose a moment later, shoulders slightly lifted, one leg bent a little more, hair and clothes drifting the other way; "
  "6 CRUISE A: flying fast {fwd}, the whole body leaning forward about 40 degrees, one fist leading forward, the other arm drawn back along the body, legs trailing together, clothes and hair streaming back; "
  "7 CRUISE B: the same flying lean a moment later, legs slightly apart, clothes snapping back further, strong forward intent; "
  "8 BANK: flying and turning hard, the body tilted strongly to one side into the turn, legs swung outward, one arm stretched out for balance.",
  "1 BRAKE: stopping hard in the air, body tilted back, legs swung forward, arms thrown back, hair whipping forward; "
  "2 DESCEND: dropping feet-first toward the ground, knees drawn up, arms raised above shoulder height, hair and clothes streaming upward; "
  "3 SLAM DRIVE: plunging down into an attack, one fist raised high about to hammer the ground, body compact and coiled; "
  "4 SLAM CONTACT: crouched low on the ground right after the impact, one fist planted on the ground, the other arm swept back, knees deeply bent, feet wide; "
  "5 SAFE LANDING: just touched down softly, knees bent absorbing the landing, arms out to the sides for balance; "
  "6 RECOVER: rising from the landing crouch back into a fighting stance, fists up; "
  "7 AIR CAST: floating in the air, one palm thrust forward casting, the other hand at the chest, legs hanging relaxed; "
  "8 HOVER (calibration figure, exactly the same size as the other figures): floating upright in the air, legs relaxed and slightly bent hanging below with the toes pointing down, arms held loosely ready at the sides.",
 ],
}
# Pass D2: airborne combat, one sheet per form and view. The strikes are the form's own auto beats; {a1}..{a4} come from AIR_STRIKES.
SETS["air"] = [
  "1 AIR STRIKE A: airborne, {a1}, the legs hanging bent below the body (never planted), hair and clothes lifted; "
  "2 AIR STRIKE B: airborne, {a2}, legs hanging bent below; "
  "3 AIR STRIKE C: airborne, {a3}, legs hanging bent below; "
  "4 AIR FINISHER: airborne, {a4}; "
  "5 AIR BRACED CAST: floating, both palms thrust forward {fwd} side by side at chest height bracing a powerful blast, elbows locked, shoulders set, legs drawn up and braced; "
  "6 AIR THROW CAST: floating, one arm flung forward {fwd} from the shoulder releasing a projectile, the other arm pulled back, torso twisted into the throw, legs hanging; "
  "7 DIVE: plunging diagonally down toward the ground {fwd}, body compact and angled head-forward, knees tucked, one fist leading, hair and clothes streaming back and up; "
  "8 HOVER (calibration figure, exactly the same size as the other figures): floating upright in the air, legs relaxed and slightly bent hanging below with the toes pointing down, arms held loosely ready at the sides.",
]
AIR_STRIKES = {
 "kai-f1": ("a straight right punch driven forward {fwd} with the whole shoulder, the left fist pulled back to the hip", "a left open-palm strike thrust forward {fwd}, fingers up, the right fist chambered at the hip",
            "a right hook punch with the torso twisted hard into it", "a rising right uppercut, the fist driven high above the head, the body stretched upward, one knee lifted, the left arm swept down"),
 "kai-f2": ("a right clawed-hand fang strike slashing diagonally forward {fwd}, fingers curled like fangs", "a left clawed-hand fang slash crossing the other way, the right hand pulled back",
            "a low right clawed fang strike under the guard, shoulder driven forward", "a dragonfist: both fists locked together and hammered forward {fwd} with a heavy shoulder drive, the body leaning hard into it"),
 "kai-f3": ("an economical right palm strike straight forward {fwd}, the body upright and calm, the left hand relaxed at the chest", "a precise left two-finger strike forward {fwd}, the right hand resting behind the back",
            "a right palm push at chest height, minimal motion, perfectly balanced", "a calm final palm strike fully extended forward {fwd}, the other hand behind the back, perfectly still and composed"),
}
FLAVOUR = {
 "kai-f1": "Movement character: explosive solar power, heroic and forceful.", "kai-f2": "Movement character: aggressive spearhead, forceful shoulders, crackling speed.", "kai-f3": "Movement character: calm, effortless, minimal wasted motion, precise.",
 "ren-f1": "Movement character: athletic predatory leaps, crouched and aggressive.", "ren-f2": "Movement character: lower, wider, feral pounces.", "sora-f1": "Movement character: graceful, arms opening like a celestial dancer.",
 "sora-f2": "Movement character: serene, elevated, elegant hand gestures.", "vex-f1": "Movement character: weighty, angled guard, controlled.", "vex-f2": "Movement character: weightless, cold, stable floating posture.",
 "astra-f1": "Movement character: poised, ordered, sovereign; the long coat-gown flows.", "astra-f2": "Movement character: monumental and majestic; the gown, hair and crown move with momentum.",
}

def pdir(folder, view): d = os.path.join(HERE, "poses", folder, view); os.makedirs(d, exist_ok=True); return d
def manifest(folder, view): return json.load(open(os.path.join(ROOT, "public", "art", folder, view, "manifest.json")))
def clip_frames(folder, view, clip):
    m = manifest(folder, view); a = m["animations"][clip]; W, H = a.get("frame_width", m["frame_width"]), a.get("frame_height", m["frame_height"])
    im = Image.open(os.path.join(ROOT, "public", "art", folder, view, a["sheet"])).convert("RGBA"); return [im.crop((i * W, 0, (i + 1) * W, H)) for i in range(a["frames"])]
def bbox(im): a = np.array(im)[..., 3] > 0; ys, xs = np.nonzero(a); return (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)

def ref(folder, view):
    """identity reference: Idle 0, Run 2, Dash 4 of this form and view, plus the Idle of the other two views, x4 nearest, on magenta"""
    picks = [(view, "Idle", 0), (view, "Run", 2), (view, "Dash", 4)] + [(v, "Idle", 0) for v in VIEWS if v != view]
    tiles = []
    for v, c, i in picks:
        fr = clip_frames(folder, v, c); im = fr[min(i, len(fr) - 1)]; b = bbox(im); tiles.append(im.crop(b))
    S = 4; W = sum(t.width * S + 40 for t in tiles) + 40; H = max(t.height for t in tiles) * S + 80
    out = Image.new("RGB", (W, H), (255, 0, 255)); x = 40
    for t in tiles:
        big = t.resize((t.width * S, t.height * S), Image.NEAREST); out.paste(big, (x, H - 40 - big.height), big); x += big.width + 40
    p = os.path.join(pdir(folder, view), "ref.png"); out.save(p); print("ref", p, out.size); return p

def prompts(folder, view, set_):
    d = pdir(folder, view)
    for i, s in enumerate(SETS[set_], 1):
        if set_ == "air": s = s.format(a1=AIR_STRIKES[folder][0], a2=AIR_STRIKES[folder][1], a3=AIR_STRIKES[folder][2], a4=AIR_STRIKES[folder][3], fwd="{fwd}")
        txt = PRE.format(ident=IDENT[folder], view=VIEW_DESC[view]) + s.replace("{fwd}", FWD[view]) + " " + FLAVOUR.get(folder, "")
        open(os.path.join(d, f"{folder}-{view}-{set_}{i}-prompt.txt"), "w", encoding="utf8").write(txt)
    print("prompts", d, len(SETS[set_]))

def palette(folder, view, n=48):
    px = []
    for c in ("Idle", "Run", "Dash"):
        for im in clip_frames(folder, view, c)[:4]: a = np.array(im); px.append(a[a[..., 3] > 0][:, :3])
    px = np.concatenate(px); q = Image.fromarray(px.reshape(1, -1, 3), "RGB").quantize(colors=n, method=Image.Quantize.MEDIANCUT)
    pv = q.getpalette()[:n * 3]; k = len(pv) // 3; return np.array(pv[:k * 3], np.int32).reshape(k, 3)

def groups(mask, dilate=11):
    from PIL import ImageFilter
    d = np.array(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(dilate))) > 0; out = []
    for b in kx.components(d):
        x0, y0, x1, y1 = (int(v) for v in b[:4]); sub = mask[y0:y1, x0:x1]; ys, xs = np.nonzero(sub)
        if len(xs): out.append((x0 + int(xs.min()), y0 + int(ys.min()), x0 + int(xs.max()) + 1, y0 + int(ys.max()) + 1))
    return out

def cells(path):
    rgb = np.array(Image.open(path).convert("RGB")); H, W = rgb.shape[:2]; cw, ch = W / 4, H / 2; mask = ~kx.background(rgb); out = {}
    gs = groups(mask); big = [b for b in gs if (b[2] - b[0]) * (b[3] - b[1]) >= 2500]; small = [b for b in gs if (b[2] - b[0]) * (b[3] - b[1]) < 2500]
    def dist(a, b): return max(0, max(a[0], b[0]) - min(a[2], b[2])) + max(0, max(a[1], b[1]) - min(a[3], b[3]))
    for sm in small:
        if not big: break
        j = min(range(len(big)), key=lambda i: dist(sm, big[i]))
        if dist(sm, big[j]) < 40: b = big[j]; big[j] = (min(b[0], sm[0]), min(b[1], sm[1]), max(b[2], sm[2]), max(b[3], sm[3]))
    for b in big:
        cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; k = int(cy // ch) * 4 + int(cx // cw)
        out[k] = b if k not in out else (min(out[k][0], b[0]), min(out[k][1], b[1]), max(out[k][2], b[2]), max(out[k][3], b[3]))
    return rgb, mask, out

REF_POSE = {"fly": {1: 3, 2: 7}, "air": {1: 7}}   # per sheet: the cell (0-based) of the calm hover every sheet carries, so each sheet is scaled on its own (ImageGen drifts by up to ~15% between sheets)
def extract(folder, view, set_):
    d = pdir(folder, view); od = os.path.join(d, "frames"); os.makedirs(od, exist_ok=True); jp = os.path.join(od, "frames.json")
    info = json.load(open(jp)) if os.path.exists(jp) else {}; pal = palette(folder, view)
    idle_h = bbox(clip_frames(folder, view, "Idle")[0])[3] - bbox(clip_frames(folder, view, "Idle")[0])[1]
    for s in range(1, len(SETS[set_]) + 1):
        path = os.path.join(d, f"{folder}-{view}-{set_}{s}.png")
        if not os.path.exists(path): print("missing", path); continue
        rgb, mask, cs = cells(path); H, W = rgb.shape[:2]; rc = cs[REF_POSE[set_][s]]
        scale = (rc[3] - rc[1]) / (idle_h * 1.04); print(folder, view, f"sheet {s}", "idle", idle_h, "hover", rc[3] - rc[1], "scale", round(scale, 3))   # a hanging hover is about 4% taller than the planted idle stance
        if len(cs) != 8: print(f"!! {path}: {len(cs)} figures")
        for k in sorted(cs):
            b = cs[k]; pad = 4; x0, y0, x1, y1 = max(0, b[0] - pad), max(0, b[1] - pad), min(W, b[2] + pad), min(H, b[3] + pad)
            nat = kx.to_native(rgb[y0:y1, x0:x1].copy(), (scale, scale), pal); m = nat[..., 3] > 0
            if not m.any(): continue
            ys, xs = np.nonzero(m); nat = nat[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
            band = nat[int(nat.shape[0] * .3):int(nat.shape[0] * .7), :, 3] > 0; bx = np.nonzero(band.any(0))[0]
            ax = float(bx.mean()) if len(bx) else nat.shape[1] / 2; ay = float(nat.shape[0])
            name = f"{set_}{s}_{k + 1}"; Image.fromarray(nat).save(os.path.join(od, name + ".png")); info[name] = {"anchor": [round(ax, 1), round(ay, 1)], "size": [nat.shape[1], nat.shape[0]]}
    json.dump(info, open(jp, "w"), indent=1); print(folder, view, len(info), "frames")

# ---------------------------------------------------------------- clips
def seq(*items):
    out = []
    for it in items: out += [(it[0], it[2] if len(it) > 2 else 0, it[3] if len(it) > 3 else 0)] * it[1]
    return out
CLIPS = {"fly": {
 # lift / airborne poses are drawn with their feet at the frame origin; the renderer raises the whole body by the flight lift
 "FlyRise": dict(fps=18, loop=False, frames=seq(("fly1_1", 3), ("fly1_2", 2, 0, -2), ("fly1_3", 3, 0, -4), ("fly1_4", 2, 0, -4)), events={"coil": 0, "release": 3, "airborne": 5, "settle": 8}),
 "FlyHover": dict(fps=8, loop=True, frames=seq(("fly1_4", 4), ("fly1_5", 4)), events={}),
 "FlyCruise": dict(fps=10, loop=True, frames=seq(("fly1_6", 3), ("fly1_7", 3)), events={}),
 "FlyBank": dict(fps=10, loop=True, frames=seq(("fly1_8", 4)), events={}),
 "FlyBrake": dict(fps=10, loop=False, frames=seq(("fly2_1", 4)), events={}),
 "FlyDescend": dict(fps=12, loop=False, frames=seq(("fly2_2", 3)), events={}),
 "FlySlam": dict(fps=20, loop=False, frames=seq(("fly2_3", 2, 0, -6), ("fly2_4", 5), ("fly2_6", 4)), events={"release": 2, "impact": 2, "recover_start": 7, "interruptible_from": 9}),
 "FlyLand": dict(fps=18, loop=False, frames=seq(("fly2_2", 1, 0, -3), ("fly2_5", 4), ("fly2_6", 3)), events={"touchdown": 1, "recover_start": 5, "interruptible_from": 6}),
 "FlyCast": dict(fps=10, loop=True, frames=seq(("fly2_7", 3), ("fly2_7", 3, 0, -1)), events={}),
}, "air": {
 # Pass D2: one frame per auto beat (the animator shows the frame of the beat that fired), a braced and a thrown air cast, the dive into a ground move
 "FlyStrike": dict(fps=10, loop=False, frames=seq(("air1_1", 1), ("air1_2", 1), ("air1_3", 1), ("air1_4", 1)), events={"b0": 0, "b1": 1, "b2": 2, "b3": 3}),
 "FlyBrace": dict(fps=10, loop=True, frames=seq(("air1_5", 3), ("air1_5", 3, 0, -1)), events={}),
 "FlyThrow": dict(fps=10, loop=True, frames=seq(("air1_6", 3), ("air1_6", 3, 0, -1)), events={}),
 "FlyDive": dict(fps=12, loop=False, frames=seq(("air1_7", 3)), events={}),
}}
def load(folder, view):
    d = os.path.join(HERE, "poses", folder, view, "frames"); info = json.load(open(os.path.join(d, "frames.json")))
    return {k: (Image.open(os.path.join(d, k + ".png")).convert("RGBA"), tuple(v["anchor"])) for k, v in info.items()}
def place(canvas, im, anchor, origin, dx, dy):
    x = int(round(origin[0] + dx - anchor[0])); y = int(round(origin[1] + dy - anchor[1])); canvas.alpha_composite(im, (x, y))
def build(folder, set_):
    stem = folder.split("-")[0]
    for view in VIEWS:
        lib = load(folder, view); out = os.path.join(ROOT, "public", "art", folder, view); m = manifest(folder, view)
        for name, c in CLIPS[set_].items():
            ext = [(lib[p][1][0] - dx, lib[p][0].width - lib[p][1][0] + dx, lib[p][1][1] - dy, lib[p][0].height - lib[p][1][1] + dy) for p, dx, dy in c["frames"]]
            cl, cr = int(math.ceil(max(e[0] for e in ext))) + 1, int(math.ceil(max(e[1] for e in ext))) + 1; ca, cb = int(math.ceil(max(e[2] for e in ext))) + 2, int(math.ceil(max(e[3] for e in ext))) + 2
            fw, fh = cl + cr, ca + cb; strip = Image.new("RGBA", (fw * len(c["frames"]), fh), (0, 0, 0, 0))
            for i, (p, dx, dy) in enumerate(c["frames"]):
                cell = Image.new("RGBA", (fw, fh), (0, 0, 0, 0)); place(cell, lib[p][0], lib[p][1], (cl, ca), dx, dy); strip.alpha_composite(cell, (i * fw, 0))
            fn = f"sheets/{stem}_{view}_{name.lower()}.png"; strip.save(os.path.join(out, fn), optimize=True)
            m["animations"][name] = {"sheet": fn, "frames": len(c["frames"]), "fps": c["fps"], "loop": c["loop"], "duration_s": round(len(c["frames"]) / c["fps"], 4), "blender_action": name, "events": c["events"],
                                     "frame_width": fw, "frame_height": fh, "origin_px": [float(cl), float(ca)], "source": f"art/p03/poses/{folder}/{view} (P03 ImageGen key poses, posekit.py)"}
        json.dump(m, open(os.path.join(out, "manifest.json"), "w"), indent=1)
    # west = mirrored east, for the new clips only
    src = os.path.join(ROOT, "public", "art", folder, "east"); dst = os.path.join(ROOT, "public", "art", folder, "west"); me = manifest(folder, "east"); mw = manifest(folder, "west")
    for name in CLIPS[set_]:
        a = dict(me["animations"][name]); fn = a["sheet"].replace("_east_", "_west_"); im = Image.open(os.path.join(src, a["sheet"])); W = a["frame_width"]; strip = Image.new("RGBA", im.size)
        for i in range(a["frames"]): strip.paste(im.crop((i * W, 0, (i + 1) * W, im.height)).transpose(Image.FLIP_LEFT_RIGHT), (i * W, 0))
        strip.save(os.path.join(dst, fn), optimize=True); a["sheet"] = fn; a["origin_px"] = [W - a["origin_px"][0], a["origin_px"][1]]; mw["animations"][name] = a
    json.dump(mw, open(os.path.join(dst, "manifest.json"), "w"), indent=1); print("built", folder, set_)

if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "ref": ref(sys.argv[2], sys.argv[3])
    elif cmd == "prompts": prompts(sys.argv[2], sys.argv[3], sys.argv[4])
    elif cmd == "extract": extract(sys.argv[2], sys.argv[3], sys.argv[4])
    elif cmd == "build": build(sys.argv[2], sys.argv[3])
