"""Draws each area's walkable polygons, blockers and points over its painted map for visual checking: python art/tactics/check_areas.py [out_dir] (default test-results/tx/areas)."""
import json, os, sys
from PIL import Image, ImageDraw

out = sys.argv[1] if len(sys.argv) > 1 else 'test-results/tx/areas'
os.makedirs(out, exist_ok=True)
areas = json.load(open('src/tactics/campaign/areas.json', encoding='utf-8'))
for name, a in areas.items():
    im = Image.open(f"art/tactics/{a['map']}.png").convert('RGBA').resize((1536, 1024))
    over = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(over)
    for poly in a['walk']: d.polygon([tuple(p) for p in poly], fill=(0, 255, 90, 60), outline=(0, 255, 90, 255))
    for poly in a['blocked']: d.polygon([tuple(p) for p in poly], fill=(255, 40, 40, 110), outline=(255, 40, 40, 255))
    for x, y, r in a['solids']: d.ellipse((x - r, y - r * 0.6, x + r, y + r * 0.6), fill=(255, 40, 40, 110))
    points = [('spawn', a['spawn'], (255, 255, 255)), ('gate', a['gate'], (0, 200, 255)), ('rest', a['rest'], (255, 230, 0))]
    points += [(k, v, (255, 80, 255)) for k, v in a['npcs'].items()] + [(k, v, (255, 60, 60)) for k, v in a['markers'].items()] + [(k, v, (255, 160, 0)) for k, v in a['parts'].items()]
    for label, (x, y), c in points:
        d.ellipse((x - 8, y - 8, x + 8, y + 8), fill=c + (255,), outline=(0, 0, 0, 255)); d.text((x + 10, y - 6), label, fill=(255, 255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0, 255))
    Image.alpha_composite(im, over).convert('RGB').save(f'{out}/{name}.jpg', quality=88)
    print(name)
