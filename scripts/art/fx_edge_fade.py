"""P06 M5: additive (black-background) effect frames whose bright art runs into the image edge show a hard straight cut
in game. This fades a narrow border band smoothly to black (black is invisible under ADD), leaving the art inside intact.

  python scripts/art/fx_edge_fade.py FILE...            dry run: per file, bright border px before -> after
  python scripts/art/fx_edge_fade.py --apply FILE...    write in place; originals backed up under .art-stage/fxfade-<stamp>/
  --alpha   painted glow art with an alpha channel (cut from a grid whose paintings spill across cells): the alpha, not the
            colour, ramps to 0 over the band with a plain smoothstep. Never use either mode on character sprites."""
import os, shutil, sys, time
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def border_bright(a):
    l = a[..., :3].max(2); return int((np.concatenate([l[0], l[-1], l[:, 0], l[:, -1]]) > 90).sum())


def mask(h, w, steps=4):
    band = max(6, round(min(h, w) * 0.07))
    ramp = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / band, 0, 1)
    m = np.outer(ramp(h), np.ones(w)) * np.outer(np.ones(h), ramp(w)); m = m * m * (3 - 2 * m)
    return np.round(m * steps) / steps if steps else m   # four steps keep pixel-art blocks flat


def fade(a):
    out = a.astype(float); out[..., :3] *= mask(*a.shape[:2])[..., None]
    return out.round().clip(0, 255).astype(np.uint8)


def drop_spill(a, share=0.12):
    # pieces of the neighbouring grid painting: detached, touching the border, small next to the main painting
    from scipy import ndimage
    lab, n = ndimage.label(a[..., 3] > 16, np.ones((3, 3)))
    if n < 2: return a
    sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1)); big = sizes.max()
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    out = a.copy(); grown = ndimage.binary_dilation
    for l in edge:
        if sizes[l - 1] < share * big: out[..., 3][grown(lab == l, iterations=2)] = 0
    return out


def fade_alpha(a):
    out = drop_spill(a).astype(float); out[..., 3] *= mask(*a.shape[:2], steps=0)
    return out.round().clip(0, 255).astype(np.uint8)


def fade_alpha_image(im):
    return Image.fromarray(fade_alpha(np.array(im.convert('RGBA'))), 'RGBA')


def border_alpha(a):
    al = a[..., 3]; return int((np.concatenate([al[0], al[-1], al[:, 0], al[:, -1]]) > 16).sum())


if __name__ == '__main__':
    args = sys.argv[1:]; apply = '--apply' in args; alpha = '--alpha' in args; files = [f for f in args if not f.startswith('--')]
    if not files: print(__doc__); sys.exit(2)
    bak = os.path.join(ROOT, '.art-stage', time.strftime('fxfade-%Y%m%d-%H%M%S'))
    for f in files:
        im = Image.open(f); mode = im.mode; a = np.array(im.convert('RGBA' if alpha or 'A' in mode else 'RGB')); b = fade_alpha(a) if alpha else fade(a)
        print(f'{f}: ' + (f'opaque border px {border_alpha(a)} -> {border_alpha(b)}' if alpha else f'bright border px {border_bright(a)} -> {border_bright(b)}'))
        if apply:
            dst = os.path.join(bak, os.path.relpath(os.path.abspath(f), ROOT)); os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy2(f, dst)
            if f.endswith('.webp'): Image.fromarray(b).save(f, 'WEBP', quality=90, method=6, exact=True)
            else: Image.fromarray(b).save(f, optimize=True)
    if apply: print('backup in', os.path.relpath(bak, ROOT))
