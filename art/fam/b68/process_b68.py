"""Cuts the B68 growth sheets (4x4: 12 combat poses + greeting, happy, rest, turn) into runtime sprite sheets. python art/fam/b68/process_b68.py [id...]
art/fam/b68/<id>_s<2|3>.png -> art/fam/native/<id>_s<N>.webp (native palette) -> public/art/fam/<id>_s<N>_f<form>.webp (per hero form, hue-remapped like the Stage I beasts) + manifest entries "<id>_s<N>" (4 cols x 4 rows)."""
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
src = open('art/fam/process.py', encoding='utf-8').read().split('manifest = {}')[0]; ns = {}; exec(compile(src, 'process_helpers', 'exec'), ns); flood, tidy = ns['flood'], ns['tidy']
rs = open('art/fam/recolor.py', encoding='utf-8').read().split('for fid, (centre')[0]; rn = {}; exec(compile(rs, 'recolor_helpers', 'exec'), rn); recolor, SPEC = rn['recolor'], rn['SPEC']
SRC = 'art/fam/b68'; OUT = os.environ.get('FAM_OUT', '.'); NAT = os.path.join(OUT, 'art/fam/native'); PUB = os.path.join(OUT, 'public/art/fam'); FW = 256; THR = {'fox': 5, 'guardian': 5}
def tone(im, hue, floor, vmul, smul=1.0):
    """gold / graphite for Orvath: set the hue and lift a saturation floor on the mid and bright pixels (a silver body cannot be hue-shifted)"""
    a = np.array(im.convert('RGBA')); alpha = a[..., 3].copy(); hsv = np.array(Image.fromarray(a[..., :3]).convert('HSV')).astype(np.float32); s, v = hsv[..., 1] / 255, hsv[..., 2] / 255
    if hue is not None: hsv[..., 0] = hue * 255 / 360; s = np.clip(np.maximum(s * smul, floor * np.clip((v - 0.25) / 0.5, 0, 1)), 0, 1)
    else: s = s * smul
    v = np.clip(v * vmul, 0, 1); hsv[..., 1] = s * 255; hsv[..., 2] = v * 255
    rgb = np.array(Image.fromarray(hsv.astype(np.uint8), 'HSV').convert('RGB')); return Image.fromarray(np.dstack([rgb, alpha]), 'RGBA')
from scipy import ndimage
def defringe(im, thr, passes=3, blob=None):
    """the generation sat on pure black: the anti-aliased rim keeps a dark stroke once the body is recoloured. Peel dark pixels off the silhouette edge (interior dark detail stays), then pull the edge colour from the nearest bright interior pixel."""
    a = np.array(im.convert('RGBA'))
    # enclosed black background (gaps between wings, coils and tails): any sizeable near-black blob goes, small ones (pupils, scale lines) stay
    dk = (a[..., :3].max(2) < (blob if blob is not None else thr + 10)) & (a[..., 3] > 0); lab, n = ndimage.label(dk, structure=np.ones((3, 3)))
    if n:
        sizes = ndimage.sum(dk, lab, range(1, n + 1)); big = np.isin(lab, [i + 1 for i, z in enumerate(sizes) if z >= 28])
        big = ndimage.binary_dilation(big, iterations=1); a[..., 3] = np.where(big, 0, a[..., 3])
    for _ in range(passes):
        solid = a[..., 3] > 40; edge = solid & ~ndimage.binary_erosion(solid, iterations=1); dark = a[..., :3].max(2) < thr
        a[..., 3] = np.where(edge & dark, 0, a[..., 3])
    solid = a[..., 3] > 40; edge = solid & ~ndimage.binary_erosion(solid, iterations=2); good = solid & ~edge
    idx = ndimage.distance_transform_edt(~good, return_distances=False, return_indices=True); near = a[idx[0], idx[1], :3]
    a[..., :3] = np.where(edge[..., None], (a[..., :3].astype(int) * 0.35 + near.astype(int) * 0.65).astype(np.uint8), a[..., :3])
    a[..., 3] = np.clip(ndimage.gaussian_filter(a[..., 3].astype(float), 0.8) * 1.15, 0, 255).astype(np.uint8); return Image.fromarray(a, 'RGBA')
MAGENTA = {'fox', 'dragon', 'phoenix', 'guardian', 'orvath'}
def keymag(c):
    a = np.array(c.convert('RGB')).astype(float); d = np.sqrt((255 - a[..., 0]) ** 2 + a[..., 1] ** 2 + (255 - a[..., 2]) ** 2)
    al = np.clip((d - 70) / 70.0, 0, 1)   # keyed under 70 from pure magenta, opaque past 140 (deep violets stay solid)
    bgm = al < 0.5; band = ndimage.binary_dilation(bgm, iterations=3) & ~bgm
    sc = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]; lim = a[..., 1] + 25
    for ch in (0, 2): a[..., ch] = np.where(band & (sc > 0), np.minimum(a[..., ch], np.maximum(lim, a[..., ch] - sc * 0.9)), a[..., ch])
    al = ndimage.gaussian_filter(al, 0.6); out = np.dstack([a, al * 255]).clip(0, 255).astype(np.uint8)
    lab, n = ndimage.label(out[..., 3] > 20)
    if n > 1:
        sz = ndimage.sum(out[..., 3] > 20, lab, range(1, n + 1)); keep = np.isin(lab, [i + 1 for i, z in enumerate(sz) if z >= 12]); out[..., 3] = np.where(keep, out[..., 3], 0)
    return Image.fromarray(out, 'RGBA')
DF = {'fox': 70, 'guardian': 60}
BLOB = {'fox': 5, 'guardian': 9, 'orvath': 26}
ORV = {0: (None, 0, 0.8, 0.3), 2: (44, 0.62, 1.04, 1.0)}   # form: hue, sat floor, value mul, sat mul (native form 1 is the silver-teal sheet)
os.makedirs(PUB, exist_ok=True); man = json.load(open(f'{PUB}/manifest.json' if os.path.exists(f'{PUB}/manifest.json') else 'public/art/fam/manifest.json'))
ids = sys.argv[1:] or ['dragon', 'fox', 'phoenix', 'guardian', 'orvath']
for cid in ids:
    for st in (2, 3):
        p = f'{SRC}/{cid}_s{st}.png'
        if not os.path.exists(p): print('missing', p); continue
        im = Image.open(p); W, H = im.size; cw, ch = W // 4, H // 4; k = FW / cw; fw, fh = FW, round(ch * k); cells = []
        M = cw // 8 if cid in MAGENTA else 0; MK = round(M * k)   # P06: magenta sheets are cut with a margin so a pose that crosses its source cell line stays whole
        padded = Image.new('RGB', (W + 2 * M, H + 2 * M), (255, 0, 255)); padded.paste(im.convert('RGB'), (M, M))
        for i in range(16):
            c, r = i % 4, i // 4
            if M:
                cr = keymag(padded.crop((c * cw, r * ch, (c + 1) * cw + 2 * M, (r + 1) * ch + 2 * M))); a = np.array(cr); lab, n = ndimage.label(a[..., 3] > 20)
                for j, (yy, xx) in enumerate(ndimage.center_of_mass(a[..., 3] > 20, lab, range(1, n + 1)) if n else []):
                    if not (M <= xx < M + cw and M <= yy < M + ch): a[..., 3][lab == j + 1] = 0   # a neighbour's art reaching into the margin
                s = Image.fromarray(a, 'RGBA')
            else: s = tidy(flood(im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)), thr=THR.get(cid, 26), enclosed=900))
            cells.append(s.resize((fw + 2 * MK, fh + 2 * MK), Image.LANCZOS))
        cells = cells if cid in MAGENTA else [defringe(c, DF.get(cid, 80), blob=BLOB.get(cid)) for c in cells]
        cells = [c.filter(ImageFilter.UnsharpMask(radius=1.2, percent=110, threshold=2)) for c in cells]
        cents = []
        for s in cells:
            al = np.asarray(s)[..., 3].astype(float); ys, xs = np.mgrid[0:s.height, 0:s.width]; t = al.sum() or 1; cents.append(((al * xs).sum() / t - MK, (al * ys).sum() / t - MK))
        cx = float(np.median([c[0] for c in cents[:12]])); cy = float(np.median([c[1] for c in cents[:12]]))
        old = man.get(f'{cid}_s{st}')
        if old and (old['fw'], old['fh']) == (fw, fh): cx, cy = float(old['px']), float(old['py'])   # P06: a re-cut keeps the shipped pivot, so placement in every mode is unchanged
        sheet = Image.new('RGBA', (fw * 4, fh * 4), (0, 0, 0, 0))
        for i, s in enumerate(cells):
            dx, dy = round(cx - cents[i][0]), round(cy - cents[i][1])
            box = s.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
            if box and box[0] > 0 and box[1] > 0 and box[2] < s.width and box[3] < s.height:   # a pose already cut in the source keeps its shift
                b = (box[0] - MK, box[1] - MK, box[2] - MK, box[3] - MK)
                if b[2] - b[0] <= fw: dx = max(-b[0], min(fw - b[2], dx))   # P06: centre the pose, but never push its art past the cell
                if b[3] - b[1] <= fh: dy = max(-b[1], min(fh - b[3], dy))
            fr = Image.new('RGBA', (fw, fh), (0, 0, 0, 0)); fr.paste(s, (dx - MK, dy - MK), s); sheet.paste(fr, ((i % 4) * fw, (i // 4) * fh))
        os.makedirs(NAT, exist_ok=True); sheet.save(f'{NAT}/{cid}_s{st}.webp', 'WEBP', quality=88, method=6, exact=True)
        man[f'{cid}_s{st}'] = {'fw': fw, 'fh': fh, 'cols': 4, 'rows': 4, 'px': round(cx), 'py': round(cy)}
        if cid == 'orvath':
            for f in range(3):
                out = sheet if f == 1 else tone(sheet, *ORV[f]); out.save(f'{PUB}/{cid}_s{st}_f{f}.webp', 'WEBP', quality=88, method=6, exact=True)
        else:
            centre, nat, forms = SPEC[cid]; sheet.save(f'{PUB}/{cid}_s{st}_f{nat}.webp', 'WEBP', quality=88, method=6, exact=True)
            for f, (hue, sk, vk) in forms.items(): recolor(sheet, centre, hue, sk, vk).save(f'{PUB}/{cid}_s{st}_f{f}.webp', 'WEBP', quality=88, method=6, exact=True)
        print(cid, st, fw, fh, round(cx), round(cy))
json.dump(man, open(f'{PUB}/manifest.json', 'w'))
