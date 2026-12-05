import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image
import layouts
def sheet(form):
    ims = []
    for view in ("south", "east", "north"):
        rig = layouts.make(view, form); ims.append(rig.render({}, (260, 300), (130, 270)))
    k = 3; row = Image.new("RGBA", (sum(i.width for i in ims) * k, 300 * k), (60, 70, 90, 255))
    for n, i in enumerate(ims):
        big = i.resize((i.width * k, i.height * k), Image.NEAREST); row.alpha_composite(big, (n * 260 * k, 0))
    c = Image.open(os.path.join(os.path.dirname(__file__), "..", "concept", f"astra-px-{form}.png")).convert("RGB"); c = c.resize((row.width, int(c.height * row.width / c.width)))
    out = Image.new("RGB", (row.width, row.height + c.height), (20, 20, 30)); out.paste(row.convert("RGB"), (0, 0)); out.paste(c, (0, row.height)); out.save(os.path.join(os.path.dirname(__file__), f"rest_{form}.png")); print(out.size)
for f in sys.argv[1:]: sheet(f)
