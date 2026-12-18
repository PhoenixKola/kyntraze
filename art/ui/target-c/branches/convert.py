"""Masters are the generated scenes re-saved as quality-95 WebP (gen_all.py writes PNG; re-save before running this). Write runtime derivatives public/ui/branches/<id>.webp (760 px wide, ~2.2:1) from the raw branch scenes; pass ids to limit."""
import glob, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', '..', '..', 'public', 'ui', 'branches')
os.makedirs(OUT, exist_ok=True)
for p in sorted(glob.glob(os.path.join(HERE, '*.webp'))):
    n = os.path.basename(p)[:-5]
    if sys.argv[1:] and n not in sys.argv[1:]: continue
    im = Image.open(p).convert('RGB'); w = 760; im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    dst = os.path.join(OUT, n + '.webp'); im.save(dst, 'WEBP', quality=82, method=6); print(n, im.size, os.path.getsize(dst) // 1024, 'KB')
