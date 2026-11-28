"""Cuts the B40 effect art into additive runtime textures (public/art/tactics/fx). Near-black is crushed to black so nothing hazes. python art/tactics/process_b40.py"""
import os, numpy as np
from PIL import Image
OUT = 'public/art/tactics/fx'; os.makedirs(OUT, exist_ok=True)
# name -> (longest side in px, keep centred on the frame centre)
SPEC = {'fx_cue_ring': (384, True), 'fx_cue_target': (384, True), 'fx_parry': (448, True), 'fx_barrier': (384, False), 'fx_perfect': (384, True), 'fx_warn': (384, True), 'fx_shock': (448, True), 'fx_column': (512, False), 'fx_streak': (640, False), 'fx_speed': (768, True), 'hit_kai': (320, True), 'hit_ren': (320, True), 'hit_sora': (320, True), 'hit_vex': (320, True), 'fx_dust': (448, False)}
total = 0
for name, (side, centred) in SPEC.items():
    a = np.asarray(Image.open(f'art/tactics/{name}.png').convert('RGB')).astype(np.float32)
    a = np.clip((a - 9) * 255 / 246, 0, 255).astype(np.uint8); ys, xs = np.nonzero(a.max(axis=2) > 6); H, W = a.shape[:2]
    if centred:
        r = int(max(abs(xs - W / 2).max(), abs(ys - H / 2).max())) + 2; box = (max(0, W // 2 - r), max(0, H // 2 - r), min(W, W // 2 + r), min(H, H // 2 + r))
    else: box = (max(0, xs.min() - 2), max(0, ys.min() - 2), min(W, xs.max() + 3), min(H, ys.max() + 3))
    im = Image.fromarray(a).crop(box); k = side / max(im.size); im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    p = f'{OUT}/{name}.webp'; im.save(p, 'WEBP', quality=88, method=6); total += os.path.getsize(p); print(name, im.size, os.path.getsize(p))
# the HUD draws a few of these in the DOM, where a blend mode cannot reach the canvas: give those real alpha (brightness becomes opacity)
for name in ['fx_perfect', 'fx_cue_ring', 'fx_speed']:
    a = np.asarray(Image.open(f'{OUT}/{name}.webp').convert('RGB')).astype(np.float32); al = a.max(axis=2); rgb = np.clip(a * 255 / np.maximum(al, 1)[..., None], 0, 255)
    p = f'{OUT}/{name}_a.webp'; Image.fromarray(np.dstack([rgb, al]).astype(np.uint8), 'RGBA').save(p, 'WEBP', quality=88, method=6); total += os.path.getsize(p)
print('total bytes', total)
