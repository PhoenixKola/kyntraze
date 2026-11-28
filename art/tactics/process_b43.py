"""Cuts the B43 art into game assets: maps and story panels (webp), keyed keeper and prop sprites, keeper portraits, keepsake and menu icons. python art/tactics/process_b43.py"""
import os, numpy as np
from PIL import Image, ImageDraw

SRC, OUT, ICONS = 'art/tactics', 'public/art/tactics', 'public/ui/icons'
total = 0


def save(im, path, **kw):
    global total
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, **kw); total += os.path.getsize(path)


for area in ['nexus', 'gloam', 'ashen', 'aetherfall', 'paradox', 'seam']:
    save(Image.open(f'{SRC}/map_{area}.png').convert('RGB').resize((1536, 1024), Image.LANCZOS), f'{OUT}/maps/{area}.webp', format='WEBP', quality=86, method=6)
save(Image.open(f'{SRC}/worldmap.png').convert('RGB').resize((1280, 720), Image.LANCZOS), f'{OUT}/maps/world.webp', format='WEBP', quality=84, method=6)
for k in ['key_title', 'key_ch1', 'key_ch2', 'key_ch3', 'key_ch4', 'key_ch5', 'key_end1', 'key_end2']:
    save(Image.open(f'{SRC}/{k}.png').convert('RGB').resize((1280, 720), Image.LANCZOS), f'{OUT}/story/{k}.webp', format='WEBP', quality=83, method=6)

NPCS = ['mira', 'oren', 'ilo', 'sef', 'bram', 'hesta']
sheet = Image.open(f'{SRC}/npc_portraits.png').convert('RGB'); W, H = sheet.size
for i, n in enumerate(NPCS):
    x, y = (i % 3) * W / 3, (i // 3) * H / 2
    save(sheet.crop((round(x + 8), round(y + 8), round(x + W / 3 - 8), round(y + H / 2 - 8))).resize((320, 320), Image.LANCZOS), f'{OUT}/npc/portrait_{n}.webp', format='WEBP', quality=88, method=6)


def keyed(path):
    """Magenta background to hard alpha, with the pink fringe pulled out of the outline."""
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.int16)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = np.minimum(r, b) - g
    solid = ~((m > 90) & (r > 150) & (b > 150))
    # one pixel erosion removes the blended halo
    inner = solid.copy()
    for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)):
        inner &= np.roll(solid, s, axis=ax)
    edge = inner.copy()
    for ax, s in ((0, 2), (0, -2), (1, 2), (1, -2)):
        edge &= np.roll(inner, s, axis=ax)
    fringe = inner & ~edge & (m > 25)
    out = a.copy()
    out[..., 0][fringe] = np.minimum(r, g + 25)[fringe]
    out[..., 2][fringe] = np.minimum(b, g + 25)[fringe]
    rgba = np.dstack([out.clip(0, 255).astype(np.uint8), (inner * 255).astype(np.uint8)])
    return Image.fromarray(rgba, 'RGBA')


def cut(sheetname, cols, rows, names, folder, height):
    im = keyed(f'{SRC}/{sheetname}.png'); W, H = im.size
    for i, n in enumerate(names):
        x, y = (i % cols) * W / cols, (i // cols) * H / rows
        cell = im.crop((round(x), round(y), round(x + W / cols), round(y + H / rows)))
        al = np.asarray(cell)[..., 3] > 0
        # a neighbour's overhang shows up as a small separate run of columns: keep only the substantial runs
        col = al.sum(axis=0); lit = np.nonzero(col > 2)[0]; runs = np.split(lit, np.nonzero(np.diff(lit) > 24)[0] + 1)
        best = max(col[r].sum() for r in runs); keep = np.zeros(al.shape[1], bool)
        for r in runs:
            if col[r].sum() > best * 0.08: keep[r] = True
        al = al & keep[None, :]; cell.putalpha(Image.fromarray((al * 255).astype(np.uint8)))
        xs, ys = np.nonzero(al.sum(axis=0) > 2)[0], np.nonzero(al.sum(axis=1) > 2)[0]
        c = cell.crop((int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1))
        k = height / c.height
        save(c.resize((max(1, round(c.width * k)), height), Image.LANCZOS), f'{OUT}/{folder}/{n}.png', optimize=True)


cut('npc_sprites', 3, 2, NPCS, 'npc', 200)
cut('props_a', 4, 2, ['chest', 'chest_open', 'terminal', 'brazier', 'crystals', 'memorial', 'campfire', 'stall'], 'props', 180)
cut('props_b', 3, 2, ['portal', 'savecrystal', 'lectern', 'beacon', 'mirror', 'spool'], 'props', 180)


def medallions(sheetname, cols, rows, names, side):
    im = Image.open(f'{SRC}/{sheetname}.png').convert('RGB'); a = np.asarray(im).astype(np.int16); H, W = a.shape[:2]; cw, ch = W / cols, H / rows
    for i, name in enumerate(names):
        x0, y0 = int((i % cols) * cw), int((i // cols) * ch); cell = a[y0:int(y0 + ch), x0:int(x0 + cw)]
        lit = cell.max(axis=2) > 60; col = np.nonzero(lit.sum(axis=0) > 12)[0]; row = np.nonzero(lit.sum(axis=1) > 12)[0]
        cx, cy, r = x0 + (col[0] + col[-1]) / 2, y0 + (row[0] + row[-1]) / 2, min(col[-1] - col[0], row[-1] - row[0]) / 2 - 2
        crop = im.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))).resize((384, 384), Image.LANCZOS).convert('RGBA')
        mask = Image.new('L', (384, 384), 0); ImageDraw.Draw(mask).ellipse((1, 1, 382, 382), fill=255); crop.putalpha(mask)
        save(crop.resize((side, side), Image.LANCZOS), f'{ICONS}/{name}.png', optimize=True)


medallions('keepsakes', 4, 2, [f'gear_{n}' for n in ['relay_key', 'amber_lantern', 'ember_banner', 'gate_seal', 'tuning_fork', 'star_disc', 'mirror_pendant', 'thread_compass']], 128)
medallions('ui_crests', 4, 2, [f'menu_{n}' for n in ['enter', 'tactics', 'archives', 'settings', 'map', 'quest', 'camp', 'shop']], 160)
print('total bytes', total)
