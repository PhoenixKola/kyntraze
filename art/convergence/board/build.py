"""Builds the Convergence boards from the generated originals: python art/convergence/board/build.py [arena...]
Every painting is warped so its floor lands exactly on the projected board. TILT and FAR must match src/convergence/presentation/project.ts, and CW_* the constants in arenaArt.ts."""
import os, sys, cv2, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..')); OUT = os.path.join(ROOT, 'public', 'art', 'convergence', 'board'); os.makedirs(OUT, exist_ok=True)
TILT, FAR, BX = 0.66, 0.79, 3.25
CW_SCENE, CW_FLOOR = 130, 224
SCENE = (17.0, 13.4, 6.55)   # width, height and centre height of the scene canvas, in cells
FLOOR = (8.6, 6.0, 2.75)
X0, X1, R0, R1 = -0.82, 7.32, -0.96, 7.96   # the floor inside its rim: x in cells, rows
# the inner floor corners in each 1536x1024 original: top left, top right, bottom right, bottom left
QUAD = {'aether': [(510, 373), (1029, 373), (1157, 745), (379, 745)], 'gloam': [(498, 372), (1039, 372), (1160, 745), (377, 745)], 'ashen': [(500, 372), (1039, 372), (1162, 745), (376, 745)], 'paradox': [(498, 372), (1037, 372), (1162, 745), (376, 745)]}
TONE = {'aether': 0.78, 'gloam': 0.86, 'ashen': 0.86, 'paradox': 0.72}
def at(x, r, cw, cx, cy):
    s = 1 / (1 / FAR + (1 - 1 / FAR) * r / 7); k = 7 * 0.8660254 * TILT / (1 - FAR)
    return (cx + (x - BX) * cw * s, cy + cw * k * (s - (1 + FAR) / 2))
def quad(cw, cx, cy): return np.float32([at(X0, R0, cw, cx, cy), at(X1, R0, cw, cx, cy), at(X1, R1, cw, cx, cy), at(X0, R1, cw, cx, cy)])
def save(name, a, q):
    p = os.path.join(OUT, name + '.webp'); im = cv2.cvtColor(a, cv2.COLOR_BGRA2RGBA if a.shape[2] == 4 else cv2.COLOR_BGR2RGB); Image.fromarray(im).save(p, quality=q, method=6, alpha_quality=90); print(name, im.shape[1], 'x', im.shape[0], os.path.getsize(p) // 1024, 'KB')
def frame(box, cw): w, h, c = box; return int(w * cw), int(h * cw), w * cw / 2, c * cw
def scene(n):
    im = cv2.imread(os.path.join(HERE, n + '.png')); h, w = im.shape[:2]; W, H, cx, cy = frame(SCENE, CW_SCENE)
    M = cv2.getPerspectiveTransform(np.float32(QUAD[n]), quad(CW_SCENE, cx, cy)); big = cv2.warpPerspective(im, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    big = cv2.addWeighted(big, 1.35, cv2.GaussianBlur(big, (0, 0), 2.2), -0.35, 0)
    e = np.minimum(np.arange(w)[None, :], np.arange(w)[::-1][None, :]) / (w * 0.09); v = np.minimum(np.arange(h)[:, None], np.arange(h)[::-1][:, None]) / (h * 0.05)
    a = np.clip(np.minimum(e, v), 0, 1); a = a * a * (3 - 2 * a); m = cv2.warpPerspective((a * 255).astype(np.uint8), M, (W, H), borderValue=0); save(n, np.dstack([big, m]), 82)
    card = cv2.resize(im[90:954], (720, 405), interpolation=cv2.INTER_AREA); save(n + '-card', card, 82)
    back = cv2.GaussianBlur(cv2.resize(im, (768, 512), interpolation=cv2.INTER_AREA), (0, 0), 9); save(n + '-back', (back * 0.8).astype(np.uint8), 70)
def floor(n):
    im = cv2.imread(os.path.join(HERE, f'floor-{n}.png')); h, w = im.shape[:2]; c = int(w * 0.008); im = im[c:h - c, c:w - c]; h, w = im.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); dx = np.minimum(xx, w - 1 - xx) / w * 8.1; dy = np.minimum(yy, h - 1 - yy) / h * 7.7; edge = np.minimum(dx, dy)
    im = im.astype(np.float32); grey = im.mean(2, keepdims=True); im = grey + (im - grey) * 1.04; im = im * TONE[n] * (0.62 + 0.38 * np.clip(edge / 0.55, 0, 1) ** 0.7)[..., None]
    cut = np.clip((dx + dy - 0.42) / 0.03, 0, 1) * np.clip(edge / 0.02, 0, 1); W, H, cx, cy = frame(FLOOR, CW_FLOOR)
    M = cv2.getPerspectiveTransform(np.float32([(0, 0), (w, 0), (w, h), (0, h)]), quad(CW_FLOOR, cx, cy)); src = np.dstack([np.clip(im, 0, 255), cut * 255]).astype(np.uint8)
    save(n + '-floor', cv2.warpPerspective(src, M, (W, H), flags=cv2.INTER_LANCZOS4, borderValue=(0, 0, 0, 0)), 84)
def tiles():
    P = 240; w, h = int((X1 - X0) * P), int((R1 - R0) * 0.8660254 * P); yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); x = xx / P + X0; y = yy / P + R0 * 0.8660254; best = np.full((h, w), -9, np.float32); shade = np.zeros((h, w), np.float32); lit = np.zeros((h, w), np.float32); rng = np.random.default_rng(5)
    for r in range(8):
        for c in range(7):
            dx, dy = x - (c + (r % 2) * 0.5), y - r * 0.8660254; ax = np.stack([dx, -dx, dx * .5 + dy * .866, -dx * .5 - dy * .866, dx * .5 - dy * .866, -dx * .5 + dy * .866]); d = 0.5 - ax.max(0); up = d > best
            best = np.where(up, d, best); shade = np.where(up, rng.uniform(-1, 1), shade); l = np.array([.45, -.45, .85, -.85, -.55, .55], np.float32)[ax.argmax(0)]; lit = np.where(up, -l, lit)
    d = best; inside = d > 0; groove = np.exp(-(d / 0.012) ** 2) * 0.62; bev = np.exp(-((d - 0.034) / 0.017) ** 2) * inside; plate = np.clip(d / 0.05, 0, 1)
    white = bev * np.clip(lit, 0, 1) * 0.55 + plate * (0.055 + 0.035 * shade); black = groove + bev * np.clip(-lit, 0, 1) * 0.42 + inside * np.exp(-np.clip(d, 0, 1) / 0.09) * 0.12
    white = np.clip(white, 0, 1); black = np.clip(black, 0, 1); a = np.clip(white + black, 0, 1); g = np.where(a > 0, white / np.maximum(a, 1e-4), 0)
    W, H, cx, cy = frame(FLOOR, CW_FLOOR); M = cv2.getPerspectiveTransform(np.float32([(0, 0), (w, 0), (w, h), (0, h)]), quad(CW_FLOOR, cx, cy)); up = lambda m: cv2.warpPerspective(m.astype(np.float32), M, (W, H), flags=cv2.INTER_AREA)
    A = up(a); G = up(g * a) / np.maximum(A, 1e-4); G = (np.clip(G, 0, 1) * 255).astype(np.uint8); save('tiles', np.dstack([G, G, G, (A * 255).astype(np.uint8)]), 88)
def relics():
    d = os.path.join(ROOT, 'public', 'art', 'convergence', 'relics'); f = sorted(x for x in os.listdir(d) if x.endswith('.webp')); o = Image.new('RGBA', (48 * len(f), 48))
    for i, x in enumerate(f): o.paste(Image.open(os.path.join(d, x)).convert('RGBA').resize((48, 48), Image.LANCZOS), (48 * i, 0))
    o.save(os.path.join(OUT, 'relics.webp'), quality=92, method=6); print('relics', len(f))
if __name__ == '__main__':
    for n in sys.argv[1:] or QUAD:
        scene(n)
        if os.path.exists(os.path.join(HERE, f'floor-{n}.png')): floor(n)
    tiles(); relics()
