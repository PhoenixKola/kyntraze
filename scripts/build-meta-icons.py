"""Cuts the painted badge sheets (B18, B22) into public/ui/meta/<name>.webp at 256 px: the solid badge only, without the key colour's outline.
  python scripts/build-meta-icons.py"""
import os, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(R, "public", "ui", "meta"); PX = 256
B18, B22 = os.path.join(R, "art", "progression", "b18"), os.path.join(R, "art", "uipass", "source")
SHEETS = [
    (B18, "unlocks", 4, 2, "boon_bulwark boon_swift boon_magnet boon_spark boon_scholar tool_reroll tool_banish mark"),
    (B18, "crests", 3, 3, "crest_ember crest_warden crest_silver ct_overrun ct_glass ct_pressure ct_nosw arena_gloam arena_ashen"),
    (B18, "feats1", 4, 2, "ft_first_run ft_warden ft_win ft_gloam ft_ashen ft_veteran ft_flare ft_comet"),
    (B18, "feats2", 3, 2, "ft_apex ft_specialist ft_survivor ft_level ft_contract ft_hunter"),
    (B22, "arena_icons", 2, 1, "arena_aetherfall arena_paradox"),
    (B22, "contract_icons", 2, 2, "ct_bloodoath ct_hollow ct_longnight ct_voidpact"),
]
def solid(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = (a.max(axis=2) > 46) & (np.minimum(r, b) - g < 44)          # neither black gutter nor key colour: the frame is a closed ring
    m = ndimage.binary_opening(m, iterations=1) & (np.minimum(r, b) - g < 44); p = np.pad(m, 14)
    m = ndimage.binary_opening(ndimage.binary_fill_holes(ndimage.binary_closing(p, iterations=9))[14:-14, 14:-14], iterations=3)
    lab, n = ndimage.label(m); m = lab == 1 + np.argmax(ndimage.sum(m, lab, range(1, n + 1)))
    m = m & ~ndimage.binary_dilation((np.minimum(r, b) - g > 90) & ~ndimage.binary_erosion(m, iterations=12), iterations=1); m = ndimage.binary_opening(m, iterations=2); return ndimage.binary_erosion(m, iterations=1)
for d, sheet, cols, rows, names in SHEETS:
    im = Image.open(os.path.join(d, sheet + ".png")).convert("RGB"); W, H = im.size
    for i, n in enumerate(names.split()):
        c, r = i % cols, i // cols; cell = im.crop((c * W // cols, r * H // rows, (c + 1) * W // cols, (r + 1) * H // rows))
        m = Image.fromarray((solid(np.asarray(cell).astype(int)) * 255).astype("uint8")); box = m.getbbox(); m = m.filter(ImageFilter.GaussianBlur(.7))
        cell.putalpha(m); k = cell.crop(box); s = PX / max(k.size); k = k.resize((round(k.width * s), round(k.height * s)), Image.LANCZOS)
        sq = Image.new("RGBA", (PX, PX)); sq.alpha_composite(k, ((PX - k.width) // 2, (PX - k.height) // 2)); sq.save(os.path.join(OUT, n + ".webp"), quality=88, method=6)
