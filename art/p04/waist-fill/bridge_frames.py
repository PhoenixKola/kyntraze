"""P04 closeout M8: the Ren/Vex waist gaps left in sheets that were shipped from their own solve (the restyled north form-ability sheets and
Vex II FlyHover/FlyRise), where the rig-based waist fill could not be applied. Frame-local: in a frame whose silhouette splits into an upper
body and the legs, the columns both share have their small gap (at most 14 rows) filled with the torso hem's most common cloth colour from just above
its outline, edged with the outline colour, which is what the rig's waist filler does. Anything that is not a torso over legs is left alone.
python art/p04/waist-fill/bridge_frames.py <split.json>   (split.json from split_audit.py) writes patched sheets to $P04_WORK/bridge"""
import json, os, sys, tempfile
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
WORK = os.path.join(os.environ.get('P04_WORK') or os.path.join(tempfile.gettempdir(), 'p04-art'), 'bridge')
GAP = 14


def bridge(fr):
    op = fr[..., 3] > 0; lab, n = ndimage.label(op, structure=np.ones((3, 3)))
    if n < 2: return fr, 0
    sz = ndimage.sum(op, lab, range(1, n + 1)); a, b = np.argsort(sz)[::-1][:2] + 1
    if sz[b - 1] < 0.25 * sz[a - 1]: return fr, 0   # a body split is two large halves; a loose hair strand, feather or effect shard is not
    ya, yb = ndimage.center_of_mass(op, lab, [a, b]); up, lo = (a, b) if ya[0] < yb[0] else (b, a)
    U, L = lab == up, lab == lo; out = fr.copy(); total = 0; cols = []
    for x in range(fr.shape[1]):
        uy, ly = np.nonzero(U[:, x])[0], np.nonzero(L[:, x])[0]
        if not len(uy) or not len(ly): continue
        ub = uy.max(); lt = ly[ly > ub].min() if (ly > ub).any() else None
        if lt is None or lt - ub - 1 < 1 or lt - ub - 1 > GAP or op[ub + 1:lt, x].any(): continue
        cols.append((x, ub, lt))
    if len(cols) < 8: return fr, 0   # a waist is a wide shared band
    outline = min((fr[ub, x, :3] for x, ub, _ in cols), key=lambda c: int(c.sum()))
    # one cloth colour for the whole gap (the most common hem colour above the outline), so belt studs and straps are not smeared downward
    hem = np.array([fr[max(0, ub - 2), x, :3] for x, ub, _ in cols if fr[max(0, ub - 2), x, 3] > 0]); dark = hem[hem @ np.array([0.299, 0.587, 0.114]) < 120]; hem = dark if len(dark) else hem   # waist cloth is dark on both: never a hand or skin crossing the hem
    vals, cnt = np.unique(hem, axis=0, return_counts=True); cloth = vals[cnt.argmax()]
    for k, (x, ub, lt) in enumerate(cols):
        edge = k == 0 or k == len(cols) - 1 or cols[k - 1][0] != x - 1 or cols[k + 1][0] != x + 1
        out[ub + 1:lt, x, :3] = outline if edge else cloth; out[ub + 1:lt, x, 3] = 255; total += lt - ub - 1
    return out, total


def main():
    split = json.load(open(sys.argv[1])); report = {}
    for key, frames in split.items():
        pub, d, clip = key.split('/')
        if pub.split('-')[0] not in ('ren', 'vex', 'kai', 'sora', 'astra') or clip in ('RunPunchUpper', 'RunLower'): continue   # the run layers are separate sheets by design
        m = json.load(open(f'{ROOT}/public/art/{pub}/{d}/manifest.json')); a = m['animations'][clip]
        fw, fh = a.get('frame_width', m['frame_width']), a.get('frame_height', m['frame_height'])
        sh = np.asarray(Image.open(f"{ROOT}/public/art/{pub}/{d}/{a['sheet']}").convert('RGBA')).copy(); cols = sh.shape[1] // fw; done = {}
        for i, *_ in frames:
            y, x = (i // cols) * fh, (i % cols) * fw; fr, k = bridge(sh[y:y + fh, x:x + fw]); sh[y:y + fh, x:x + fw] = fr
            if k: done[i] = int(k)
        od = f'{WORK}/{pub}/{d}'; os.makedirs(od, exist_ok=True); Image.fromarray(sh).save(f"{od}/{os.path.basename(a['sheet'])}")
        report[key] = done; print(key, done, flush=True)
    json.dump(report, open(f'{WORK}/report.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
