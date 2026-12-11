"""Contact sheet of P03 stills cropped around the screen centre (the camera follows the fighter). Usage: python scripts/p03-sheet.py <dir> <out.png> <cropW> <cropH> name1 name2 ..."""
import sys
from PIL import Image, ImageDraw
d, out, cw, ch, names = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5:]
cols = 2 if len(names) <= 4 else 3; rows = (len(names) + cols - 1) // cols
sheet = Image.new('RGB', (cw * cols, (ch + 18) * rows), (20, 20, 24)); dr = ImageDraw.Draw(sheet)
for i, n in enumerate(names):
    im = Image.open(f'{d}/{n}.png'); cx, cy = im.width // 2, im.height // 2
    c = im.crop((cx - cw // 2, cy - ch // 2, cx + cw // 2, cy + ch // 2)); x, y = (i % cols) * cw, (i // cols) * (ch + 18)
    sheet.paste(c, (x, y + 18)); dr.text((x + 4, y + 3), n, fill=(255, 255, 255))
sheet.save(out)
