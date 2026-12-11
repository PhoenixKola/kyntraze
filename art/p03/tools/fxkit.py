"""P03 effect-element kit: ImageGen element sheets per form -> separate transparent runtime images under public/art/fx/p03/<form>/.

  python art/p03/tools/fxkit.py prompts <form> <set>        write the sheet prompts of a set (glow = additive elements on black, mat = alpha elements on magenta)
  bash   art/p03/tools/genfx.sh <form> <set>                  generate the missing sheets
  python art/p03/tools/fxkit.py extract <form> <set>        cut the 4x2 (glow) / 2x2 (mat) grid into named elements, trimmed, max side MAX px

Glow elements are drawn on black and used with ADD blending; their alpha is the brightness, so a black pixel is fully transparent and no dark box can show.
Material elements are drawn on magenta and keyed (with the magenta fringe pulled back) for NORMAL blending. Sources stay in art/p03/fx/<form>/."""
import json, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
MAX = 256
PAL = {
 "kai-f1": ("warm solar orange-gold with ember red and a white-hot core", "flickering ember flame wisps", "solar"),
 "kai-f2": ("bright gold with crackling electric white-cyan lightning and a white-hot core", "a jagged forked golden lightning bolt", "electric draconic"),
 "kai-f3": ("calm silver-white and pale cool grey-blue with a near-white core, restrained", "a thin clean silver crescent slash with trailing mist", "silver stillness"),
 "ren-f1": ("deep crimson and scarlet with an orange-red hot core", "a curved crimson claw-slash arc", "predatory crimson"),
 "ren-f2": ("ash grey and charcoal with dull smouldering orange embers and black smoke", "drifting cinder flakes and ash embers", "ashen cinder"),
 "sora-f1": ("sky blue and azure with a white core", "a single glowing light feather", "celestial azure"),
 "sora-f2": ("pearlescent pink, lavender and dusk violet with tiny white stars", "a star-lit prismatic feather with constellation sparks", "eventide constellation"),
 "vex-f1": ("violet and deep indigo with a thin magenta-white edge", "a narrow glowing violet rift slit (a cut in space)", "dimensional rift"),
 "vex-f2": ("desaturated charcoal and void black with a thin bright white rim, cold", "a dark void shard with a sharp white rim", "void exile"),
 "astra-f1": ("silver and cool teal with ivory highlights", "a small orbiting silver-teal blade fragment", "orbital gravity"),
 "astra-f2": ("molten gold and ivory with teal glints", "a curved molten-gold debris fragment", "imperial gravity"),
 "kai": ("bright cobalt blue and cyan with a white core", "a small blue comet streak", "kinetic comet"),
 "ren": ("hot orange and red with a yellow-white core", "a short orange fist-impact flare", "fiery brawler"),
 "sora": ("cyan and aqua-white with a thin teal edge", "a slim glowing cyan needle of light", "azure precision"),
 "vex": ("muted violet and steel grey with a pale lilac edge", "a thin pale violet blade-cut line", "quiet blade"),
 "astra": ("warm gold with deep violet-black gravity shadow", "a small golden crescent shard", "gravity sovereign"),
}
GLOW = ["wake", "launch", "shock", "accent", "spark", "ring", "flare", "trail"]
MAT = ["crack", "dust", "debris", "scorch"]
PROMPT_GLOW = ("Game VFX ELEMENT SHEET for a top-down 2D action game (camera looking down at about 35 degrees). Eight separate glowing energy effect elements in a clean 4 columns x 2 rows grid, "
  "each element centred in its own cell with generous empty space around it, nothing touching the cell edges or another element, on a PURE BLACK background (#000000). "
  "Style: hand-painted anime action VFX, crisp graphic shapes, bright cores fading to soft edges, no text, no numbers, no characters, no grid lines, no border. "
  "Colour palette: {pal}. Theme: {theme}. Elements in reading order: "
  "1 WAKE: a long horizontal tapered energy streak pointing RIGHT, thick bright head on the right tapering to a thin fading tail on the left; "
  "2 LAUNCH: a vertical upward eruption of energy from a small base, like a burst of force pushing off the ground, tall and narrow; "
  "3 SHOCK: a flat elliptical ground shockwave seen from above at 35 degrees (a wide ellipse, twice as wide as tall), a bright ring of force with radial streaks and a darker centre; "
  "4 ACCENT: {accent}; "
  "5 SPARK: a small sharp four-point spark star; "
  "6 RING: a thin clean elliptical energy ring (twice as wide as tall), hollow in the middle; "
  "7 FLARE: a soft vertical aura flare, taller than wide, like energy rising around a standing figure, hollow-ish centre; "
  "8 TRAIL: a small elongated energy mote pointing RIGHT, like a single particle of a trail.")
PROMPT_MAT = ("Game VFX GROUND ELEMENT SHEET for a top-down 2D action game (camera looking down at about 35 degrees, so ground shapes are ellipses twice as wide as tall). "
  "Four separate elements in a clean 2 columns x 2 rows grid, each centred in its own cell with generous empty space, nothing touching another, on a flat solid MAGENTA background (#ff00ff). "
  "Style: hand-painted anime action game art, crisp, no glow halo bleeding into the background, no text, no characters, no grid lines. Theme colours: {pal}. Elements: "
  "1 CRACK: a cracked ground impact crater decal seen from above, radiating fissures, dark cracks with {theme} light in the deepest fissures; "
  "2 DUST: a puff of displaced dust and air pushed outward along the ground, soft but well defined, light grey-brown tinted with the theme colours; "
  "3 DEBRIS: a small cluster of broken floor fragments and pebbles flying outward; "
  "4 SCORCH: a soft scorch / pressure mark on the ground, darkened ring, seen from above.")

BODY = ["seg", "segthin", "tail", "segsmall"]
ULT = ["sigil", "beam", "impact", "pillar", "slash", "orb", "shard", "nova"]
ULT_THEME = {
 "ult-kai": ("radiant gold and white-hot solar light with cobalt-blue lightning edges", "Celestial Dragonbreaker: three escalating golden dragon strikes then a directional finishing cannon", "a golden dragon-head shaped energy strike flare"),
 "ult-ren": ("deep crimson, scarlet and molten orange with black ash and a yellow-white core", "Scarlet Cataclysm: a charged contact then a heavy ground collapse", "a crimson rising lava crack geyser"),
 "ult-sora": ("azure, sky blue and white with tiny star sparkles", "Azure Event Horizon: orbiting energy orbs converge into a targeted beam", "a small azure orbiting energy blade"),
 "ult-vex": ("violet, indigo and void black with a sharp white-lilac edge", "Judgment of the Exile: marked foes are cut by dimensional judgment", "a vertical violet rift tear in space"),
 "ult-astra": ("molten gold and ivory with deep violet-black gravity shadow and teal glints", "Worldbreaker: lift everything, then bring the full weight down", "a heavy golden gravity crescent"),
 "rival-vaelor": ("burnt orange and amber with steel blue-grey and a pale gold edge", "Vaelor, a disciplined severing swordsman rival; clean precise sword cuts and severance", "a sharp amber sword-cut shard like a broken blade fragment"),
 "rival-ilyra": ("pale mint, aqua and glassy white with prismatic rainbow glints", "Ilyra, a glass oracle rival; prisms, reflections and refracted light", "a faceted glass prism crystal shard with rainbow refraction"),
 "rival-draeven": ("emerald green energy with brown stone, rubble and dark earth", "Draeven, a heavy ruin shepherd rival; hammer impacts, stone and earth", "a chunk of cracked stone rubble with green energy in the cracks"),
}
PROMPT_ULT = ("Game VFX ELEMENT SHEET for an earned ULTIMATE attack in a top-down 2D action game (camera looking down at about 35 degrees). Eight separate glowing energy effect elements in a clean 4 columns x 2 rows grid, "
  "each element centred in its own cell with generous empty space around it, nothing touching the cell edges or another element, on a PURE BLACK background (#000000). "
  "Style: hand-painted premium anime action VFX, crisp graphic shapes with clear silhouettes, bright cores fading to soft edges, no text, no numbers, no characters, no grid lines, no border. "
  "Colour palette: {pal}. Ultimate: {theme}. Elements in reading order: "
  "1 SIGIL: an ornate circular magic sigil on the ground seen from above at 35 degrees (a wide ellipse, twice as wide as tall) with runes and concentric rings, thin bright lines; "
  "2 BEAM: a long straight horizontal energy beam pointing RIGHT, uniform thick bright core with rippling edges along its whole length, slightly flared start on the left, fills the cell width; "
  "3 IMPACT: a powerful radial impact burst seen from above, sharp spikes and a bright centre, roughly round; "
  "4 PILLAR: a tall vertical column of energy rising from the ground, narrow and bright with a flared base; "
  "5 SLASH: a large curved crescent slash arc, thick in the middle and tapering to sharp tips; "
  "6 ORB: a glowing energy orb with a bright core and a soft halo; "
  "7 SHARD: {accent}; "
  "8 NOVA: a flat elliptical ground shockwave ring seen from above at 35 degrees (twice as wide as tall), bright rim, radial streaks, darker hollow centre.")

def fdir(form): d = os.path.join(HERE, "fx", form); os.makedirs(d, exist_ok=True); return d
def prompts(form, set_):
    if set_ == "ult": pal, theme, accent = ULT_THEME[form]; t = PROMPT_ULT.format(pal=pal, accent=accent, theme=theme)
    else: pal, accent, theme = PAL[form]; t = (PROMPT_GLOW if set_ == "glow" else PROMPT_MAT).format(pal=pal, accent=accent, theme=theme)
    open(os.path.join(fdir(form), f"{form}-{set_}-prompt.txt"), "w", encoding="utf8").write(t); print("prompt", form, set_)

def components(mask):
    from scipy import ndimage
    lab, n = ndimage.label(mask); return [s for s in ndimage.find_objects(lab)], lab
def extract(form, set_):
    src = os.path.join(fdir(form), f"{form}-{set_}.png"); im = np.array(Image.open(src).convert("RGB")).astype(np.float32); H, W = im.shape[:2]
    names, cols, rows = (GLOW, 4, 2) if set_ == "glow" else (ULT, 4, 2) if set_ == "ult" else (BODY, 2, 2) if set_ == "body" else (MAT, 2, 2)
    out = os.path.join(ROOT, "public", "art", "fx", "p03", form); os.makedirs(out, exist_ok=True); info = {}
    for k, name in enumerate(names):
        cx, cy = k % cols, k // cols; x0, x1, y0, y1 = int(cx * W / cols), int((cx + 1) * W / cols), int(cy * H / rows), int((cy + 1) * H / rows)
        c = im[y0:y1, x0:x1]
        if set_ in ("glow", "ult"):
            lum = c.max(axis=2); a = np.clip((lum - 10) / 245, 0, 1)
            m = a > 0.02
            rgb = np.where(a[..., None] > 0, c / np.maximum(a[..., None], 1e-3), 0); rgb = np.clip(rgb, 0, 255)   # un-premultiply: ADD of rgb*alpha reproduces the painting
        else:
            # unmix the magenta: a pixel is a blend a*fg + (1-a)*M; its magenta share is how far red and blue both exceed green
            r, g, b = c[..., 0], c[..., 1], c[..., 2]; share = np.clip((np.minimum(r - g, b - g) - 12) / 230, 0, 1)
            a = 1 - share; a[a < 0.06] = 0; M = np.array([255, 0, 255], np.float32)
            rgb = np.clip((c - (1 - a[..., None]) * M) / np.maximum(a[..., None], 1e-3), 0, 255); m = a > 0
            cast = np.clip(np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1], 0, None); rgb[..., 0] -= cast * 0.9; rgb[..., 2] -= cast * 0.9   # neutralise the remaining magenta cast ImageGen paints into soft areas
        ys, xs = np.nonzero(m)
        if len(xs) == 0: print("!! empty", form, set_, name); continue
        pad = 4; ya, yb, xa, xb = max(0, ys.min() - pad), min(c.shape[0], ys.max() + pad + 1), max(0, xs.min() - pad), min(c.shape[1], xs.max() + pad + 1)
        rgba = np.dstack([rgb[ya:yb, xa:xb], a[ya:yb, xa:xb] * 255]).astype(np.uint8); img = Image.fromarray(rgba, "RGBA")
        s = (512 if set_ == "ult" else MAX) / max(img.size); img = img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.LANCZOS) if s < 1 else img
        img.save(os.path.join(out, f"{name}.png"), optimize=True); info[name] = {"size": list(img.size), "blend": "add" if set_ in ("glow", "ult") else "normal"}
    mp = os.path.join(out, "elements.json"); old = json.load(open(mp)) if os.path.exists(mp) else {}; old.update(info); json.dump(old, open(mp, "w"), indent=1); print(form, set_, len(info))

if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "prompts": prompts(sys.argv[2], sys.argv[3])
    elif cmd == "extract": extract(sys.argv[2], sys.argv[3])
