"""Cuts the owner-play fix sheets (art/characters/astra/fix) into runtime assets. python art/characters/astra/scripts/process_fixes.py"""
import os, sys, json
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import extract_parts as ep
kx = ep.kx
F = 'art/characters/astra/fix'; PUB = 'public'; FX = f'{PUB}/art/fx/astra'; os.makedirs(FX, exist_ok=True)
def lum_alpha(im, lo=18, k=1.5):
    a = np.array(im.convert('RGB')).astype(np.float32); al = np.clip((a.max(2) - lo) * k, 0, 255); return Image.fromarray(np.dstack([a, al]).astype(np.uint8), 'RGBA'), al
def trim(im, al, thr=30):
    box = Image.fromarray((al > thr).astype(np.uint8) * 255).getbbox(); return im.crop(box)
def fit(im, h): k = h / im.height; return im.resize((max(1, round(im.width * k)), h), Image.LANCZOS)
def cells(path, cols, rows):
    im = Image.open(path).convert('RGB'); W, H = im.size
    for r in range(rows):
        for c in range(cols): yield r, c, im.crop((c * W // cols, r * H // rows, (c + 1) * W // cols, (r + 1) * H // rows))
done = []
if os.path.exists(f'{F}/plinth.png'):
    rgb = np.array(Image.open(f'{F}/plinth.png').convert('RGB')); bg = kx.background(rgb); a = np.dstack([rgb, np.where(bg, 0, 255).astype(np.uint8)]); im = Image.fromarray(a, 'RGBA'); im = im.crop(im.getchannel('A').getbbox())
    w = 406; h = round(im.height * w / im.width); im = im.resize((w, h), Image.LANCZOS); out = Image.new('RGBA', (418, 500), (0, 0, 0, 0)); out.alpha_composite(im, (6, 453 - h)); out.save(f'{PUB}/art/nexus/plinth-4.webp', 'WEBP', quality=90, method=6, exact=True); done.append('plinth')
if os.path.exists(f'{F}/od_coil.png'):
    for r, c, cell in cells(f'{F}/od_coil.png', 2, 3):
        im, al = lum_alpha(cell); im = fit(trim(im, al), 360); im.save(f'{FX}/od_{"back" if c == 0 else "front"}_{r}.png', optimize=True)
    done.append('od_coil')
if os.path.exists(f'{F}/shard_proj.png'):
    for r, c, cell in cells(f'{F}/shard_proj.png', 4, 1):
        im, al = lum_alpha(cell); im = trim(im, al); im = im.resize((round(im.width * 96 / im.height), 96), Image.LANCZOS); im.save(f'{FX}/shard_{c}.png', optimize=True)
    done.append('shard_proj')
if os.path.exists(f'{F}/xform_fx.png'):
    NM = ['pillar', 'shockwave', 'swirl', 'rays', 'halo_burst', 'shards']
    for r, c, cell in cells(f'{F}/xform_fx.png', 3, 2):
        im, al = lum_alpha(cell); im = trim(im, al); k = 320 / max(im.size); im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS); im.save(f'{FX}/x_{NM[r * 3 + c]}.png', optimize=True)
    done.append('xform_fx')
if os.path.exists(f'{F}/branch_icons.png'):
    ids = ['gravity_lens', 'crushing_pressure', 'binary_orbit', 'tidal_flare', 'deep_well', 'shattering_collapse']
    rgb = np.array(Image.open(f'{F}/branch_icons.png').convert('RGB')); bg = kx.background(rgb); s = Image.fromarray(np.dstack([rgb, np.where(bg, 0, 255).astype(np.uint8)]), 'RGBA'); W, H = s.size
    for k, id_ in enumerate(ids):
        c, r = k % 3, k // 3; cell = s.crop((c * W // 3, r * H // 2, (c + 1) * W // 3, (r + 1) * H // 2)); cell = cell.crop(cell.getchannel('A').getbbox()); cell = cell.resize((128, round(cell.height * 128 / cell.width)), Image.LANCZOS); cell.save(f'{PUB}/art/b22/ic_{id_}.png', optimize=True)
    done.append('branch_icons')
for src, key, H in (('od_back4', 'odback', 380), ('od_head4', 'odhead', 260), ('od_front4', 'odfront', 200)):
    if not os.path.exists(f'{F}/{src}.png'): continue
    for r in range(3):
        row = [lum_alpha(c) for rr, cc, c in cells(f'{F}/{src}.png', 4, 3) if rr == r]
        boxes = [Image.fromarray((al > 30).astype(np.uint8) * 255).getbbox() for _, al in row]; u = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
        for c, (im, al) in enumerate(row): im.crop(u).resize((round((u[2] - u[0]) * H / (u[3] - u[1])), H), Image.LANCZOS).save(f'{FX}/{key}_f{r}{c}.png', optimize=True)
    done.append(src)
print('done', done)
