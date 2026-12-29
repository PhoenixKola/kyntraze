"""Rear view: redraw every rigged clip after a change of parts/fist_side.png, without Blender, from the approved poses in rig/anim-data.json.
  python north_hands.py <form: ''|f1|f2> <old fist_side.png>   A clip is replaced only when the old part reproduces the shipped sheet.
  --write saves, --only Walk,Death limits the clips; SORA_SCRIPTS points at an older copy of dirs/scripts for clips made from older poses."""
import json, os, sys
import numpy as np
from PIL import Image
form, old = sys.argv[1], sys.argv[2]
SORA = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ROOT = os.path.abspath(os.path.join(SORA, '..', '..', '..'))
os.environ.update(KAI_ROOT=os.path.join(SORA, 'dirs' + ('-' + form if form else '')), KAI_DIR='north', **({'KAI_FORM': 'f1', 'KAI_PAD_TOP': '24'} if form else {}))
SCR = os.environ.get('SORA_SCRIPTS') or os.path.join(SORA, 'dirs', 'scripts')
sys.path[:0] = [SCR, os.path.join(SCR, '..', '..', '..', '_shared')]
only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None; PAD = 24
def draw(*k): return np.pad(r.render_final(*k), ((PAD, PAD), (PAD, PAD), (0, 0)))
import danim as a, drig as r, pose_style
PUB = os.path.join(ROOT, 'public', 'art', 'sora' + ('-' + form if form else ''), 'north'); ART = os.path.join(r.DIR_PATH, 'sheets')
man = json.load(open(os.path.join(PUB, 'manifest.json')))
new1, new8 = r.load_images(), r.load_images(True)
o = np.array(Image.open(old).convert('RGBA')); old1, old8 = dict(new1), dict(new8)
for k in new1:
    if k.startswith('fist_side'): old1[k] = (o, 1); old8[k] = (r.prefilter8(o), 8)
clips = {k['name']: k['frames'] for k in json.load(open(os.path.join(r.DIR_PATH, 'rig', 'anim-data.json')))['clips']}
solved = {}
for f in a.CLIPS:
    c = pose_style.apply(f(), 0.0); solved[c['name']] = a.solve_clip(c)
done = []
for name, e in man['animations'].items():
    if (name not in clips and name not in solved) or (only and name not in only): continue
    W, H = e.get('frame_width', man['frame_width']), e.get('frame_height', man['frame_height']); ox, oy = map(int, e.get('origin_px', man['origin_px']))
    x0, y0 = r.ROOT[0] - ox + PAD, r.ROOT[1] - oy + PAD
    sheet = np.array(Image.open(os.path.join(PUB, e['sheet'])).convert('RGBA'))
    if name in clips:
        fr = [(f['bones'], ({'far': 1} if f['far_leg_front'] else None), f['slots']) for f in clips[name]]
        order_of = [s[1] for s in solved[name]] if name in solved else [None] * len(fr)
        fr = [(b, order_of[i], s) for i, (b, _, s) in enumerate(fr)]
    else: fr = [(ch, order, slots) for ch, order, _, slots in solved[name]]
    diff = 0; out = []
    for i, (ch, order, slots) in enumerate(fr):
        was = draw(ch, old1, old8, slots, order); got = was[y0:y0 + H, x0:x0 + W]; want = sheet[:, i * W:(i + 1) * W]
        vis = (got[..., 3] > 0) | (want[..., 3] > 0); diff += int(((got != want).any(-1) & vis).sum())
        now = draw(ch, new1, new8, slots, order); full = np.zeros_like(now); full[y0:y0 + H, x0:x0 + W] = want   # touch-ups painted on the shipped sheet stay
        swap = (was != now).any(-1); full[swap] = now[swap]; out.append(full)
    per = diff / len(fr)
    if per > 60: print(form or 'base', name, 'KEPT, poses differ', round(per, 1), 'px per frame'); continue
    ys, xs = np.nonzero(np.any([f[..., 3] > 0 for f in out], 0))
    nx0, ny0, nx1, ny1 = min(x0, xs.min() - 2), min(y0, ys.min() - 2), max(x0 + W, xs.max() + 3), max(y0 + H, ys.max() + 3)
    nx0, ny0, nx1, ny1 = max(0, int(nx0)), max(0, int(ny0)), int(nx1), int(ny1)
    nw, nh = nx1 - nx0, ny1 - ny0; res = Image.new('RGBA', (nw * len(out), nh))
    for i, f in enumerate(out): res.paste(Image.fromarray(f[ny0:ny1, nx0:nx1]), (i * nw, 0))
    done.append((name, res, (nw, nh, r.ROOT[0] + PAD - nx0, r.ROOT[1] + PAD - ny0) if (nw, nh) != (W, H) else None)); print(form or 'base', name, 'ok', round(per, 1), (W, H), '->', (nw, nh))
if '--write' in sys.argv:
    am = json.load(open(os.path.join(ART, 'manifest.json')))
    for name, res, size in done:
        fn = man['animations'][name]['sheet']; res.save(os.path.join(PUB, fn), optimize=True); res.save(os.path.join(r.DIR_PATH, fn), optimize=True)
        for m in (man, am):
            if size and name in m['animations']: m['animations'][name].update(frame_width=size[0], frame_height=size[1], origin_px=[size[2], size[3]])
    for p, m in ((os.path.join(PUB, 'manifest.json'), man), (os.path.join(ART, 'manifest.json'), am)): json.dump(m, open(p, 'w', newline='\n'), indent=1)
