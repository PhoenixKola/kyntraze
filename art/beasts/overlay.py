"""Draws a zone's traced walk polygons (green), grass (yellow), exits (red) and spots (cyan) over its illustration. python art/beasts/overlay.py haven"""
import sys, json
from PIL import Image, ImageDraw
z = sys.argv[1]; d = json.load(open(f'src/beasts/world/areas/{z}.json', encoding='utf-8'))
im = Image.open(f'art/legends/source/b61_zone_{z}.png').convert('RGBA'); ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); g = ImageDraw.Draw(ov)
for p in d['walk']: g.polygon([tuple(q) for q in p], fill=(40, 255, 90, 70), outline=(40, 255, 90, 255))
for p in d['grass']: g.polygon([tuple(q) for q in p], fill=(255, 230, 40, 70), outline=(255, 230, 40, 255))
for e in d['exits']: x, y = e['at']; g.ellipse((x - 22, y - 22, x + 22, y + 22), outline=(255, 40, 40, 255), width=4); g.text((x + 26, y - 6), e['id'], fill=(255, 255, 255, 255))
for s in d['spots']: x, y = s['at']; g.ellipse((x - 9, y - 9, x + 9, y + 9), fill=(40, 220, 255, 230), outline=(0, 0, 0, 255)); g.text((x + 12, y - 6), s['id'], fill=(255, 255, 255, 255))
x, y = d['spawn']; g.ellipse((x - 12, y - 12, x + 12, y + 12), outline=(255, 0, 255, 255), width=4)
Image.alpha_composite(im, ov).convert('RGB').resize((1152, 768)).save(f'test-results/b61/overlay-{z}.png'); print('ok')
