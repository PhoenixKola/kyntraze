"""Target C6: presentation-only body sockets for Kai Stillfire Apex, measured from the published sprite frames (every clip, every facing, every frame).
Writes public/art/kai-f3/sockets.json  { "<textureKey>": { "fw", "fh", "s": [per frame: hx, hy, hr, nx, ny, slx, sly, srx, sry, px, py, top, bot] } } in sheet px (x right, y down).
h = head centre + radius (B23 detector), n = neck, sl / sr = screen-left / screen-right shoulder, p = pelvis, top / bot = silhouette rows. hr = 0 marks a frame with no reliable body.
Gameplay anchors are untouched; the runtime only reads this to pin cosmetic parts. Usage: python scripts/art/apex_sockets.py [--check]"""
import importlib.util, json, os, sys
import numpy as np
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); ART = os.path.join(ROOT, 'public', 'art', 'kai-f3'); OUT = os.path.join(ART, 'sockets.json')
def _b23():
    # b23-hair-anchors.py runs main() at import (no __main__ guard), which would rewrite hair-anchors.json: load only its function definitions
    import ast, types
    src = open(os.path.join(ROOT, 'scripts', 'b23-hair-anchors.py'), encoding='utf8').read(); tree = ast.parse(src)
    tree.body = [n for n in tree.body if isinstance(n, (ast.Import, ast.ImportFrom, ast.FunctionDef)) or (isinstance(n, ast.Assign) and not isinstance(n.value, ast.Call))]
    mod = types.ModuleType('b23'); mod.__file__ = os.path.join(ROOT, 'scripts', 'b23-hair-anchors.py'); exec(compile(tree, mod.__file__, 'exec'), mod.__dict__); return mod
b23 = _b23()
DIRS = ['south', 'north', 'east', 'west']

def run_span(row, x0, gap=2):
    w = len(row); x0 = int(min(max(x0, 0), w - 1))
    if not row[x0]:
        near = np.nonzero(row)[0]
        if not len(near): return None
        x0 = int(near[np.argmin(np.abs(near - x0))])
    l = x0; miss = 0
    while l > 0 and miss <= gap: l -= 1; miss = 0 if row[l] else miss + 1
    r = x0; miss = 0
    while r < w - 1 and miss <= gap: r += 1; miss = 0 if row[r] else miss + 1
    return l + gap, r - gap

def biggest(mask, min_px):
    from scipy import ndimage
    lab, n = ndimage.label(mask)
    if n == 0: return None
    sz = ndimage.sum(mask, lab, range(1, n + 1)); k = int(np.argmax(sz)) + 1
    return (lab == k) if sz[k - 1] >= min_px else None

def sockets(a, dirn):
    al = a[..., 3] > 128; rows = np.where(al.any(1))[0]
    if len(rows) < 30: return None
    top, bot = int(rows[0]), int(rows[-1]); fig = bot - top
    r, g, b = [a[..., k].astype(int) for k in range(3)]; mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b)
    # Stillfire hair: light, cool, low saturation (bandages are warm cream and fail b >= r - 8)
    hair = biggest(al & (mn > 120) & (b >= r - 8) & (mx - mn < 110), 60)
    if hair is not None:
        ys, xs = np.nonzero(hair); hw, hh = xs.max() - xs.min(), ys.max() - ys.min()
        hx = float(xs.mean()); hy = float(ys.mean() + (0.12 if dirn == 'north' else 0.26) * hh); hr = float(0.3 * max(hw, hh))
    else:
        h = b23.detect(a, dirn)
        if h is None:
            ys, xs = np.nonzero(al[top:top + int(fig * 0.3)]); h = (float(np.median(xs)), float(top + fig * 0.15), fig * 0.11)
        hx, hy, hr = h
    # pelvis: the orange sash when it shows, else the mid-body band
    sash = biggest(al & (r > 170) & (g > 110) & (g < 205) & (b < 110) & (r - b > 90), 25)
    if sash is not None: ys, xs = np.nonzero(sash); px, py = float(xs.mean()), float(ys.mean())
    else:
        band = al[top + int(fig * 0.50):top + int(fig * 0.62)]; ys, xs = np.nonzero(band)
        px, py = (float(np.median(xs)) if len(xs) else hx), float(top + fig * 0.56)
    ax, ay = px - hx, py - hy; L = max(1.0, float(np.hypot(ax, ay))); ux, uy = ax / L, ay / L
    nx, ny = hx + ax * 0.3, hy + ay * 0.3   # Kai's proportions: neck ~30 %, shoulder line ~43 % of the way from head centre to sash
    sx, sy = hx + ax * 0.43, hy + ay * 0.43
    # shoulder half-width: the opaque run across the body, perpendicular to the spine
    vx, vy = -uy, ux; half = []
    for sg in (1, -1):
        d = 0
        for t in range(1, int(hr * 3)):
            qx, qy = int(round(sx + vx * sg * t)), int(round(sy + vy * sg * t))
            if 0 <= qx < al.shape[1] and 0 <= qy < al.shape[0] and al[qy, qx]: d = t
            elif t - d > 2: break
        half.append(d)
    hw = min(max(min(half) - hr * 0.3, hr * 0.9), hr * 2.0)
    a1, a2 = (sx - vx * hw, sy - vy * hw), (sx + vx * hw, sy + vy * hw); l, rr = (a1, a2) if a1[0] <= a2[0] else (a2, a1)
    return [hx, hy, hr, nx, ny, l[0], l[1], rr[0], rr[1], px, py, float(top), float(bot)]

def smooth(vals):
    out = list(vals)
    for i, v in enumerate(vals):
        if v is None: continue
        nb = [vals[j] for j in range(max(0, i - 2), min(len(vals), i + 3)) if vals[j] is not None]
        if len(nb) < 3: continue
        med = np.median(np.array(nb), axis=0)
        if np.abs(np.array(v[:11]) - med[:11]).max() > 12: out[i] = list(med)
    return out

def build():
    table = {}
    for d in DIRS:
        m = json.load(open(os.path.join(ART, d, 'manifest.json'), encoding='utf8'))
        for clip, info in m['animations'].items():
            fw = info.get('frame_width') or m['frame_width']; fh = info.get('frame_height') or m['frame_height']; n = info['frames']
            arr = np.array(Image.open(os.path.join(ART, d, info['sheet'])).convert('RGBA'))
            found = smooth([sockets(arr[:fh, i * fw:(i + 1) * fw], d) for i in range(n)])
            flat = []
            for f in found: flat += [0.0] * 13 if f is None else [round(float(x), 1) for x in f]
            table[f'kaif3-{d}-{clip}'] = {'fw': fw, 'fh': fh, 's': flat}
    return table

if __name__ == '__main__':
    t = build(); txt = json.dumps(t, separators=(',', ':'))
    if '--check' in sys.argv:
        cur = open(OUT, encoding='utf8').read() if os.path.exists(OUT) else ''
        ok = cur == txt; print('sockets.json', 'up to date' if ok else 'STALE: run python scripts/art/apex_sockets.py'); sys.exit(0 if ok else 1)
    open(OUT, 'w', encoding='utf8').write(txt)
    miss = sum(1 for v in t.values() for i in range(0, len(v['s']), 13) if v['s'][i + 2] == 0)
    print(len(t), 'clips,', sum(len(v['s']) // 13 for v in t.values()), 'frames,', miss, 'without a body,', os.path.getsize(OUT) // 1024, 'KB')
