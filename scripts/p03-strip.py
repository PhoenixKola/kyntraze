"""Native-size clip strip for review: python scripts/p03-strip.py <out.png> <scale> <folder>:<dir>:<Clip> ... (frames side by side, each row labelled)."""
import json, sys
from PIL import Image, ImageDraw
out, sc, specs = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
rows = []
for sp in specs:
    f, d, c = sp.split(':'); m = json.load(open(f'public/art/{f}/{d}/manifest.json')); a = m['animations'][c]
    im = Image.open(f'public/art/{f}/{d}/{a["sheet"]}').convert('RGBA'); W, H = a.get('frame_width', m['frame_width']), a.get('frame_height', m['frame_height'])
    rows.append((sp, [im.crop((i * W, 0, (i + 1) * W, H)) for i in range(a['frames'])], W, H))
mw = max(len(r[1]) * r[2] for r in rows) * sc; mh = sum((r[3] * sc + 14) for r in rows)
sheet = Image.new('RGBA', (mw, mh), (40, 44, 52, 255)); dr = ImageDraw.Draw(sheet); y = 0
for sp, frs, W, H in rows:
    dr.text((2, y), sp, fill=(255, 255, 255)); y += 14
    for i, fr in enumerate(frs): sheet.alpha_composite(fr.resize((W * sc, H * sc), Image.NEAREST), (i * W * sc, y))
    y += H * sc
sheet.save(out)
