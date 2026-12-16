"""P06 M5: additive (black-background) effect frames whose bright art runs into the image edge show a hard straight cut
in game. This fades a narrow border band smoothly to black (black is invisible under ADD), leaving the art inside intact.

  python scripts/art/fx_edge_fade.py FILE...            dry run: per file, bright border px before -> after
  python scripts/art/fx_edge_fade.py --apply FILE...    write in place; originals backed up under .art-stage/fxfade-<stamp>/
Only for ADD-blended art on black; never run it on alpha-blended sprites."""
import os, shutil, sys, time
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def border_bright(a):
    l = a[..., :3].max(2); return int((np.concatenate([l[0], l[-1], l[:, 0], l[:, -1]]) > 90).sum())


def fade(a):
    h, w = a.shape[:2]; band = max(6, round(min(h, w) * 0.07))
    ramp = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / band, 0, 1)
    m = np.outer(ramp(h), np.ones(w)) * np.outer(np.ones(h), ramp(w)); m = np.round(m * m * (3 - 2 * m) * 4) / 4   # smoothstep in four steps, so the pixel blocks stay flat
    out = a.astype(float); out[..., :3] *= m[..., None]
    return out.round().clip(0, 255).astype(np.uint8)


if __name__ == '__main__':
    args = sys.argv[1:]; apply = '--apply' in args; files = [f for f in args if f != '--apply']
    if not files: print(__doc__); sys.exit(2)
    bak = os.path.join(ROOT, '.art-stage', time.strftime('fxfade-%Y%m%d-%H%M%S'))
    for f in files:
        im = Image.open(f); mode = im.mode; a = np.array(im.convert('RGBA' if 'A' in mode else 'RGB')); b = fade(a)
        print(f'{f}: bright border px {border_bright(a)} -> {border_bright(b)}')
        if apply:
            dst = os.path.join(bak, os.path.relpath(os.path.abspath(f), ROOT)); os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy2(f, dst)
            Image.fromarray(b).save(f, optimize=True)
    if apply: print('backup in', os.path.relpath(bak, ROOT))
