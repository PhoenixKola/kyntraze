"""Contact grid of numbered stills, aspect kept: python scripts/p04-grid.py <dir> <prefix> <out.png> [width=320] [cols=6] [first=0] [last=9999] [step=1]"""
import glob, os, sys
from PIL import Image, ImageDraw
d, pre, out = sys.argv[1:4]; cw = int(sys.argv[4]) if len(sys.argv) > 4 else 320; cols = int(sys.argv[5]) if len(sys.argv) > 5 else 6
lo = int(sys.argv[6]) if len(sys.argv) > 6 else 0; hi = int(sys.argv[7]) if len(sys.argv) > 7 else 9999; step = int(sys.argv[8]) if len(sys.argv) > 8 else 1
fs = sorted(f for f in (glob.glob(os.path.join(d, pre + '-*.png')) + glob.glob(os.path.join(d, pre + '-*.jpg'))) if lo <= int(os.path.basename(f)[len(pre) + 1:-4]) <= hi)[::step]
if not fs: sys.exit('no frames')
CROP = tuple(int(v) for v in os.environ['CROP'].split(',')) if os.environ.get('CROP') else None
load = lambda f: (lambda im: im.crop((CROP[0], CROP[1], CROP[0] + CROP[2], CROP[1] + CROP[3])) if CROP else im)(Image.open(f).convert('RGB'))
w0, h0 = load(fs[0]).size; ch = round(cw * h0 / w0)
rows = (len(fs) + cols - 1) // cols; g = Image.new('RGB', (cols * cw, rows * ch), (0, 0, 0)); dr = ImageDraw.Draw(g)
for i, f in enumerate(fs):
    im = load(f).resize((cw, ch)); x, y = (i % cols) * cw, (i // cols) * ch; g.paste(im, (x, y)); dr.text((x + 3, y + 2), os.path.basename(f)[len(pre) + 1:-4], fill=(255, 255, 0))
g.save(out); print(len(fs), 'frames')
