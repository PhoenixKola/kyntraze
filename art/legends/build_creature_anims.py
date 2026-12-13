"""New Legends sprite frames for every creature card: a living idle loop, a casting loop, a recoil and a disintegration.
Rig workflow on each creature's own shipped frames (breathing from the feet, hover, wing beat, sway, core glow, dissolve), so proportions, palette and pixels stay exactly its own.
python art/legends/build_creature_anims.py [name ...]   writes public/art/legends/anim/*.webp and src/legends/content/creatureAnims.ts
(names given: only those are rebuilt, the rest of the index is kept; P04 added the Astra units' own pose sheets from src/legends/content/ownArt.ts)"""
import json, os, re, sys
import numpy as np
from PIL import Image

PAD, COLS = 14, 6
IDLE, CAST, RECOIL, FALL = 8, 6, 3, 7
FLYERS = {'sky_lancer', 'phase_harrier', 'seraph', 'astra_harbinger'}
SPINNERS = {'halo_sigil', 'choir_ring', 'sov_anchor', 'sov_head'}
OUT = 'public/art/legends/anim'

table = open('src/tactics/presentation/foeArt.ts', encoding='utf-8').read()
cards = open('src/legends/content/cards.ts', encoding='utf-8').read()
own = open('src/legends/content/ownArt.ts', encoding='utf-8').read()
used = sorted(set(re.findall(r"foeActor\('([a-z_]+)'", cards)))
only = set(sys.argv[1:])


def frame(sheet, meta, i):
    cols = sheet.width // meta['fw']
    x, y = (i % cols) * meta['fw'], (i // cols) * meta['fh']
    out = np.zeros((meta['fh'] + 2 * PAD, meta['fw'] + 2 * PAD, 4), np.uint8)
    out[PAD:-PAD, PAD:-PAD] = np.asarray(sheet.crop((x, y, x + meta['fw'], y + meta['fh'])))
    return out


def warp(img, cx, foot, top, dx=0.0, dy=0.0, tall=1.0, wide=1.0, sway=0.0, wing=0.0, phase=0.0, spin=0.0):
    """inverse nearest-neighbour mapping: every output pixel samples the source, so no holes and no blur"""
    h, w = img.shape[:2]
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float64)
    height = max(1.0, foot - top)
    rise = np.clip((foot - ys) / height, 0, 1.3)          # 0 at the feet, 1 at the head
    x = xs - dx - sway * np.sin(phase + rise * 2.4) * rise ** 2
    y = ys - dy
    half = max(1.0, w / 2 - PAD)
    reach = np.clip((np.abs(x - cx) - half * 0.22) / (half * 0.78), 0, 1)
    y = y - wing * reach ** 1.5                           # the outer parts beat up and down
    y = foot - (foot - y) / tall
    x = cx + (x - cx) / wide
    if spin:
        my = (foot + top) / 2
        c, s = np.cos(spin), np.sin(spin)
        x, y = cx + (x - cx) * c + (y - my) * s, my - (x - cx) * s + (y - my) * c
    xi, yi = np.rint(x).astype(int), np.rint(y).astype(int)
    ok = (xi >= 0) & (xi < w) & (yi >= 0) & (yi < h)
    out = np.zeros_like(img)
    out[ok] = img[yi[ok], xi[ok]]
    return out


def glow(img, amount):
    """lifts only the bright, saturated pixels: eyes, cores and energy"""
    out = img.astype(np.float64)
    rgb = out[..., :3]
    hi, lo = rgb.max(-1), rgb.min(-1)
    lit = ((hi > 150) & ((hi - lo) > 70) & (out[..., 3] > 0))[..., None]
    out[..., :3] = np.where(lit, np.clip(rgb + (255 - rgb) * amount + 26 * amount, 0, 255), rgb)
    return out.astype(np.uint8)


def flash(img, amount):
    out = img.astype(np.float64)
    out[..., :3] += (255 - out[..., :3]) * amount
    return out.astype(np.uint8)


def dissolve(img, p, rng):
    """the body breaks into motes from the top down, the motes drifting upward as they fade"""
    h, w = img.shape[:2]
    noise = rng.random((h // 3 + 1, w // 3 + 1)).repeat(3, 0).repeat(3, 1)[:h, :w]
    rows = np.linspace(0, 1, h)[:, None]
    gone = (noise * 0.7 + rows * 0.3) < p * 1.05
    body = img.copy(); body[gone] = 0
    lift = int(6 + p * 34)
    motes = np.zeros_like(img)
    src = np.where(gone[..., None] & (noise[..., None] > p * 0.55), img, 0)
    motes[:-lift] = src[lift:]
    motes[..., 3] = (motes[..., 3] * max(0.0, 1 - p)).astype(np.uint8)
    motes = flash(motes, 0.35)
    return np.where(body[..., 3:4] > 0, body, motes)


os.makedirs(OUT, exist_ok=True)
index = {}
if only:
    old = open('src/legends/content/creatureAnims.ts', encoding='utf-8').read()
    for n, fw, fh, ox, oy in re.findall(r'^  ([a-z_]+): \{ fw: (\d+), fh: (\d+), ox: ([\d.]+), oy: ([\d.]+) \},$', old, re.M):
        index[n] = {'fw': int(fw), 'fh': int(fh), 'ox': float(ox), 'oy': float(oy)}
for name in used:
    if only and name not in only:
        continue
    found = re.search(rf'^  {name}: (\{{.*\}}),$', table, re.M)
    meta = json.loads((found or re.search(rf'^  {name}: (\{{.*\}}),$', own, re.M)).group(1))
    sheet = Image.open(f'public/art/{"tactics" if found else "legends"}/foe/{name}.webp').convert('RGBA')
    f = meta['frames']
    idle, wind, hurt = frame(sheet, meta, f['idle']), frame(sheet, meta, f['windup']), frame(sheet, meta, f['hurt'])
    weight = lambda img: int((img[..., 3] > 40).sum())
    # the last fall pose that still has a body to break apart
    fallen = next((x for x in (frame(sheet, meta, i) for i in reversed(f['death'])) if weight(x) > 0.35 * weight(idle)), hurt)
    h, w = idle.shape[:2]
    cx, foot = meta['ox'] * meta['fw'] + PAD, meta['oy'] * meta['fh'] + PAD
    solid = np.where(idle[..., 3].max(1) > 20)[0]
    top = float(solid[0]) if len(solid) else PAD
    k = (foot - top) / 130.0                              # motion grows with the creature
    floats, flies = meta['hover'] or name in SPINNERS, name in FLYERS
    frames = []
    for i in range(IDLE):
        t = 2 * np.pi * i / IDLE
        a = np.sin(t)
        img = warp(idle, cx, foot, top,
                   dy=-(3.6 * k * (a + 0.2)) if (floats or flies) else 0,
                   tall=1 + (0.012 if floats else 0.028) * a, wide=1 - 0.010 * a,
                   sway=(2.6 if floats else 1.7) * k, wing=6.5 * k * np.sin(t + 0.6) if flies else 0, phase=t,
                   spin=0.05 * a if name in SPINNERS else 0)
        frames.append(glow(img, 0.30 * max(0.0, np.sin(t + 1.2))))
    for i in range(CAST):
        p = i / (CAST - 1)
        pulse = np.sin(np.pi * 3 * p)
        img = warp(wind, cx, foot, top, dx=-2.5 * k * p + 1.2 * k * pulse, dy=-(4.0 * k * p) if floats or flies else 0,
                   tall=1 + 0.045 * p, wide=1 - 0.022 * p, sway=2.0 * k * p, wing=-7 * k * p if flies else 0, phase=pulse)
        frames.append(glow(img, 0.2 + 0.75 * p))
    # the ivory Astra units would wash out to a white blob at full strength: they take a lighter recoil flash
    for i, (push, white) in enumerate([(-9, 0.3), (-6, 0.1), (-2, 0.0)] if name.startswith('astra_') else [(-9, 0.62), (-6, 0.24), (-2, 0.0)]):
        frames.append(flash(warp(hurt, cx, foot, top, dx=push * k, tall=1 - 0.035 * (RECOIL - i) / RECOIL, wide=1 + 0.03 * (RECOIL - i) / RECOIL), white))
    rng = np.random.default_rng(len(name) * 977)
    seed = rng.integers(1 << 30)
    for i in range(FALL):
        frames.append(dissolve(fallen, (i + 1) / FALL, np.random.default_rng(seed)))
    rows = (len(frames) + COLS - 1) // COLS
    out = Image.new('RGBA', (COLS * w, rows * h), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        out.paste(Image.fromarray(fr, 'RGBA'), ((i % COLS) * w, (i // COLS) * h))
    out.save(f'{OUT}/{name}.webp', format='WEBP', quality=90, alpha_quality=100, method=5)
    index[name] = {'fw': w, 'fh': h, 'ox': round(cx / w, 5), 'oy': round(foot / h, 5)}

ranges = f'idle: [0, {IDLE - 1}], cast: [{IDLE}, {IDLE + CAST - 1}], recoil: [{IDLE + CAST}, {IDLE + CAST + RECOIL - 1}], fall: [{IDLE + CAST + RECOIL}, {IDLE + CAST + RECOIL + FALL - 1}]'
index = dict(sorted(index.items()))
body = ''.join(f"  {n}: {{ fw: {m['fw']}, fh: {m['fh']}, ox: {m['ox']}, oy: {m['oy']} }},\n" for n, m in index.items())
open('src/legends/content/creatureAnims.ts', 'w', encoding='utf-8', newline='\n').write(
    '// GENERATED by art/legends/build_creature_anims.py - do not edit.\n'
    f'export const ANIM_RANGES = {{ {ranges} }} as const;\n'
    f'export const ANIM_FRAMES = {IDLE + CAST + RECOIL + FALL};\n'
    f'export const CREATURE_ANIMS: Readonly<Record<string, {{ fw: number; fh: number; ox: number; oy: number }}>> = {{\n{body}}};\n')
print(f'{len(index)} creatures, {sum(os.path.getsize(f"{OUT}/{n}.webp") for n in index) / 1e6:.1f} MB')
