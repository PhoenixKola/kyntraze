"""Cuts the Fracture Tactics ImageGen art into runtime assets (public/art/tactics). python art/tactics/process.py"""
import os, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
OUT = 'public/art/tactics'; os.makedirs(OUT, exist_ok=True)
bg = Image.open('art/tactics/gloam_bg.png').convert('RGB').resize((1600, 900), Image.LANCZOS); bg.save(f'{OUT}/gloam_bg.webp', 'WEBP', quality=90, method=6)
ov0 = Image.open('art/tactics/light_overlay.png').convert('RGB'); ov = ov0.crop((0, 0, int(ov0.width * 0.64), int(ov0.height * 0.74))).resize((820, 534), Image.LANCZOS); ov.save(f'{OUT}/light_overlay.webp', 'WEBP', quality=85, method=6)
c = Image.open('art/tactics/crest.png').convert('RGB'); a = np.asarray(c).astype(np.int16); dark = a.max(axis=2) <= 22
lab, n = ndimage.label(dark); h, w = dark.shape; edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
bgm = np.isin(lab, list(edge)); al = Image.fromarray(np.where(bgm, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)); r = c.convert('RGBA'); r.putalpha(al)
r = r.crop(r.getbbox()).resize((384, 384), Image.LANCZOS); r.save(f'{OUT}/crest.webp', 'WEBP', quality=92, method=6, exact=True); print('ok')
# action icons: 4x2 medallions -> public/ui/icons/tx_*.png (96 px)
ic = Image.open('art/tactics/icons.png').convert('RGB'); W, H = ic.size
for i, n in enumerate(['guard', 'charge', 'form', 'revert', 'claw', 'bolt', 'volley', 'quake']):
    cx, cy = i % 4, i // 4; cell = ic.crop((cx * W // 4, cy * H // 2, (cx + 1) * W // 4, (cy + 1) * H // 2)); a = np.asarray(cell).astype(np.int16); dark = a.max(axis=2) <= 20
    lab, k = ndimage.label(dark); edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}; m = np.isin(lab, list(edge))
    al = Image.fromarray(np.where(m, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)); r = cell.convert('RGBA'); r.putalpha(al); r = r.crop(r.getbbox()).resize((96, 96), Image.LANCZOS); r.save(f'public/ui/icons/tx_{n}.png')
print('icons ok')
