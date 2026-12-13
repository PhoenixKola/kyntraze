"""P04 M4: cut the ImageGen pose sheets (poses_<unit>.png, 2x2 on magenta) into one Legends unit sheet per Astra unit.
Frames: 0-3 walk (0 = idle), 4 wind-up, 5 strike, 6 recoil, 7 fallen. Every pose is keyed, scaled by one factor per unit so the idle stands
as tall as the shipped render did, and stood on the same foot line, centred on its feet.
python art/p04/lg-astra-units/process_poses.py   writes public/art/legends/foe/<unit>.webp and src/legends/content/ownArt.ts"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

D = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(D)))
OUT = os.path.join(ROOT, 'public', 'art', 'legends', 'foe')
FH, FOOT = 512, 0.93
from gen_poses import UNITS


def key(cell):
    """magenta key with a despill on the fringe; keeps the figure and its detached pieces (orbiting moons, stones), drops specks"""
    a = cell.astype(np.float64)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mag = np.minimum(r, b) - g
    alpha = np.clip(1 - (mag - 60) / 90, 0, 1)
    alpha[(r > 200) & (b > 200) & (g < 90)] = 0
    m = alpha > 0.5
    lab, k = ndimage.label(m, structure=np.ones((3, 3)))
    if k:
        sz = ndimage.sum(m, lab, range(1, k + 1))
        keep = np.isin(lab, [i + 1 for i, s in enumerate(sz) if s >= max(60, sz.max() * 0.002)])
        alpha[~ndimage.binary_dilation(keep, iterations=2)] = 0
    rgb = a[..., :3].copy()
    spill = (alpha < 1) & (alpha > 0)
    rgb[..., 0] = np.where(spill, np.minimum(rgb[..., 0], rgb[..., 1] + 40), rgb[..., 0])
    rgb[..., 2] = np.where(spill, np.minimum(rgb[..., 2], rgb[..., 1] + 40), rgb[..., 2])
    out = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    return out


def bbox(img):
    ys, xs = np.where(img[..., 3] > 40)
    return xs.min(), ys.min(), xs.max(), ys.max()


def feet_x(img):
    ys, xs = np.where(img[..., 3] > 40)
    low = ys > ys.max() - (ys.max() - ys.min()) * 0.12
    return float(np.median(xs[low]))


def tilt(img, deg, pivot):
    im = Image.fromarray(img)
    return np.asarray(im.rotate(deg, resample=Image.BICUBIC, center=pivot))


def warp_walk(img, i):
    """a step: the body bobs and leans into the walk; the feet stay planted on the line"""
    t = 2 * np.pi * i / 4
    h, w = img.shape[:2]
    lift = int(round(3 * abs(np.sin(t))))
    lean = 1.5 * np.sin(t)
    out = tilt(img, -lean, (w / 2, FH * FOOT))
    out = np.roll(out, -lift, axis=0)
    return out


def build(unit):
    src = np.asarray(Image.open(os.path.join(D, f'poses_{unit}.png')).convert('RGB'))
    H, W = src.shape[:2]
    whole = key(src)
    lab, k = ndimage.label(whole[..., 3] > 0, structure=np.ones((3, 3)))
    cy, cx = np.array(ndimage.center_of_mass(whole[..., 3] > 0, lab, range(1, k + 1))).T if k else ([], [])
    cell_of = np.zeros(k + 1, int) - 1
    for i in range(k):
        cell_of[i + 1] = int(cy[i] >= H / 2) * 2 + int(cx[i] >= W / 2)
    owner = cell_of[lab]
    cells = []
    for i in range(4):
        c = whole.copy(); c[owner != i] = 0; cells.append(c)
    shipped = np.asarray(Image.open(os.path.join(D, f'ref_{unit}.png')).convert('RGB'))
    ref = key(shipped)
    rx0, ry0, rx1, ry1 = bbox(ref)
    ix0, iy0, ix1, iy1 = bbox(cells[0])
    s = (ry1 - ry0) / max(1, iy1 - iy0)
    s = min(s, (FH * FOOT - 14) / max(1, iy1 - iy0))
    poses, widths = [], []
    for c in cells:
        x0, y0, x1, y1 = bbox(c)
        crop = c[y0:y1 + 1, x0:x1 + 1]
        im = Image.fromarray(crop).resize((max(1, round(crop.shape[1] * s)), max(1, round(crop.shape[0] * s))), Image.LANCZOS)
        p = np.asarray(im)
        fx = feet_x(p)
        poses.append((p, fx))
        widths.append(max(fx, p.shape[1] - fx))
    half = int(np.ceil(max(widths))) + 10
    FW = max(512, 2 * half)
    FW += FW % 2
    frames = []
    for p, fx in poses:
        f = np.zeros((FH, FW, 4), np.uint8)
        top = int(round(FH * FOOT)) - p.shape[0]
        left = int(round(FW / 2 - fx))
        ys, xs = slice(max(0, top), top + p.shape[0]), slice(left, left + p.shape[1])
        f[ys, xs] = p[max(0, -top):]
        frames.append(f)
    idle, wind, strike, hurt = frames
    walk = [idle] + [warp_walk(idle, i) for i in (1, 2, 3)]
    fallen = tilt(hurt, 14, (FW / 2, FH * FOOT))
    fallen = np.roll(fallen, 10, axis=0)
    fallen[:10] = 0
    seq = walk + [wind, strike, hurt, fallen]
    sheet = Image.new('RGBA', (FW * 4, FH * 2), (0, 0, 0, 0))
    for i, f in enumerate(seq):
        sheet.paste(Image.fromarray(f), ((i % 4) * FW, (i // 4) * FH))
    sheet.save(os.path.join(OUT, f'{unit}.webp'), format='WEBP', quality=90, alpha_quality=100, method=5)
    ys = np.where(idle[..., 3].max(1) > 40)[0]
    hp_top = int(round(FH * FOOT - ys.min()))
    # w is the nominal width Actor sizes a unit by (the shipped single renders used 300), so the units keep their table scale
    return {'fw': FW, 'fh': FH, 'count': 8, 'ox': 0.5, 'oy': FOOT, 'scale': 1, 'hpTop': hp_top, 'w': 300, 'hover': False,
            'frames': {'idle': 0, 'walk': [0, 1, 2, 3], 'windup': 4, 'strike': 5, 'hurt': 6, 'death': [7]}}


if __name__ == '__main__':
    table = {u: build(u) for u in UNITS if os.path.exists(os.path.join(D, f'poses_{u}.png'))}
    body = ''.join(f'  {u}: {json.dumps(m)},\n' for u, m in table.items())
    open(os.path.join(ROOT, 'src', 'legends', 'content', 'ownArt.ts'), 'w', encoding='utf-8', newline='\n').write(
        '// GENERATED by art/p04/lg-astra-units/process_poses.py - do not edit.\n'
        '/** Legends units painted after B64 (no Tactics sheet): their own authored pose sheets, in the Tactics foe table shape */\n'
        'export const OWN_ART_TABLE: Readonly<Record<string, { fw: number; fh: number; count: number; ox: number; oy: number; scale: number; hpTop: number; w: number; hover: boolean; frames: { idle: number; walk: number[]; windup: number; strike: number; hurt: number; death: number[] } }>> = {\n'
        f'{body}}};\n')
    print(len(table), 'units', {u: (m['fw'], m['hpTop'], m['w']) for u, m in table.items()})
