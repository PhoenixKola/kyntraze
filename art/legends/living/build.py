"""Living cards of the Legends table. Masters here -> public/art/legends/{cards,living,table} and src/legends/content/living.json.
Usage: python art/legends/living/build.py [paint] [figure] [frame] [card] [table]      all five when none is named (PIL, numpy, scipy)
paint/ repainted or new card art, mask/ figure cutouts (grey), frame/ unit frames, card frames (cf_) and the gem row on flat green, table/ awakened tables."""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..", "..", ".."); PUB = os.path.join(ROOT, "public", "art", "legends"); LIV = os.path.join(PUB, "living"); os.makedirs(LIV, exist_ok=True)
ls = lambda d: sorted(f[:-5] for f in os.listdir(os.path.join(HERE, d)) if f.endswith(".webp"))
want = lambda s: len(sys.argv) < 2 or s in sys.argv
arr = lambda im: np.asarray(im).astype(np.float32)

def paint(n):
    Image.open(os.path.join(HERE, "paint", n + ".webp")).convert("RGB").resize((512, 512), Image.LANCZOS).save(os.path.join(PUB, "cards", n + ".webp"), quality=88, method=6)

if want("paint"):
    with ThreadPoolExecutor(6) as ex: list(ex.map(paint, ls("paint")))

def clean(m):
    m = np.clip((m / 255 - .3) / .5, 0, 1); lab, k = ndimage.label(m > .3)
    if k > 1:
        size = ndimage.sum(m > .3, lab, range(1, k + 1)); keep = np.isin(lab, 1 + np.flatnonzero(size > max(size) * .012)); m = m * ndimage.binary_dilation(keep | (lab == 0), iterations=2) * ndimage.gaussian_filter(ndimage.binary_dilation(keep, iterations=6).astype(np.float32), 2)
    # a figure that runs off its painting fades out instead of ending in a straight cut (the lower edge sits behind the frame)
    r = np.clip(np.arange(512, dtype=np.float32) / 26, 0, 1); r = r * r * (3 - 2 * r); return np.clip(m, 0, 1) * np.minimum(r, r[::-1])[None, :] * r[:, None]

# the scene behind the figure: the figure is lifted out and the hole filled from its surroundings, then softened so the figure stands forward
def backdrop(rgb, m):
    hole = ndimage.binary_dilation(m > .06, iterations=9); w = (~hole).astype(np.float32); out = np.zeros_like(rgb); have = np.zeros(m.shape, np.float32)
    for s in (4, 10, 24, 56, 130):
        ws = ndimage.gaussian_filter(w, s); part = np.dstack([ndimage.gaussian_filter(rgb[..., c] * w, s) for c in range(3)]) / np.maximum(ws, 1e-4)[..., None]
        k = np.clip(ws * 6, 0, 1) * (1 - have); out += part * k[..., None]; have += k
    fill = out / np.maximum(have, 1e-3)[..., None]; e = ndimage.gaussian_filter(hole.astype(np.float32), 5)[..., None]
    soft = np.dstack([ndimage.gaussian_filter(rgb[..., c], 1.6) for c in range(3)]); return soft * (1 - e) + fill * e

def figure(n):
    rgb = arr(Image.open(os.path.join(PUB, "cards", n + ".webp")).convert("RGB").resize((512, 512), Image.LANCZOS)); m = clean(arr(Image.open(os.path.join(HERE, "mask", n + ".webp")).convert("L").resize((512, 512), Image.LANCZOS)))
    sheet = Image.new("RGB", (512, 256)); sheet.paste(Image.fromarray(backdrop(rgb, m).clip(0, 255).astype(np.uint8)).resize((256, 256), Image.LANCZOS), (0, 0)); g = Image.fromarray((m * 255).astype(np.uint8)).resize((256, 256), Image.LANCZOS); sheet.paste(Image.merge("RGB", (g, g, g)), (256, 0))
    sheet.save(os.path.join(LIV, n + ".webp"), quality=84, method=6)
    # where the figure stands on its card (card units, 122 x 166 around 0,0, y up): art width s, then the art's middle x, y
    mass = m > .5; xs = np.flatnonzero(mass.sum(0) > 5) / 512; ys = np.flatnonzero(mass.sum(1) > 5) / 512; x0, x1, y0, y1 = xs[0], xs[-1], ys[0], ys[-1]; cx = np.average(np.arange(512) / 512, weights=m.sum(0) + 1e-6); mid = .55 * cx + .45 * (x0 + x1) / 2
    s = float(np.clip(min(166 / (y1 - y0), 158 / (x1 - x0)), 156, 226)); foot = -64 if y1 < .965 else -78; cy = foot - s * (.5 - y1); top = cy + s * (.5 - y0)
    if top < 92: cy += min(92 - top, 22 if y1 < .965 else 0); top = cy + s * (.5 - y0)
    if top > 106: s *= (106 - foot) / (top - foot); cy = foot - s * (.5 - y1)
    return n, [round(s, 1), round(-s * (mid - .5), 1), round(cy, 1)]
if want("figure"):
    with ThreadPoolExecutor(6) as ex: FITS = dict(ex.map(figure, ls("mask")))
    json.dump(FITS, open(os.path.join(ROOT, "src", "legends", "content", "living.json"), "w", newline="\n"), separators=(",", ":")); print(len(FITS), "figures", sum(os.path.getsize(os.path.join(LIV, n + ".webp")) for n in FITS) // 1024, "KB")

def key(im):
    a = arr(im.convert("RGB")); r, g, b = a[..., 0], a[..., 1], a[..., 2]; k = np.clip((g - np.maximum(r, b) - 20) / 90, 0, 1)
    al = ndimage.gaussian_filter(ndimage.minimum_filter(1 - k, 3), .8); return np.dstack([r, np.where(k > 0, np.minimum(g, np.maximum(r, b) * .92), g), b]), al
WIN = (272, 370)
RAMP = (np.array([0, 60, 130, 200, 255]), np.array([[10, 5, 30], [58, 28, 128], [132, 88, 232], [206, 180, 255], [250, 246, 255]]))
for n in ["uf_unit", "uf_epic", "uf_champion", "uf_awakened"] if want("frame") else []:
    rgb, al = key(Image.open(os.path.join(HERE, "frame", n + ".webp"))); h, w = al.shape; row, col = al[int(h * .42)], al[:, int(w * .36)]
    run = lambda v, c: (c - np.argmax(v[c::-1] > .5), c + np.argmax(v[c:] > .5)); l, r = run(row, w // 2); t, b = run(col, h // 2); sx, sy = WIN[0] / (r - l), WIN[1] / (b - t)
    pm = Image.merge("RGBA", [Image.fromarray(c.clip(0, 255).astype(np.uint8)) for c in (*np.moveaxis(rgb * al[..., None], 2, 0), al * 255)]); box = [(l + r) / 2 - 256 / sx, (t + b) / 2 - 256 / sy, (l + r) / 2 + 256 / sx, (t + b) / 2 + 256 / sy]; box = [float(v) for v in box]; k = float(1 / max(sx, sy))
    pm = pm.filter(ImageFilter.GaussianBlur(k * .35)).transform((1024, 1024), Image.AFFINE, ((box[2] - box[0]) / 1024, 0, box[0], 0, (box[3] - box[1]) / 1024, box[1]), Image.BICUBIC).resize((512, 512), Image.BOX); p = arr(pm); a = p[..., 3:] / 255; col3 = p[..., :3] / np.maximum(a, 1e-3)
    lum = np.clip(col3 @ np.array([.4, .45, .15]) * 1.05, 0, 255); foe = np.dstack([np.interp(lum, RAMP[0], RAMP[1][:, c]) for c in range(3)])
    for tag, c in (("", col3), ("_foe", foe)): Image.fromarray(np.dstack([c, a * 255]).clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(LIV, f"{n}{tag}.webp"), quality=90, method=6)
# card frames: cropped to the painted border, 600 x 840; the opening (percent of each side) is written for the card face to lay its picture and words in
def card_frame(n):
    rgb, al = key(Image.open(os.path.join(HERE, "frame", n + ".webp"))); on = al > .4; ys = np.flatnonzero(on.sum(1) > on.shape[1] * .2); xs = np.flatnonzero(on.sum(0) > on.shape[0] * .2); box = (int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1)
    pm = Image.merge("RGBA", [Image.fromarray(c.clip(0, 255).astype(np.uint8)) for c in (*np.moveaxis(rgb * al[..., None], 2, 0), al * 255)]).crop(box).resize((600, 840), Image.LANCZOS); p = arr(pm); a = p[..., 3:] / 255
    Image.fromarray(np.dstack([p[..., :3] / np.maximum(a, 1e-3), a * 255]).clip(0, 255).astype(np.uint8), "RGBA").save(os.path.join(LIV, n + ".webp"), quality=90, method=6)
    s = a[..., 0] > .45; mid = lambda v: float(np.percentile(v, 98)); side = lambda m: mid([m.shape[1] // 2 - np.argmax(r[: m.shape[1] // 2][::-1]) if r[: m.shape[1] // 2].any() else 0 for r in m])
    body = s[420:730]; row = s[:, 130:470].T; return n[3:], {"l": round(side(body) / 6, 1), "r": round(side(body[:, ::-1]) / 6, 1), "t": round(side(row) / 8.4, 1), "b": round(side(row[:, ::-1]) / 8.4, 1)}
if want("card"):
    with ThreadPoolExecutor(6) as ex: INS = dict(ex.map(card_frame, [n for n in ls("frame") if n.startswith("cf_")]))
    json.dump(INS, open(os.path.join(ROOT, "src", "legends", "content", "frameInsets.json"), "w", newline="\n"), separators=(",", ":")); print(INS)
if want("frame"):
    rgb, al = key(Image.open(os.path.join(HERE, "frame", "gems.webp"))); cols = ndimage.binary_closing(al.max(0) > .4, iterations=6); lab, k = ndimage.label(cols); assert k == 4, k
    for i, n in enumerate(["common", "rare", "epic", "champion"]):
        xs = np.flatnonzero(lab == i + 1); ys = np.flatnonzero(al[:, xs].max(1) > .4); im = Image.fromarray(np.dstack([rgb, al * 255]).clip(0, 255).astype(np.uint8), "RGBA").crop((xs[0] - 2, ys[0] - 2, xs[-1] + 3, ys[-1] + 3)); q = max(im.size); sq = Image.new("RGBA", (q, q)); sq.paste(im, ((q - im.width) // 2, (q - im.height) // 2)); sq.resize((112, 112), Image.LANCZOS).save(os.path.join(LIV, f"gem_{n}.webp"), quality=90, method=6)

# awakened tables: the bright line across the middle must sit where the base table has it, so one can melt into the other
def line(a): v = a[:, 500:1100].mean(1).max(1); v = v - ndimage.gaussian_filter1d(v, 14); return 330 + int(np.argmax(v[330:500]))
for n in ls("table") if want("table") else []:
    a = Image.open(os.path.join(HERE, "table", n + ".webp")).convert("RGB").resize((1600, 900), Image.LANCZOS); base = Image.open(os.path.join(PUB, "table", n[:-3] + ".webp")).convert("RGB"); y, to = line(arr(a)), line(arr(base))
    o = Image.new("RGB", (1600, 900)); o.paste(a.crop((0, 0, 1600, y)).resize((1600, to), Image.LANCZOS), (0, 0)); o.paste(a.crop((0, y, 1600, 900)).resize((1600, 900 - to), Image.LANCZOS), (0, to)); o.save(os.path.join(PUB, "table", n + ".webp"), quality=82, method=6); print(n, "line", y, "->", to)
