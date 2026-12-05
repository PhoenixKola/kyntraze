"""B66 Legends art for Astra: unit holograms (cutouts) + all card illustrations -> public/art/legends/{foe,cards}; extends src/legends/content/artList.ts. python art/legends/b66/process_b66.py"""
import os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, 'art/characters/astra/scripts')
import extract_parts as ep
kx = ep.kx
D = 'art/legends/b66'; FOE = 'public/art/legends/foe'; CARDS = 'public/art/legends/cards'; os.makedirs(FOE, exist_ok=True)
def cutout(im):
    rgb = np.array(im.convert('RGB')); bg = kx.background(rgb); a = np.where(bg, 0, 255).astype(np.uint8); out = Image.fromarray(np.dstack([rgb, a]), 'RGBA'); return out.crop(out.getchannel('A').getbbox())
def backdrop(seed):
    rng = np.random.default_rng(seed); W = 512; y, x = np.mgrid[0:W, 0:W].astype(np.float32) / W
    g = np.zeros((W, W, 3), np.float32); top = np.array([18, 30, 52]); bot = np.array([84, 62, 46]); g[:] = top * (1 - y[..., None]) + bot * y[..., None]
    r = np.hypot(x - 0.5, y - 0.62); g += (np.clip(1 - r * 1.8, 0, 1)[..., None] ** 2) * np.array([120, 92, 40]); 
    st = rng.random((W, W)) > 0.9985; g[st] = 255
    im = Image.fromarray(g.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)); d = ImageDraw.Draw(im)
    for rr in (150, 200, 250): d.ellipse((256 - rr, 330 - rr * 0.32, 256 + rr, 330 + rr * 0.32), outline=(224, 178, 74), width=1)
    return im.convert('RGBA')
def cell(path, cols, rows, k, inset=6):
    im = Image.open(path).convert('RGB'); W, H = im.size; c, r = k % cols, k // cols
    return im.crop((c * W // cols + inset, r * H // rows + inset, (c + 1) * W // cols - inset, (r + 1) * H // rows - inset)).resize((512, 512), Image.LANCZOS)
done = []
if os.path.exists(f'{D}/units.png'):
    im = Image.open(f'{D}/units.png').convert('RGB'); W, H = im.size
    for k, n in enumerate(['squire', 'sentinel', 'surveyor', 'keeper', 'duelist', 'adept', 'knight', 'harbinger', 'colossus']):
        c, r = k % 3, k // 3; sub = im.crop((c * W // 3, r * H // 3, (c + 1) * W // 3, (r + 1) * H // 3)); fig = cutout(sub)
        # hologram render: the figure on a 512 canvas, feet near the bottom, centred
        s = min(460 / fig.height, 440 / fig.width); fig = fig.resize((max(1, round(fig.width * s)), max(1, round(fig.height * s))), Image.LANCZOS)
        can = Image.new('RGBA', (512, 512), (0, 0, 0, 0)); can.alpha_composite(fig, ((512 - fig.width) // 2, 512 - 14 - fig.height)); can.save(f'{FOE}/astra_{n}.webp', 'WEBP', quality=90, method=6, exact=True)
        card = backdrop(k + 1); card.alpha_composite(can); card.convert('RGB').save(f'{CARDS}/astra_{n}.webp', 'WEBP', quality=88, method=6)
    done.append('units')
if os.path.exists(f'{D}/techniques.png'):
    for k, n in enumerate(['shards', 'crush', 'blades', 'collapse', 'horizon', 'crown', 'astral', 'imperial', 'worldbreaker']): cell(f'{D}/techniques.png', 3, 3, k).save(f'{CARDS}/astra_{n}.webp', 'WEBP', quality=88, method=6)
    done.append('techniques')
if os.path.exists(f'{D}/support.png'):
    for k, n in enumerate(['sigil', 'compass', 'halo', 'engine']): cell(f'{D}/support.png', 2, 2, k).save(f'{CARDS}/astra_{n}.webp', 'WEBP', quality=88, method=6)
    done.append('support')
if os.path.exists(f'{D}/busts.png'):
    for k, ids in enumerate([['astra_champion'], ['astra_f1'], ['astra_f2', 'astra_od']]):
        b = cell(f'{D}/busts.png', 3, 1, k, 4)
        for i in ids: b.save(f'{CARDS}/{i}.webp', 'WEBP', quality=88, method=6)
    done.append('busts')
if os.path.exists('public/art/beasts/sp/orvath_echo.webp'):
    cr = Image.open('public/art/beasts/sp/orvath_echo.webp').convert('RGBA'); s = min(470 / cr.width, 400 / cr.height); cr = cr.resize((round(cr.width * s), round(cr.height * s)), Image.LANCZOS)
    card = backdrop(77); card.alpha_composite(cr, ((512 - cr.width) // 2, 512 - 30 - cr.height)); card.convert('RGB').save(f'{CARDS}/astra_beast.webp', 'WEBP', quality=88, method=6); done.append('beast')
    # hologram of the companion is the sheet from the Rush art; nothing to cut
ids = [f[:-5] for f in os.listdir(CARDS) if f.startswith('astra_')]
p = 'src/legends/content/artList.ts'; s = open(p, encoding='utf8').read(); m = re.search(r"new Set\(\[(.*)\]\);", s, re.S); cur = re.findall(r"'([^']+)'", m.group(1)); allv = cur + [i for i in sorted(set(ids)) if i not in cur]
s = s[:m.start(1)] + ', '.join(f"'{x}'" for x in allv) + s[m.end(1):]; open(p, 'w', encoding='utf8').write(s); print('done', done, len(allv))
