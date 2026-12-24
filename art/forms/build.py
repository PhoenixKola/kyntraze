"""Cuts the transformation art out of its green screen and writes the shipped files. python art/forms/build.py [name-filter ...]
 <form>-hero.png  -> public/art/forms/<form>-hero.webp   the painted figure, trimmed at the sides and top, bottom edge kept on the picture edge
 <form>-back.png  -> public/art/forms/<form>-back.webp   the painted backdrop, 16:9
 pieces           -> public/art/forms/<piece>.webp       8 frames side by side: the piece swaying from its root (1 frame for the rigid ones)
 sizes and roots  -> src/presentation/forms/pieces.ts"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
H = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(H)); OUT = os.path.join(ROOT, 'public', 'art', 'forms')
FR = 8
def master(n):
    """the generated original (local only, not in the repo) or its committed copy"""
    f = os.path.join(H, n + '.png'); return f if os.path.exists(f) else os.path.join(H, n + '.webp')
# piece: long side in sheet px (a hero stands about 150), root in the picture (0..1), sway px at the tip, waves along the piece
PIECES = {
 'kai1-mantle': (190, (0.93, 0.06), 9, 1.3), 'kai2-wing': (215, (0.93, 0.86), 5, 0.6), 'kai3-moon': (210, (0.5, 0.5), 0, 0), 'kai3-ribbon': (230, (0.97, 0.5), 11, 1.3),
 'ren1-tail': (165, (0.5, 0.98), 9, 0.9), 'ren2-tail': (190, (0.5, 0.98), 8, 0.8), 'ren2-eclipse': (150, (0.5, 0.5), 0, 0), 'sora1-blade': (120, (0.5, 0.98), 0, 0),
 'sora2-wing': (235, (0.95, 0.73), 6, 0.6), 'vex1-claw': (215, (0.93, 0.08), 5, 0.7), 'vex2-cloak': (210, (0.93, 0.06), 10, 1.4), 'vex2-ring': (190, (0.5, 0.5), 0, 0),
 'astra1-ring': (210, (0.5, 0.5), 0, 0), 'astra1-crescent': (54, (0.5, 0.5), 0, 0), 'astra2-wheel': (240, (0.5, 0.5), 0, 0), 'astra2-panel': (130, (0.5, 0.98), 0, 0),
}
def key(im):
    a = np.asarray(im.convert('RGB')).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = np.maximum(r, b); ex = g - m; al = np.clip(1 - (ex - 18) / 110, 0, 1); al[(g > 150) & (ex > 110)] = 0
    g2 = np.where(ex > 0, m, g); k = np.maximum(al, 0.25)[..., None]
    rgb = np.stack([r, g2, b], -1); rgb = np.where(al[..., None] < 0.98, np.clip(rgb / k, 0, 255) * 0.5 + rgb * 0.5, rgb)
    return Image.fromarray(np.dstack([rgb.clip(0, 255), al * 255]).astype(np.uint8), 'RGBA')
def biggest(im, keep=0.004):
    """drop stray specks: connected blobs smaller than `keep` of the largest one"""
    from scipy import ndimage
    a = np.asarray(im).copy(); lab, n = ndimage.label(a[..., 3] > 40)
    if n > 1:
        s = ndimage.sum(np.ones(lab.shape), lab, range(1, n + 1)); bad = [i + 1 for i in range(n) if s[i] < s.max() * keep]; a[np.isin(lab, bad)] = 0
    return Image.fromarray(a, 'RGBA')
def piece(n):
    side, (rx, ry), amp, waves = PIECES[n]; im = biggest(key(Image.open(master(n)))); im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox())
    k = side / max(im.size); w, h = max(1, round(im.width * k)), max(1, round(im.height * k)); pm = np.asarray(im).astype(np.float32); pm[..., :3] *= pm[..., 3:] / 255
    small = np.asarray(Image.fromarray(pm.clip(0, 255).astype(np.uint8), 'RGBA').resize((w, h), Image.BOX)).astype(np.float32); al = small[..., 3:]; small[..., :3] = np.where(al > 0, small[..., :3] * 255 / np.maximum(al, 1), 0)
    small[..., 3] = np.where(small[..., 3] > 118, 255, 0); src = small.clip(0, 255).astype(np.uint8)
    pad = int(np.ceil(amp)) + 2; fw, fh, n_f = w + pad * 2, h + pad * 2, FR if amp else 1; sheet = np.zeros((fh, fw * n_f, 4), np.uint8); X, Y = np.meshgrid(np.arange(fw) - pad, np.arange(fh) - pad); X = X.astype(np.float32); Y = Y.astype(np.float32)
    px, py = rx * w, ry * h; cx, cy = w / 2 - px, h / 2 - py; L = np.hypot(cx, cy) or 1; ux, uy = cx / L, cy / L; span = max(1, np.max(np.abs([(0 - px) * ux + (0 - py) * uy, (w - px) * ux + (0 - py) * uy, (0 - px) * ux + (h - py) * uy, (w - px) * ux + (h - py) * uy])))
    for f in range(n_f):
        t = ((X - px) * ux + (Y - py) * uy) / span; t = np.clip(t, 0, 1.2); d = amp * t ** 1.4 * np.sin(2 * np.pi * (f / n_f - t * waves)); sx = np.round(X - (-uy) * d).astype(int); sy = np.round(Y - ux * d).astype(int); ok = (sx >= 0) & (sx < w) & (sy >= 0) & (sy < h); fr = np.zeros((fh, fw, 4), np.uint8); fr[ok] = src[sy[ok], sx[ok]]; sheet[:, f * fw:(f + 1) * fw] = fr
    Image.fromarray(sheet, 'RGBA').save(os.path.join(OUT, n + '.webp'), lossless=True, method=6); return f"  '{n}': {{ w: {fw}, h: {fh}, frames: {n_f}, ox: {round((px + pad) / fw, 4)}, oy: {round((py + pad) / fh, 4)} }},"
def hero(n):
    im = biggest(key(Image.open(master(n))), 0.01); b = im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox(); im = im.crop((max(0, b[0] - 4), max(0, b[1] - 4), min(im.width, b[2] + 4), im.height if b[3] > im.height - 12 else b[3])); im.thumbnail((1200, 900), Image.LANCZOS)
    im.save(os.path.join(OUT, n + '.webp'), quality=84, alpha_quality=90, method=6); print(n, im.size, 'touches bottom' if b[3] > 1000 else f'bottom {b[3]}')
def back(n):
    im = Image.open(master(n)).convert('RGB'); h = round(im.width * 9 / 16); y = (im.height - h) // 2; im.crop((0, y, im.width, y + h)).resize((1280, 720), Image.LANCZOS).save(os.path.join(OUT, n + '.webp'), quality=76, method=6)
def mark(n):
    im = biggest(key(Image.open(master(n))), 0.0004); im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox()); im = im.resize((300, 150), Image.BOX); a = np.asarray(im).copy(); a[..., 3] = np.where(a[..., 3] > 96, 255, 0)
    Image.fromarray(a, 'RGBA').save(os.path.join(OUT, n + '.webp'), lossless=True, method=6)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); want = sys.argv[1:]; hit = lambda n: not want or any(w in n for w in want)
    for n in sorted({os.path.splitext(f)[0] for f in os.listdir(H) if f.endswith(('.png', '.webp'))}):
        if n.endswith('-hero') and hit(n): hero(n)
        if n.endswith('-back') and hit(n): back(n)
        if n.endswith('-mark') and hit(n): mark(n)
    rows = [piece(n) for n in PIECES if os.path.exists(master(n))]; p = os.path.join(ROOT, 'src', 'presentation', 'forms'); os.makedirs(p, exist_ok=True)
    open(os.path.join(p, 'pieces.ts'), 'w', encoding='utf-8', newline='\n').write("/** Written by art/forms/build.py: frame size, frame count and root point of every transformation piece in public/art/forms. */\nexport interface PieceArt { w: number; h: number; frames: number; ox: number; oy: number }\nexport const PIECES = {\n" + '\n'.join(rows) + "\n} as const satisfies Record<string, PieceArt>;\nexport type PieceId = keyof typeof PIECES;\n")
