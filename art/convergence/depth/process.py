"""Cuts the painted sheets of the Rift host (abilities, relics, encounters) into the round icons of Convergence."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = Path(__file__).parent
OUT = HERE.parents[2] / 'public/art/convergence'
SHEETS = {
    'abilities': (96, ['cinder_mortar', 'chain_warden', 'shard_brood', 'rift_burrower', 'pulse_mender', 'null_herald']),
    'relics': (224, ['rose_spool', 'silent_bell', 'burrow_claws', 'cinder_fuse']),
    'neutrals': (224, ['first_hatching', 'shell_road', 'chain_hall', 'under_the_floor', 'null_procession', 'rift_host']),
}
for sheet, (size, names) in SHEETS.items():
    im = Image.open(HERE / f'{sheet}.png').convert('RGB')
    a = np.asarray(im).astype(int)
    solid = ndimage.binary_opening(~((a[..., 0] > 190) & (a[..., 2] > 190) & (a[..., 1] < 90)), iterations=3)
    solid = ndimage.binary_fill_holes(solid)
    lab, n = ndimage.label(solid)
    boxes = [b for i, b in enumerate(ndimage.find_objects(lab)) if (lab[b] == i + 1).sum() > 20000]
    assert len(boxes) == len(names), (sheet, len(boxes))
    row = im.height / 2
    boxes.sort(key=lambda b: ((b[0].start + b[0].stop) / 2 > row, b[1].start))
    for name, (ys, xs) in zip(names, boxes):
        cx, cy, r = (xs.start + xs.stop) / 2, (ys.start + ys.stop) / 2, min(xs.stop - xs.start, ys.stop - ys.start) / 2 - 2.5
        big = im.resize((size * 4, size * 4), Image.LANCZOS, box=(cx - r, cy - r, cx + r, cy + r))
        mask = Image.new('L', big.size, 0)
        ImageDraw.Draw(mask).ellipse((3, 3, size * 4 - 4, size * 4 - 4), fill=255)
        big.putalpha(mask)
        big.resize((size, size), Image.LANCZOS).save(OUT / sheet / f'{name}.webp', quality=90, method=6)
