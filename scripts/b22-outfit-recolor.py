"""Builds the in-run sprite sets for the 10 outfits by palette-remapping the hero sheets (same frames, same pixel art): signature accent colour -> outfit secondary, dark cloth -> colourised toward outfit primary, skin / bandages / outlines untouched. Output: public/art/outfits/<outfitId>/<set>/ (set = kai, kai-f1, kai-f2, kai-f3, ren, ren-f1, sora, sora-f1, vex, vex-f1), manifests copied, PNGs palette-quantised. Usage: python scripts/b22-outfit-recolor.py [outfitId ...]"""
import os, sys, shutil
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); A = os.path.join(ROOT, "public", "art")
def hx(c): return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32) / 255.0
def rgb2hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; mx = a.max(-1); mn = a.min(-1); d = mx - mn + 1e-9
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60.0
    return h, np.where(mx > 0, (mx - mn) / (mx + 1e-9), 0), mx
def hsv2rgb(h, s, v):
    hh = (h % 360) / 60.0; i = np.floor(hh).astype(int) % 6; f = hh - np.floor(hh); p = v * (1 - s); q = v * (1 - f * s); t = v * (1 - (1 - f) * s)
    out = np.zeros(h.shape + (3,), dtype=np.float32)
    for k, (rr, gg, bb) in enumerate([(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)]):
        m = i == k; out[..., 0] = np.where(m, rr, out[..., 0]); out[..., 1] = np.where(m, gg, out[..., 1]); out[..., 2] = np.where(m, bb, out[..., 2])
    return out
OUTFITS = {   # id: (hero, primary, secondary)   [palette from src/b22/cosmetics.ts]
  "kai_circuit_vanguard": ("kai", "#5a6b7a", "#9fe8ff"), "kai_celestial_wanderer": ("kai", "#e8dcc0", "#c9a24a"),
  "ren_ironheart_bruiser": ("ren", "#7a2b2b", "#c0c0c8"), "ren_ember_ronin": ("ren", "#2b2224", "#ff7a3d"),
  "sora_azure_artificer": ("sora", "#2d4a7a", "#8fe0ff"), "sora_skybound_oracle": ("sora", "#d6e4ff", "#7a8cd6"),
  "vex_oathkeepers_ruin": ("vex", "#3a2d5a", "#d8d0ff"), "vex_eclipse_nomad": ("vex", "#2a2a3a", "#7a5cc8"),
  "astra_tideglass_keeper": ("astra", "#2a8088", "#c9ccd8"), "astra_duskfall_regent": ("astra", "#9c2f3a", "#e08a45")}
LEATHER = {"astra_tideglass_keeper": "#33405a", "astra_duskfall_regent": "#2c2430"}
SETS = {"kai": ["kai", "kai-f1", "kai-f2", "kai-f3"], "ren": ["ren", "ren-f1"], "sora": ["sora", "sora-f1"], "vex": ["vex", "vex-f1"], "astra": ["astra", "astra-f1"]}
def remap_astra(a, prim, sec, cell):
    """cream coat cloth -> primary, gold trim -> secondary, brown leather -> the outfit's leather; skin, hair, the white streak and the teal lining stay.
    Her skin highlights share their colours with the cloth and the trim, so place, brightness and shape decide: nothing within her head is cloth, a cloth patch is brighter than her hands and not wrapped in skin, trim is a thin warm line. `cell` = frame size"""
    from scipy import ndimage as nd
    al = a[..., 3]; on = al > 0.03; h, s, v = rgb2hsv(a[..., :3]); oid = next(k for k, o in OUTFITS.items() if o[0] == "astra" and np.allclose(hx(o[1]), prim)); lea = hx(LEATHER[oid]); warm = on & (h > 14) & (h < 46); E = np.ones((3, 3), bool)
    flesh = warm & (s > 0.335) & (s < 0.56) & (v > 0.84); blob = nd.binary_dilation(nd.binary_opening(flesh, np.ones((3, 3), bool)), E) & flesh
    core = warm & (s > 0.15) & (s < 0.335) & (v > 0.86); lab, n = nd.label(core, E); cloth = np.zeros_like(core)
    for i, sl in enumerate(nd.find_objects(lab), 1):
        sl = tuple(slice(max(0, q.start - 1), q.stop + 1) for q in sl); m = lab[sl] == i; size = int(m.sum())
        if size < 9 or v[sl][m].mean() < (0 if size >= 70 else 0.908 if size >= 46 else 0.922): continue
        cy, cx = sl[0].start + np.nonzero(m)[0].mean(), sl[1].start + np.nonzero(m)[1].mean(); fy, fx = int(cy // cell[1]) * cell[1], int(cx // cell[0]) * cell[0]
        if cy - fy - np.nonzero(on[fy:fy + cell[1], fx:fx + cell[0]].any(1))[0][0] < 40: continue
        ring = nd.binary_dilation(m, E) & ~m & on[sl]
        if (blob[sl] & ring).sum() < 0.3 * max(1, ring.sum()): cloth[sl] |= m
    shade = on & ~blob & (((warm & (s < 0.42) & (v > 0.45)) | ((s < 0.17) & (v > 0.84))))
    for _ in range(4): cloth |= shade & (nd.convolve(cloth.astype(np.int8), np.ones((3, 3), np.int8)) >= 3)
    near = nd.binary_dilation(cloth, E, iterations=2); trim = warm & (s > 0.56) & (v > 0.45) | (warm & (s > 0.4) & (v > 0.6) & near & ~blob)
    leather = on & ~cloth & ~trim & ((h < 40) | (h > 350)) & (s > 0.13) & (s < 0.48) & (v > 0.16) & (v < 0.52)
    out = a[..., :3].copy()
    for m, c, top in ((leather, lea, 0.4), (trim, sec, 0.9), (cloth, prim, 0.95)): out = np.where(m[..., None], np.clip(c[None, None, :] * np.clip((v / top) ** 1.5, 0.2, 1.4)[..., None], 0, 1), out)
    return Image.fromarray((np.dstack([out, al]) * 255 + 0.5).astype(np.uint8), "RGBA")
def remap(img, hero, prim, sec, cell=None):
    if hero == "astra": return remap_astra(np.array(img, dtype=np.float32) / 255.0, prim, sec, cell or img.size)
    a = np.array(img, dtype=np.float32) / 255.0; al = a[..., 3]; h, s, v = rgb2hsv(a[..., :3])
    if hero == "kai": acc = (h > 28) & (h < 60) & (s > 0.62) & (v > 0.35)
    elif hero == "ren": acc = ((h >= 335) | (h <= 12)) & (s > 0.52) & (v > 0.12)
    elif hero == "sora": acc = (h > 185) & (h < 255) & (s > 0.4) & (v > 0.3)
    else: acc = (h > 262) & (h < 292) & (s > 0.45) & (v > 0.38)   # Vex: violet scarf / rift glow
    sh, ss, sv = rgb2hsv(sec[None, None, :]); sh, ss = float(sh[0, 0]), float(ss[0, 0])
    acc_rgb = hsv2rgb(np.full(h.shape, sh, np.float32), np.clip(np.maximum(s * 0.8, ss * 0.85), 0, 1), np.clip(v * 1.0 + (1 - v) * 0.15 * (sv[0, 0] > 0.8), 0, 1))
    below = ~((h > 150) & (h < 235) & (v < 0.5)) if hero == "kai" else np.ones(h.shape, bool)
    if hero == "vex": s = np.where((h > 225) & (h < 262) & (v < 0.72), np.minimum(s, 0.2), s)   # indigo coat cloth counts as recolourable cloth   # Kai's teal-black hair stays untouched
    body = (~acc) & (s < 0.28) & (v > 0.08) & (v < 0.86) & below
    k = np.clip(v / 0.42, 0.3, 1.7)[..., None]; col = np.clip(prim[None, None, :] * k, 0, 1)
    out = a[..., :3].copy(); out = np.where(body[..., None], out * 0.2 + col * 0.8, out); out = np.where(acc[..., None], acc_rgb, out)
    return Image.fromarray((np.dstack([out, al]) * 255 + 0.5).astype(np.uint8), "RGBA")
def save_q(im, path):
    a = np.array(im); alpha = a[..., 3] > 8; q = Image.fromarray(a[..., :3]).quantize(colors=96, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGB")
    out = np.dstack([np.array(q), np.where(alpha, 255, 0).astype(np.uint8)]); Image.fromarray(out, "RGBA").quantize(colors=128, method=Image.FASTOCTREE, dither=Image.NONE).save(path, optimize=True)
ONLY = [k for k in os.environ.get("B22_ONLY", "").lower().split(",") if k]
def run(oid):
    hero, p, sc = OUTFITS[oid]; prim, sec = hx(p), hx(sc); n = 0
    for st in SETS[hero]:
        src = os.path.join(A, st); dst = os.path.join(A, "outfits", oid, st)
        for root, _, files in os.walk(src):
            out = os.path.join(dst, os.path.relpath(root, src)); os.makedirs(out, exist_ok=True)
            for f in files:
                sp, dp = os.path.join(root, f), os.path.join(out, f)
                if ONLY and f.lower().endswith(".png") and not any(k in f.lower() for k in ONLY): continue   # B25.1: B22_ONLY=kick,glide,dive recolours just the new clips (manifests are always re-copied)
                if f.lower().endswith(".png"): save_q(remap(Image.open(sp).convert("RGBA"), hero, prim, sec), dp); n += 1
                else: shutil.copyfile(sp, dp)
    print(oid, n, "png")
if __name__ == "__main__":
    for oid in (sys.argv[1:] or list(OUTFITS)): run(oid)
