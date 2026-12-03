"""Cuts the B57 ImageGen sheets (art/legends/source/b57_*.png) into icons under public/art/convergence/{relics,doctrines,traits,abilities,stats,neutrals}.
python art/convergence/process_b57.py   (after run_b57.py, from the repo root). Ids are read from the content files so the order cannot drift."""
import os, re, sys
sys.path.insert(0, 'art/convergence')
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = 'art/legends/source', 'public/art/convergence'
total = 0

def ids(path, pat): return re.findall(pat, open(path, encoding='utf8').read())
RELICS = ids('src/convergence/content/relics.ts', r"\bid: '([a-z_]+)'")
DOCS = ids('src/convergence/content/doctrines.ts', r"\bid: '([a-z_]+)'")
NEUT = ids('src/convergence/content/neutrals.ts', r"id: '([a-z_]+)'")
UNITS = [u for u in ids('src/convergence/content/units.ts', r"U\(\{ id: '([a-z_]+)'")]
TRAITS = ['Gloam', 'Ashen', 'Aetherfall', 'Paradox', 'Vanguard', 'Duelist', 'Arcanist', 'Marksman', 'Warden', 'Weaver']
STATS = ['hp', 'atk', 'armor', 'resist', 'range', 'energy', 'speed', 'slot']

def save(im, path, **kw):
    global total
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, format='WEBP', method=6, **({'quality': 90} | kw)); total += os.path.getsize(path)

def keyed(im):
    a = np.asarray(im.convert('RGB')).astype(np.int16); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    solid = ~(((np.minimum(r, b) - g) > 90) & (r > 140) & (b > 140))
    alpha = Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = im.convert('RGBA'); out.putalpha(alpha); return out

def trim(im, pad=3):
    bb = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    if not bb: return im
    x0, y0, x1, y1 = bb; return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))

def square(im, size):
    s = size / max(im.size); im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    c = Image.new('RGBA', (size, size), (0, 0, 0, 0)); c.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im); return c

def cut(sheet, cols, rows, names, folder, size=160):
    p = f'{SRC}/{sheet}.png'
    if not os.path.exists(p): print('MISSING', sheet); return
    im = Image.open(p).convert('RGB')
    for i, nm in enumerate(names):
        r, c = divmod(i, cols); box = (round(c * im.width / cols), round(r * im.height / rows), round((c + 1) * im.width / cols), round((r + 1) * im.height / rows))
        save(square(trim(keyed(im.crop(box))), size), f'{OUT}/{folder}/{nm}.webp')

cut('b57_relics', 4, 4, RELICS, 'relics')
cut('b57_docs_a', 3, 3, DOCS[:9], 'doctrines', 192); cut('b57_docs_b', 3, 3, DOCS[9:], 'doctrines', 192)
cut('b57_traits', 5, 2, TRAITS, 'traits', 160)
cut('b57_abil_a', 4, 4, UNITS[:16], 'abilities', 96); cut('b57_abil_b', 4, 4, UNITS[16:32], 'abilities', 96)
cut('b57_stats', 4, 2, STATS, 'stats', 64)
cut('b57_neutrals', 3, 2, NEUT, 'neutrals', 192)
print('counts', len(RELICS), len(DOCS), len(NEUT), len(UNITS), 'bytes', total)
