"""Packs the Rift host (art/enemies/depth) for Tactics: strips, portraits, and their rows in src/tactics/presentation/foeArt.ts. Every other row stays as pack_foes.py wrote it.
  python art/tactics/pack_rift.py; npx biome format --write src/tactics/presentation/foeArt.ts"""
import json, os, re, subprocess, sys, tempfile
from PIL import Image

OUT, CHIP, TS = 'public/art/tactics/foe', 'public/art/tactics/chip', 'src/tactics/presentation/foeArt.ts'
RIFT = {'cinder_mortar': (185, False), 'chain_warden': (220, False), 'shard_brood': (180, False), 'rift_burrower': (120, False), 'pulse_mender': (170, True), 'null_herald': (275, False), 'shardling': (92, False)}
STATES = {'idle': 0, 'walk': [0, 1, 2, 3], 'windup': 4, 'strike': 5, 'recover': 7, 'hurt': 6, 'death': [8, 9, 10, 11, 12, 13]}
src = open(TS, encoding='utf-8').read()
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run([sys.executable, 'scripts/depth-enemy-art.py', tmp, '1.5'], check=True, stdout=subprocess.DEVNULL)
    for n, (height, hover) in RIFT.items():
        fs = [Image.open(f'{tmp}/{n}_{s}.png').convert('RGBA') for s in [f'f{i}' for i in range(8)] + [f'd{i}' for i in range(6)]]
        fw, fh = fs[0].size
        strip = Image.new('RGBA', (fw * len(fs), fh))
        for i, f in enumerate(fs):
            strip.paste(f, (i * fw, 0))
        strip.save(f'{OUT}/{n}.webp', 'WEBP', lossless=True, quality=100, method=5)
        box = fs[0].getbbox()
        still = fs[0].crop(box)
        side = min(still.size)
        x = still.width - side if still.width > still.height * 1.15 else (still.width - side) // 2
        still.crop((x, 0, x + side, side)).resize((96, 96), Image.LANCZOS).save(f'{CHIP}/{n}.webp', 'WEBP', quality=90, method=5)
        w, h = box[2] - box[0], box[3] - box[1]
        scale = round(height / h, 3)
        row = {'fw': fw, 'fh': fh, 'count': len(fs), 'ox': 0.5, 'oy': round((box[3] - 1) / fh, 4), 'scale': scale, 'hpTop': height + 4, 'w': round(min(w * scale * 0.5, 240)), 'hover': hover, 'frames': STATES}
        src = re.sub(rf'\n  {n}: \{{.*?\n  \}},', '', src, flags=re.S)
        src = src.rstrip()[: -len('};')] + f'  {n}: {json.dumps(row)},\n}};\n'
        print(n, fw, fh, scale)
open(TS, 'w', encoding='utf-8', newline='\n').write(src)
