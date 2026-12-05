"""Review montage: python art/fam/b68/montage.py out.png id:stage:form ... (frames 0,5,9,12,14,15 of each on a dark ground)"""
import sys, json; from PIL import Image
MAN = json.load(open('public/art/fam/manifest.json'))
out = sys.argv[1]; items = sys.argv[2:]; frames = [0, 5, 9, 11, 12, 14, 15]; W, H = 256, 192
im = Image.new('RGBA', (128 * len(frames), 96 * len(items)), (28, 30, 40, 255))
for r, it in enumerate(items):
    cid, st, f = it.split(':'); sh = Image.open(f'public/art/fam/{cid}_s{st}_f{f}.webp').convert('RGBA'); W, H = MAN[f'{cid}_s{st}']['fw'], MAN[f'{cid}_s{st}']['fh']
    for c, fr in enumerate(frames):
        x, y = (fr % 4) * W, (fr // 4) * H; cell = sh.crop((x, y, x + W, y + H)); cell.thumbnail((128, 96)); im.alpha_composite(cell, (c * 128, r * 96))
im.convert('RGB').save(out)
