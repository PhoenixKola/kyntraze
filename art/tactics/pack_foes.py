"""Packs every Tactics foe into one aligned strip (public/art/tactics/foe/<id>.webp) with neighbour-frame spill removed, cuts the B41 backdrops, and writes src/tactics/presentation/foeArt.ts. Rush art is only read. python art/tactics/pack_foes.py"""
import json, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.signal import fftconvolve
OUT = 'public/art/tactics/foe'; os.makedirs(OUT, exist_ok=True); A = 'public/art'
removed_total = {}

def despill(im, name):
    """a small island detached from the body and resting against the side of its cell is a neighbour's pixel, not this foe's"""
    a = np.array(im); mask = a[..., 3] > 8; lab, n = ndi.label(mask, structure=np.ones((3, 3)))
    if n < 2: return im
    sizes = ndi.sum(mask, lab, range(1, n + 1)); main = int(np.argmax(sizes)) + 1; body = ndi.binary_dilation(lab == main, iterations=8)
    for k, box in enumerate(ndi.find_objects(lab), 1):
        if k == main or sizes[k - 1] > sizes[main - 1] * 0.05 or (body & (lab == k)).any(): continue
        if box[1].start <= 6 or box[1].stop >= a.shape[1] - 14: a[lab == k] = 0; removed_total[name] = removed_total.get(name, 0) + 1
    return Image.fromarray(a)

def grid(path, meta):
    m = json.load(open(meta)); fw, fh = m['frame_width'], m['frame_height']; im = Image.open(path).convert('RGBA'); c = m.get('columns', im.width // fw)
    return [im.crop(((i % c) * fw, (i // c) * fh, (i % c) * fw + fw, (i // c) * fh + fh)) for i in range(m['frames'])]

def keyed_strip(path, n):
    """cut a pure-green ImageGen strip into n trimmed RGBA cells"""
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]; spill = g - np.maximum(r, b)
    al = np.clip((120 - spill) * 255 / 90, 0, 255); g2 = np.where(spill > 0, np.maximum(r, b), g)
    rgba = Image.fromarray(np.dstack([r, g2, b, al]).astype(np.uint8), 'RGBA'); w = rgba.width // n
    return [rgba.crop((i * w, 0, (i + 1) * w, rgba.height)) for i in range(n)]

def align(frames, flyer):
    """put every trimmed frame on one canvas: slide it to best overlap the first frame (x, and y for flyers); grounded foes share a floor line"""
    boxes = [f.getbbox() or (0, 0, 1, 1) for f in frames]; cuts = [f.crop(b) for f, b in zip(frames, boxes)]
    ref = (np.asarray(cuts[0])[..., 3] > 40).astype(np.float32); offs = []
    for c in cuts:
        m = (np.asarray(c)[..., 3] > 40).astype(np.float32)
        corr = fftconvolve(ref, m[::-1, ::-1], mode='full'); H, W = m.shape
        if flyer:
            y, x = np.unravel_index(np.argmax(corr), corr.shape); offs.append((x - (W - 1), y - (H - 1)))
        else:
            dy = ref.shape[0] - H; row = dy + H - 1
            row = int(np.clip(row, 0, corr.shape[0] - 1)); x = int(np.argmax(corr[row])); offs.append((x - (W - 1), dy))
    x0 = min(o[0] for o in offs); y0 = min(o[1] for o in offs); x1 = max(o[0] + c.width for o, c in zip(offs, cuts)); y1 = max(o[1] + c.height for o, c in zip(offs, cuts))
    W, H = int(x1 - x0) + 4, int(y1 - y0) + 4; out = []
    for o, c in zip(offs, cuts):
        f = Image.new('RGBA', (W, H), (0, 0, 0, 0)); f.paste(c, (int(o[0] - x0) + 2, int(o[1] - y0) + 2)); out.append(f)
    pivot = (-x0 + 2 + ref.shape[1] / 2, -y0 + 2 + ref.shape[0])
    return out, pivot

SPEC = []  # (id, frames, pivot(px), states, target height, extras)
def add(i, frames, pivot, states, height, **extra):
    SPEC.append((i, frames, pivot, states, height, extra))

SMALL = {'idle': 0, 'walk': [0, 1, 2, 3], 'windup': 4, 'strike': 5, 'hurt': 6, 'death': [7]}
for rush, tid, h, extra in [('pursuer', 'pursuer', 165, {}), ('flanker', 'flanker', 150, {}), ('bruiser', 'bruiser', 235, {}), ('ranged', 'channeler', 185, {'hover': True}), ('aegis', 'aegis', 215, {}), ('cantor', 'cantor', 200, {'hover': True})]:
    src = f'{A}/tactics/foe_pursuer.webp' if rush == 'pursuer' else f'{A}/enemies/{rush}.png'   # B38's cleaned copy
    fs = [despill(f, tid) for f in grid(src, f'{A}/enemies/{rush}.json')]; m = json.load(open(f'{A}/enemies/{rush}.json'))
    add(tid, fs, tuple(m['origin_px']), SMALL, h, **extra)
for tid, h, extra, frames_map in [('warden', 335, {'crop': 408}, {'idle': 0, 'walk': [0, 1, 2, 3], 'windup': 4, 'strike': 5, 'windup2': 6, 'strike2': 7, 'windup3': 8, 'strike3': 9, 'recover': 10, 'hurt': 11, 'roar': 12, 'death': [13, 14, 15]}),
                                  ('seraph', 300, {'hover': True}, {'idle': 0, 'walk': [0, 1, 2, 3], 'windup': 4, 'strike': 5, 'windup2': 8, 'strike2': 9, 'windup3': 6, 'strike3': 7, 'recover': 10, 'hurt': 11, 'roar': 12, 'death': [13, 14, 15]})]:
    src = f'{A}/tactics/foe_warden.webp' if tid == 'warden' else f'{A}/bosses/{tid}.png'
    fs = [despill(f, tid) for f in grid(src, f'{A}/bosses/{tid}.json')]; m = json.load(open(f'{A}/bosses/{tid}.json'))
    if 'crop' in extra:
        fs = [f.crop((0, 0, f.width, extra['crop'])) for f in fs]
    add(tid, fs, tuple(m['origin_px']), frames_map, h, hover=extra.get('hover', False))
def b22(n, count_d):
    fs = [Image.open(f'{A}/b22/{n}_f{i}.png').convert('RGBA') for i in range(8)]
    fs += [Image.open(f'{A}/b22/{n}_d{i}.png').convert('RGBA') for i in range(count_d)]
    return fs
for n, h, fly in [('sky_lancer', 175, True), ('halo_scribe', 180, True), ('citadel_bulwark', 215, False), ('rift_mimic', 175, False), ('phase_harrier', 135, True), ('singularity_husk', 205, False)]:
    fs, pv = align(b22(n, 6), fly); add(n, fs, pv, {**SMALL, 'death': [7, 8, 9, 10, 11, 12, 13]}, h, hover=fly)
for n, tid, h, fly in [('castellan', 'castellan', 320, False), ('regent', 'regent', 290, True), ('oathkeeper', 'oathkeeper', 270, False), ('mirror_tyrant', 'mirror_tyrant', 290, True), ('chronophage', 'chronophage', 285, False), ('hollow_choir', 'hollow_choir', 250, True), ('sovereign', 'sovereign', 360, True),
                       ('choir_0', 'choir_line', 175, True), ('choir_1', 'choir_cone', 175, True), ('choir_2', 'choir_ring', 175, True), ('sovpart_0', 'sov_anchor', 145, False), ('sovpart_1', 'sov_arm', 135, True), ('sovpart_2', 'sov_head', 150, True)]:
    if os.path.exists(f'art/p04/tx-bosses/cut/{n}_p0.png'):
        # P04 closeout: the boss's own second and third attacks, recover, roar and a two-stage defeat (art/p04/tx-bosses)
        extra = [Image.open(f'art/p04/tx-bosses/cut/{n}_p{i}.png').convert('RGBA') for i in range(8)]
        fs, pv = align(b22(n, 0) + extra, fly)
        add(tid, fs, pv, {'idle': 0, 'walk': [0, 1, 2, 3], 'windup': 4, 'strike': 5, 'windup2': 8, 'strike2': 9, 'windup3': 10, 'strike3': 11, 'recover': 12, 'hurt': 6, 'roar': 13, 'death': [14, 15]}, h, hover=fly)
    else: fs, pv = align(b22(n, 0), fly); add(tid, fs, pv, SMALL, h, hover=fly)
sig = keyed_strip('art/tactics/halo_sigil.png', 4); fs, pv = align(sig, True); fs = [f.resize((max(1, f.width // 3), max(1, f.height // 3)), Image.LANCZOS) for f in fs]
add('halo_sigil', fs, (pv[0] / 3, pv[1] / 3), {'idle': 0, 'walk': [0], 'windup': 1, 'strike': 1, 'hurt': 2, 'death': [2, 3]}, 105, hover=True)

meta = {}
for tid, frames, pivot, states, height, extra in SPEC:
    fw, fh = frames[0].size; strip = Image.new('RGBA', (fw * len(frames), fh), (0, 0, 0, 0))
    for i, f in enumerate(frames): strip.paste(f, (i * fw, 0))
    strip.save(f'{OUT}/{tid}.webp', 'WEBP', lossless=True, quality=100, method=5)
    # a portrait for the turn queue and the encounter cards: the upper body of the still frame
    still = frames[states['idle']]; still = still.crop(still.getbbox()); side = int(min(still.width, still.height) * (0.8 if still.width < still.height else 1)); side = max(side, 8)
    top = still.crop((max(0, (still.width - side) // 2), 0, max(0, (still.width - side) // 2) + side, side)); os.makedirs('public/art/tactics/chip', exist_ok=True); top.resize((96, 96), Image.LANCZOS).save(f'public/art/tactics/chip/{tid}.webp', 'WEBP', quality=90, method=5)
    box = frames[states['idle']].getbbox(); ch, cw = box[3] - box[1], box[2] - box[0]; scale = round(height / ch, 3)
    meta[tid] = {'fw': fw, 'fh': fh, 'count': len(frames), 'ox': round(pivot[0] / fw, 4), 'oy': round(min(pivot[1], fh) / fh, 4), 'scale': scale,
                 'hpTop': int(round((pivot[1] - box[1]) * scale)) + 4, 'w': int(round(min(cw * scale * 0.5, 240))), 'hover': bool(extra.get('hover', False)), 'frames': states}
body = ',\n'.join(f'  {k}: {json.dumps(v, separators=(", ", ": "))}' for k, v in meta.items())
open('src/tactics/presentation/foeArt.ts', 'w', encoding='utf-8', newline='\n').write(
    "// GENERATED by art/tactics/pack_foes.py - do not edit. One aligned strip per foe in public/art/tactics/foe/; `ox`/`oy` are the feet, `hpTop` the height above them, `w` the body half-width on screen.\n"
    "export interface FoeFrames { idle: number; walk: number[]; windup: number; strike: number; windup2?: number; strike2?: number; windup3?: number; strike3?: number; recover?: number; roar?: number; hurt: number; death: number[] }\n"
    "export interface FoeArt { fw: number; fh: number; count: number; ox: number; oy: number; scale: number; hpTop: number; w: number; hover: boolean; frames: FoeFrames }\n"
    "export const FOE_ART: Record<string, FoeArt> = {\n" + body + ',\n};\n')
for n in ['ashen', 'aetherfall', 'paradox']:
    Image.open(f'art/tactics/{n}_bg.png').convert('RGB').resize((1600, 900), Image.LANCZOS).save(f'public/art/tactics/{n}_bg.webp', 'WEBP', quality=90, method=6)
# a contact sheet of the aligned strips for review
rows = [(t[0], t[1]) for t in SPEC]; H = 110; cols = max(len(f) for _, f in rows)
from PIL import ImageDraw
sheet = Image.new('RGB', (cols * 110, len(rows) * H), (48, 52, 64)); d = ImageDraw.Draw(sheet)
for y, (n, fs) in enumerate(rows):
    for x, f in enumerate(fs):
        g = f.copy(); g.thumbnail((106, H - 12)); sheet.paste(g, (x * 110 + 2, y * H + 11), g); d.text((x * 110 + 2, y * H), f'{n[:10]} {x}', fill=(255, 220, 120))
import sys
if len(sys.argv) > 1: sheet.save(sys.argv[1])
print('foes', len(meta), 'removed spill islands', removed_total, 'bytes', sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)))
