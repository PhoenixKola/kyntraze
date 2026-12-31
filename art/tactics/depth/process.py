"""Cuts the sheets of the Tactics depth overhaul: talent and ground icons -> public/ui/icons/{perk,ground,foe}_*.png, field effects -> public/art/tactics/fx/fx_*.webp. python art/tactics/depth/process.py"""
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, "..", "..", "..", "public"); ICONS = os.path.join(PUB, "ui", "icons"); FX = os.path.join(PUB, "art", "tactics", "fx")
SHEETS = {
    "perks_a": ["perk_opener", "perk_executioner", "perk_momentum", "perk_unyielding", "perk_counterstrike", "perk_vampiric", "perk_awaken", "perk_enduring"],
    "perks_b": ["perk_resonance", "perk_markmaster", "perk_rally", "perk_precision", "perk_alert", "perk_afterglow", "perk_bastion", "perk_overflow"],
    "perks_c": ["perk_finisher", "perk_atk", "perk_pow", "perk_hp", "perk_def", "perk_spd", "perk_crit", "menu_talents"],
    "field": ["ground_burning", "ground_resonant", "ground_hardened", "ground_eclipse", "ground_duel", "foe_chain", "foe_buried", "foe_dome"],
}
for sheet, names in SHEETS.items():
    im = Image.open(os.path.join(HERE, sheet + ".png")).convert("RGB"); a = np.asarray(im).astype(int); H, W = a.shape[:2]; cw, ch = W / 4, H / 2
    for i, name in enumerate(names):
        x0, y0 = int((i % 4) * cw), int((i // 4) * ch); lit = a[y0:int(y0 + ch), x0:int(x0 + cw)].max(axis=2) > 70
        col, row = np.nonzero(lit.sum(axis=0) > 12)[0], np.nonzero(lit.sum(axis=1) > 12)[0]
        cx, cy, r = x0 + (col[0] + col[-1]) / 2, y0 + (row[0] + row[-1]) / 2, min(col[-1] - col[0], row[-1] - row[0]) / 2 - 1
        cut = im.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))).resize((512, 512), Image.LANCZOS).convert("RGBA")
        m = Image.new("L", (512, 512), 0); ImageDraw.Draw(m).ellipse((2, 2, 509, 509), fill=255); cut.putalpha(m)
        cut.resize((128, 128), Image.LANCZOS).save(os.path.join(ICONS, name + ".png"), optimize=True)


def keyed(path):
    a = np.array(Image.open(path).convert("RGBA")).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    over = np.minimum(r, b) - g; alpha = 1 - np.clip((over - 70) / 110, 0, 1)
    pink = (r > 215) & (b > 200) & (g < 60); alpha[ndi.binary_dilation(pink)] = np.minimum(alpha[ndi.binary_dilation(pink)], 0.35); alpha[pink] = 0
    a[..., 3] = alpha * 255; edge = (alpha < 1) & (alpha > 0); a[..., 0] = np.where(edge, np.minimum(r, g + 60), r); a[..., 2] = np.where(edge, np.minimum(b, g + 60), b); return a


def save(a, name, width, dome=False):
    if dome: a[..., 3] = np.where(a[..., 3] > 200, 255, a[..., 3])
    ys, xs = np.where(a[..., 3] > 40); im = Image.fromarray(np.clip(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], 0, 255).astype(np.uint8)); im.resize((width, round(width * im.height / im.width)), Image.LANCZOS).save(os.path.join(FX, f"fx_{name}.webp"), quality=90, method=6); print(name, im.size)


a = keyed(os.path.join(HERE, "fx.png")); H, W = a.shape[:2]
save(a[: H // 2, : W // 2].copy(), "chain_bind", 320); save(a[: H // 2, W // 2 :].copy(), "mound", 420); save(a[H // 2 :, : W // 2].copy(), "dome", 460, True); save(a[H // 2 :, W // 2 :].copy(), "embers", 320)
c = keyed(os.path.join(HERE, "chain.png")); lab, n = ndi.label(c[..., 3] > 40); size = ndi.sum_labels(np.ones_like(lab), lab, range(1, n + 1)); big = sorted(np.argsort(size)[-2:] + 1, key=lambda i: ndi.center_of_mass(lab == i)[1])
for i, name, w in zip(big, ("chain_link", "chain_hook"), (110, 220)):
    one = c.copy(); one[~ndi.binary_dilation(lab == i, iterations=2)] = 0; save(one, name, w)
