"""Cuts the ORVATH ImageGen sheets into runtime assets: python art/fam/orvath_process.py
orvath_f0..f2.png (4x3 poses) -> public/art/fam/orvath_f<N>.webp (+ the orvath entry in manifest.json)
orvath_fx.png (3x3) -> public/art/fam/fx_orvath_f<N>_<shot|burst|sigil>.webp ; orvath_fuse.png (3x3) -> public/art/fam/fuse_orvath_<wrap|crest|flare>.webp (middle row)"""
import sys, os, json
import numpy as np
import importlib.util as _iu; _sp = _iu.spec_from_file_location('fx_edge_fade', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'scripts', 'art', 'fx_edge_fade.py')); fxfade = _iu.module_from_spec(_sp); _sp.loader.exec_module(fxfade)   # P06: border fade + spill drop
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.join(os.path.dirname(__file__)))
import importlib.util
src = open(os.path.join(os.path.dirname(__file__), 'process.py'), encoding='utf-8').read().split('manifest = {}')[0]   # flood / tidy helpers only
ns = {}; exec(compile(src, 'process_helpers', 'exec'), ns); flood, tidy = ns['flood'], ns['tidy']
SRC = 'art/fam'; PUB = 'public/art/fam'; FRAME_W = 256; man = json.load(open(f'{PUB}/manifest.json')); sizes = {}
for f in range(3):
    p = f'{SRC}/orvath_f{f}.png'
    if not os.path.exists(p): continue
    im = Image.open(p); W, H = im.size; cw, ch = W // 4, H // 3; k = FRAME_W / cw; fw, fh = FRAME_W, round(ch * k); cells = []
    for i in range(12):
        c, r = i % 4, i // 4; s = tidy(flood(im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)), enclosed=900)); cells.append(s.resize((fw, fh), Image.LANCZOS))
    for i in range(4, 8): cells[i] = cells[[0, 1, 2, 1][i - 4]].copy()   # the generated swim row carries motion-blur streaks that read as a smeared companion; the calm hover frames, moved by the sim, are crisp
    cells = [c.filter(ImageFilter.UnsharpMask(radius=1.4, percent=140, threshold=2)) for c in cells]
    cents = []
    for s in cells:
        al = np.asarray(s)[..., 3].astype(float); ys, xs = np.mgrid[0:fh, 0:fw]; t = al.sum() or 1; cents.append(((al * xs).sum() / t, (al * ys).sum() / t))
    cx = float(np.median([c[0] for c in cents])); cy = float(np.median([c[1] for c in cents])); sheet = Image.new('RGBA', (fw * 4, fh * 3), (0, 0, 0, 0))
    for i, s in enumerate(cells):
        dx, dy = round(cx - cents[i][0]), round(cy - cents[i][1]); fr = Image.new('RGBA', (fw, fh), (0, 0, 0, 0)); fr.paste(s, (dx, dy), s); sheet.paste(fr, ((i % 4) * fw, (i // 4) * fh))
    sheet.save(f'{PUB}/orvath_f{f}.webp', 'WEBP', quality=88, method=6, exact=True); sizes[f] = (fw, fh, round(cx), round(cy)); print('orvath', f, sizes[f])
if sizes:
    fw, fh, px, py = sizes.get(0) or next(iter(sizes.values())); man['orvath'] = {'fw': fw, 'fh': fh, 'cols': 4, 'rows': 3, 'px': px, 'py': py}; json.dump(man, open(f'{PUB}/manifest.json', 'w'))
p = f'{SRC}/orvath_fx.png'
if os.path.exists(p):
    im = Image.open(p); W, H = im.size
    for r in range(3):
        for c, kind in enumerate(['shot', 'burst', 'sigil']):
            s = tidy(flood(im.crop((c * W // 3, r * H // 3, (c + 1) * W // 3, (r + 1) * H // 3))), keep_streaks=False); s = s.crop(s.getbbox()); k = 320 / s.width
            s = s.resize((320, max(1, round(s.height * k))), Image.LANCZOS); s = fxfade.fade_alpha_image(s) if (r, kind) == (2, 'burst') else s; s.save(f'{PUB}/fx_orvath_f{r}_{kind}.webp', 'WEBP', quality=90, method=6, exact=True); print('fx', r, kind, s.size)
p = f'{SRC}/orvath_fuse.png'
if os.path.exists(p):
    im = Image.open(p).convert('RGB'); W, H = im.size
    for c, kind in enumerate(['wrap', 'crest', 'flare']):
        a = np.asarray(im.crop((c * W // 3, H // 3, (c + 1) * W // 3, 2 * H // 3))).astype(np.float32)   # the Astral row is the shipped fusion look (one fusion art per companion; silver-teal sits between all three forms)
        al = np.clip(a.max(2) * 1.35 - 12, 0, 255); s = Image.fromarray(np.dstack([a, al]).astype(np.uint8), 'RGBA'); s = s.crop(s.getbbox()); k = 360 / s.width
        s = fxfade.fade_alpha_image(s.resize((360, max(1, round(s.height * k))), Image.LANCZOS)); s.save(f'{PUB}/fuse_orvath_{kind}.webp', 'WEBP', quality=88, method=6, exact=True); print('fuse', kind, s.size)
