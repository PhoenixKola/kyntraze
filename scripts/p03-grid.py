"""Contact grid of numbered stills: python scripts/p03-grid.py <dir> <prefix> <out.png> [cell=180] [cols=10] [first=0] [last=999]"""
import glob, os, sys
from PIL import Image, ImageDraw
d, pre, out = sys.argv[1:4]; cell = int(sys.argv[4]) if len(sys.argv) > 4 else 180; cols = int(sys.argv[5]) if len(sys.argv) > 5 else 10
lo = int(sys.argv[6]) if len(sys.argv) > 6 else 0; hi = int(sys.argv[7]) if len(sys.argv) > 7 else 999
fs = sorted(f for f in glob.glob(os.path.join(d, pre + '-*.png')) if lo <= int(os.path.basename(f)[len(pre) + 1:-4]) <= hi)
rows = (len(fs) + cols - 1) // cols; g = Image.new('RGB', (cols * cell, rows * cell), (0, 0, 0)); dr = ImageDraw.Draw(g)
for i, f in enumerate(fs):
    im = Image.open(f).convert('RGB').resize((cell, cell)); g.paste(im, ((i % cols) * cell, (i // cols) * cell)); dr.text(((i % cols) * cell + 3, (i // cols) * cell + 2), os.path.basename(f)[len(pre) + 1:-4], fill=(255, 255, 0))
g.save(out); print(len(fs), 'frames')
