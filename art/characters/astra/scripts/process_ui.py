"""Cuts the ASTRA UI/FX ImageGen sheets (art/characters/astra/ui) into public/ assets. python art/characters/astra/scripts/process_ui.py"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.join(os.path.dirname(__file__)))
import extract_parts as ep
kx = ep.kx
U = 'art/characters/astra/ui'; PUB = 'public'
def keyed(path):
    rgb = np.array(Image.open(path).convert('RGB')); bg = kx.background(rgb); a = np.dstack([rgb, np.where(bg, 0, 255).astype(np.uint8)]); return Image.fromarray(a, 'RGBA')
def trim(im): return im.crop(im.getbbox())
def fit(im, size):
    k = size / max(im.size); return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
# portraits (128 square, same size as every hero's portrait)
im = Image.open(f'{U}/portraits.png').convert('RGB'); W, H = im.size
for i, n in enumerate(['base', 'f1', 'f2']):
    c = im.crop((i * W // 3, 0, (i + 1) * W // 3, H)); s = min(c.size); c = c.crop(((c.width - s) // 2, 0, (c.width - s) // 2 + s, s)); c.resize((128, 128), Image.BOX).save(f'{PUB}/ui/heroes/astra-portrait-{n}.webp', 'WEBP', quality=92, method=6)
# crests
cr = keyed(f'{U}/crests.png'); W, H = cr.size
for i, n in enumerate(['base', 'form']):
    c = trim(cr.crop((i * W // 2, 0, (i + 1) * W // 2, H))); fit(c, 100).save(f'{PUB}/ui/heroes/astra-crest-{n}.webp', 'WEBP', quality=92, method=6, exact=True)
# ability icons: 3x2 per form
IC = ['auto', 'q', 'e', 'r', 'v', 'od']
for form, pre in (('base', 'astra'), ('dom', 'astra1'), ('emp', 'astra2')):
    s = keyed(f'{U}/icons_{form}.png'); W, H = s.size
    for k, n in enumerate(IC):
        c, r = k % 3, k // 3; cell = s.crop((c * W // 3, r * H // 2, (c + 1) * W // 3, (r + 1) * H // 2)); cell = trim(cell); fit(cell, 96).save(f'{PUB}/ui/icons/{pre}_{n}.png', optimize=True)
    # form emblem: the crest on a dark disc
    crest = Image.open(f'{PUB}/ui/heroes/astra-crest-{"base" if form == "base" else "form"}.webp').convert('RGBA'); d = Image.new('RGBA', (96, 96), (0, 0, 0, 0)); dr = ImageDraw.Draw(d)
    rim = {'base': (224, 178, 74, 255), 'dom': (200, 210, 214, 255), 'emp': (255, 201, 74, 255)}[form]; dr.ellipse((1, 1, 94, 94), fill=(14, 20, 32, 255), outline=rim, width=3)
    cc = fit(crest, 70); d.alpha_composite(cc, ((96 - cc.width) // 2, (96 - cc.height) // 2)); d.save(f'{PUB}/ui/icons/{pre}_f.png', optimize=True)
# FX sprites (additive: alpha from brightness)
fx = np.array(Image.open(f'{U}/fx.png').convert('RGB')).astype(np.float32); H, W = fx.shape[:2]; os.makedirs(f'{PUB}/art/fx/astra', exist_ok=True)
FXSIZE = {'orbit_blade': 52, 'shard': 44, 'well_core': 48, 'crush_ring': 284, 'spark': 64}   # texture px at scale 1 (the FX view scales from these)
NM = ['aura', 'orbit_blade', 'shard', 'well_core', 'well_ring', 'lens', 'crush_ring', 'impact', 'halo', 'spark']
for k, n in enumerate(NM):
    c, r = k % 5, k // 5; a = fx[r * H // 2:(r + 1) * H // 2, c * W // 5:(c + 1) * W // 5]; al = np.clip((a.max(2) - 18) * 1.5, 0, 255)
    im = Image.fromarray(np.dstack([a, al]).astype(np.uint8), 'RGBA'); box = Image.fromarray((al > 30).astype(np.uint8) * 255).getbbox(); fit(im.crop(box), FXSIZE.get(n, 256)).save(f'{PUB}/art/fx/astra/{n}.png', optimize=True); print(n, im.size)
# overdrive mantle beast (HUD), from the Orvath form sheets idle frame
for f in (1, 2):
    sh = Image.open(f'{PUB}/art/fam/orvath_f{f}.webp').convert('RGBA'); fr = sh.crop((0, 0, 256, 256)); fr = trim(fr); fit(fr, 256).save(f'{PUB}/ui/hud/beast_orvath{f}.webp', 'WEBP', quality=90, method=6, exact=True)
print('done')
