"""Portraits (3 forms), crests, key art, backdrops and the Rival Hunt mode art: python art/nemesis/process_extras.py"""
import os, sys, numpy as np
from PIL import Image
sys.path.insert(0, 'art/nemesis')
from process_b67 import keymag, SRC, PUB
IDS = ['vaelor', 'ilyra', 'draeven']
def rgba(p): return Image.fromarray(keymag(Image.open(p)), 'RGBA')
def trim(im, pad=6):
    b = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    return im.crop((max(0, b[0] - pad), max(0, b[1] - pad), min(im.width, b[2] + pad), min(im.height, b[3] + pad))) if b else im
for i, rid in enumerate(IDS):
    os.makedirs(f'{PUB}/{rid}', exist_ok=True)
    p = f'{SRC}/{rid}_portraits.png'
    if os.path.exists(p):
        im = rgba(p); w = im.width // 3
        for f in range(3):
            c = trim(im.crop((f * w, 0, (f + 1) * w, im.height))); c.thumbnail((420, 560), Image.LANCZOS); c.save(f'{PUB}/{rid}/portrait{f}.webp', quality=90, method=6)
        Image.open(f'{PUB}/{rid}/portrait1.webp').save(f'{PUB}/{rid}/portrait.webp', quality=90, method=6)
    if os.path.exists(f'{SRC}/crests.png'):
        im = rgba(f'{SRC}/crests.png'); w = im.width // 3; c = trim(im.crop((i * w, 0, (i + 1) * w, im.height))); c.thumbnail((256, 256), Image.LANCZOS); c.save(f'{PUB}/{rid}/crest.webp', quality=92, method=6)
    p = f'{SRC}/{rid}_keyart.png'
    if os.path.exists(p):
        k = Image.open(p).convert('RGB'); k.thumbnail((1000, 1100), Image.LANCZOS); k.save(f'{PUB}/{rid}/keyart.webp', quality=82, method=6)
    p = f'{SRC}/{rid}_backdrop.png'
    if os.path.exists(p):
        b = Image.open(p).convert('RGB'); b.thumbnail((1600, 900), Image.LANCZOS); b.save(f'{PUB}/{rid}/backdrop.webp', quality=78, method=6)
    print(rid, 'ok')
