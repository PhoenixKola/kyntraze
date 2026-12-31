"""Contact sheet of extracted poses beside the shipped Idle, on a mid grey: python art/p03/tools/contact.py <set> <out.png> <folder ...>"""
import json, os, sys
import posekit as k
from PIL import Image
set_, out, forms = sys.argv[1], sys.argv[2], sys.argv[3:]; rows = []
for f in forms:
    for v in k.VIEWS:
        idle = k.clip_frames(f, v, "Idle")[0]; cells = [idle.crop(k.bbox(idle))]
        d = os.path.join(k.HERE, "poses", f, v, "frames")
        cells += [Image.open(os.path.join(d, f"{set_}1_{i}.png")).convert("RGBA") for i in range(1, 9) if os.path.exists(os.path.join(d, f"{set_}1_{i}.png"))]
        rows.append(cells)
CW, CH = 190, 185; W = Image.new("RGBA", (CW * 9, CH * len(rows)), (92, 98, 112, 255))
for y, r in enumerate(rows):
    for x, c in enumerate(r): W.alpha_composite(c, (max(0, x * CW + (CW - c.width) // 2), max(0, (y + 1) * CH - 6 - c.height)))
W.convert("RGB").save(out)
