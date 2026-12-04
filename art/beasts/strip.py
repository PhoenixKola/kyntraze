"""Helper: thicken polylines into overlapping quads (the walkable area is a union of polygons). python art/beasts/strip.py zone  '[[x,y],...]' halfwidth [replace_index]"""
import sys, json, math
def strip(pts, w):
    out = []
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        dx, dy = x2 - x1, y2 - y1; l = math.hypot(dx, dy) or 1; nx, ny = -dy / l * w, dx / l * w
        out.append([[round(x1 + nx), round(y1 + ny)], [round(x2 + nx), round(y2 + ny)], [round(x2 - nx), round(y2 - ny)], [round(x1 - nx), round(y1 - ny)]])
    for x, y in pts:
        out.append([[round(x + w * math.cos(a * math.pi / 4)), round(y + w * math.sin(a * math.pi / 4))] for a in range(8)])
    return out
if __name__ == '__main__':
    z, pts, w = sys.argv[1], json.loads(sys.argv[2]), float(sys.argv[3]); p = f'src/beasts/world/areas/{z}.json'; d = json.load(open(p, encoding='utf-8'))
    if len(sys.argv) > 4: d['walk'][int(sys.argv[4])] = None
    d['walk'] = [q for q in d['walk'] if q] + strip(pts, w); json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False); print(len(d['walk']))
