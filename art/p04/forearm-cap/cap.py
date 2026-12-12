"""P04 owner fix: Ren/Vex forearm parts were painted with an open, hollow cuff at the elbow end (a dark interior inside a light rim), so the
forearm read as a cut tube detached from the upper arm. This closes the cap: dark pixels enclosed by the rim in the top of the part are filled
with the cuff colour found below them in the same column, and the first filled row takes the rim colour so the elbow reads as a rounded dome.
Usage: python art/p04/forearm-cap/cap.py preview|apply   (originals are in git history)."""
import glob, sys
from PIL import Image
lum = lambda p: 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]
def cap(im):
    im = im.convert('RGBA'); w, h = im.size; px = im.load()
    op = [[px[x, y][3] >= 128 for x in range(w)] for y in range(h)]
    rows = [y for y in range(h) if any(op[y])]; top = rows[0]; region = top + max(4, (rows[-1] - top) * 2 // 5)
    hole = set()
    for y in range(top + 1, region):
        xs = [x for x in range(w) if op[y][x]]
        if len(xs) < 5: continue
        for x in range(xs[0] + 1, xs[-1]):
            p = px[x, y]
            if not op[y][x] or lum(p) > 70: continue
            above = [px[x, yy] for yy in range(top, y) if op[yy][x] and lum(px[x, yy]) > 70]
            if above: hole.add((x, y))
    if not hole: return im, 0
    out = im.copy(); po = out.load()
    for (x, y) in hole:
        below = next((px[x, yy] for yy in range(y + 1, h) if op[yy][x] and (x, yy) not in hole and lum(px[x, yy]) > 70), None)
        rim = next((px[x, yy] for yy in range(y - 1, top - 1, -1) if (x, yy) not in hole and op[yy][x] and lum(px[x, yy]) > 70), None)
        first = (x, y - 1) not in hole
        c = rim if first and rim else (below or rim)
        if c: po[x, y] = c
    for _ in range(3):   # dark gaps in the rim itself: fill a dark pixel that sits between two lit pixels on its row
        for y in range(top + 1, region):
            for x in range(1, w - 1):
                lit = lambda q: q[3] >= 128 and lum(q) > 70
                if lit(po[x, y]) or po[x, y][3] < 128 or not lit(po[x - 1, y]): continue
                e = x
                while e < w - 1 and po[e, y][3] >= 128 and not lit(po[e, y]) and e - x < 3: e += 1
                if e - x <= 3 and e < w and lit(po[e, y]):
                    l, r = po[x - 1, y], po[e, y]
                    for k in range(x, e): po[k, y] = tuple((l[i] + r[i]) // 2 for i in range(4)); hole.add((k, y))
    return out, len(hole)
mode = sys.argv[1] if len(sys.argv) > 1 else 'preview'
fs = sorted(f.replace('\\', '/') for h in ('ren', 'vex') for f in glob.glob(f'art/characters/{h}/**/parts/forearm_[nf].png', recursive=True))
tiles = []
for f in fs:
    a = Image.open(f).convert('RGBA'); b, n = cap(a); print(f, n)
    if mode == 'apply' and n: b.save(f)
    for im in (a, b):
        bg = Image.new('RGBA', (40, 40), (60, 50, 70, 255)); bg.alpha_composite(im.crop((0, 0, min(40, im.width), min(40, im.height)))); tiles.append(bg.resize((120, 120), Image.NEAREST))
if mode == 'preview':
    c = 12; g = Image.new('RGBA', (120 * c, 120 * ((len(tiles) + c - 1) // c)))
    for i, t in enumerate(tiles): g.paste(t, ((i % c) * 120, (i // c) * 120))
    g.save('test-results/p04-ren/forearm-cap-preview.png')
