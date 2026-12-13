"""P04 closeout M8: close the hollow forearm cuff inside the 50 north/south form-ability sheets that were shipped from their own (B54) solve and
so could not be re-rendered from the rig. Frame-local: the sheets keep the rig parts' palette pixel for pixel, so the hollow shows as the part's own
hole colours enclosed by its own cuff-rim colours (on at least three of four sides, within 4 px); only those pockets are filled, each pixel
with its nearest rim colour, which is what the cap did to the part (a closed, rounded cuff). Poses are foreshortened in these solves, so no
template of the part is assumed; occluded cuffs have no enclosed pocket and keep their pixels. Nothing else in the frame changes; sizes, frame counts and manifests are untouched.
python art/p04/forearm-cap/cuff_frames.py [list.json]   writes patched sheets + report to $P04_WORK/cuff (default: temp folder)"""
import io, json, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
WORK = os.path.join(os.environ.get('P04_WORK') or os.path.join(tempfile.gettempdir(), 'p04-art'), 'cuff')
CAP = '5552a1f'   # the commit that capped the 48 forearm parts; its parent holds the hollow originals
REN = ['Jab', 'Hook', 'Cyclone', 'Rampage', 'Pound', 'NovaCharge', 'Takeoff']
VEX = ['Strike1', 'Strike2', 'Strike3', 'Strike4', 'CastQ', 'CastE', 'CastR', 'VCharge', 'VRelease', 'Takeoff', 'Hover', 'Blink']


def git_png(rev, path):
    return np.asarray(Image.open(io.BytesIO(subprocess.check_output(['git', 'show', f'{rev}:{path}'], cwd=ROOT))).convert('RGBA'))


def unmatched():
    """the shipped sheets whose public file is not the art tree's rig render (the ones publish.py had to leave)"""
    import hashlib
    h = lambda p: hashlib.sha1(open(p, 'rb').read()).hexdigest()
    out = []
    for hero, clips in (('ren', REN), ('vex', VEX)):
        for form in ('f1', 'f2'):
            for d in ('north', 'south'):
                pub, art = f'{ROOT}/public/art/{hero}-{form}/{d}', f'{ROOT}/art/characters/{hero}/{form}/{d}/sheets'
                pm, am = json.load(open(f'{pub}/manifest.json'))['animations'], json.load(open(f'{art}/manifest.json'))['animations']
                for c in clips:
                    if c not in pm: continue
                    a = f"{art}/{os.path.basename(am[c]['sheet'])}" if c in am else None
                    if not (a and os.path.exists(a) and h(f"{pub}/{pm[c]['sheet']}") == h(a)): out.append((hero, form, d, c))
    return out


def palette(old, new):
    """the part's cuff rim colours (lit pixels in its top two fifths) and its hole colours (the dark pixels the cap filled)"""
    op = old[..., 3] > 128; rows = np.where(op.any(1))[0]; top, bot = rows[0], rows[0] + max(4, (rows[-1] - rows[0]) * 2 // 5)
    lum = old[..., :3] @ np.array([0.299, 0.587, 0.114]); ch = (old != new).any(-1) & op
    rim = old[top:bot][op[top:bot] & (lum[top:bot] > 70) & ~ch[top:bot]][:, :3]
    return np.unique(rim, axis=0), np.unique(old[ch][:, :3], axis=0)


def keyof(a): return a[..., 0].astype(np.int64) * 65536 + a[..., 1].astype(np.int64) * 256 + a[..., 2].astype(np.int64)


def patch_frame(fr, rim_cols, hole_cols, win=None, reach=4):
    """fills every dark pocket the cuff rim encloses: hole-coloured pixels whose 4-connected group is small and has rim colour within
    `reach` px on at least three of its four sides; each takes the nearest rim colour (the closed, rounded cap). Returns (frame, pixels, boxes)."""
    from scipy import ndimage
    op = fr[..., 3] > 128; k = keyof(fr[..., :3])
    rim = op & np.isin(k, keyof(rim_cols)); hole = op & np.isin(k, keyof(hole_cols)) & ~rim
    if not rim.any() or not hole.any(): return fr, 0, []
    lab, n = ndimage.label(hole); out = fr.copy(); total = 0; boxes = []
    dist, (iy, ix) = ndimage.distance_transform_edt(~rim, return_indices=True)
    h, w = rim.shape
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        comp = lab[sl] == i; size = int(comp.sum())
        if size > 70 or size < 4: continue   # a lone dark pixel inside light cloth is shading, not a hollow cuff
        ys, xs = np.nonzero(comp); ys = ys + sl[0].start; xs = xs + sl[1].start
        sides = 0
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ok = 0
            for y, x in zip(ys, xs):
                for r in range(1, reach + 1):
                    yy, xx = y + dy * r, x + dx * r
                    if not (0 <= yy < h and 0 <= xx < w) or not op[yy, xx]: break
                    if rim[yy, xx]: ok += 1; break
                    if lab[yy, xx] != i and not hole[yy, xx]: break
            sides += ok >= max(1, len(ys) * 0.5)
        if sides < 3 or (dist[ys, xs] > reach).any(): continue
        if win is not None and not win[ys, xs].all(): continue   # only near where the rig's own cuffs are in this frame
        out[ys, xs, :3] = fr[iy[ys, xs], ix[ys, xs], :3]; total += size; boxes.append((int(ys.min()), int(xs.min()), int(ys.max()), int(xs.max())))
    return out, total, boxes


def main():
    rows = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else unmatched()
    os.makedirs(WORK, exist_ok=True); report = {}
    for hero, form, d, clip in rows:
        pub = f'{ROOT}/public/art/{hero}-{form}/{d}'; m = json.load(open(f'{pub}/manifest.json')); a = m['animations'][clip]
        fw, fh = a.get('frame_width', m['frame_width']), a.get('frame_height', m['frame_height'])
        sheet = np.asarray(Image.open(f"{pub}/{a['sheet']}").convert('RGBA')).copy(); cols = sheet.shape[1] // fw
        parts = []
        for side in ('n', 'f'):
            rel = f'art/characters/{hero}/{form}/{d}/parts/forearm_{side}.png'
            old, new = git_png(f'{CAP}^', rel), np.asarray(Image.open(f'{ROOT}/{rel}').convert('RGBA'))
            if old.shape == new.shape and (old != new).any(): parts.append(palette(old, new))
        rim_cols = np.unique(np.concatenate([p[0] for p in parts]), axis=0); hole_cols = np.unique(np.concatenate([p[1] for p in parts]), axis=0)
        # where the cuffs are: the rig's own sheet for this clip, before and after the cap (the cap commit only), mapped by frame origin
        art = f'art/characters/{hero}/{form}/{d}/sheets'; am = json.loads(subprocess.check_output(['git', 'show', f'{CAP}:{art}/manifest.json'], cwd=ROOT))
        A = am['animations'][clip]; afw, afh = A.get('frame_width', am['frame_width']), A.get('frame_height', am['frame_height']); ao = A.get('origin_px', am['origin_px']); po = a.get('origin_px', m['origin_px'])
        aold, anew = git_png(f'{CAP}^', f"{art}/{os.path.basename(A['sheet'])}"), git_png(CAP, f"{art}/{os.path.basename(A['sheet'])}"); acols = aold.shape[1] // afw
        from scipy import ndimage
        frames = []; boxes = {}
        for i in range(a['frames']):
            ay, ax = (i // acols) * afh, (i % acols) * afw; cd = (aold[ay:ay + afh, ax:ax + afw] != anew[ay:ay + afh, ax:ax + afw]).any(-1)
            win = np.zeros((fh, fw), bool); yy, xx = np.nonzero(cd); yy = yy - int(ao[1]) + int(po[1]); xx = xx - int(ao[0]) + int(po[0]); ok = (yy >= 0) & (yy < fh) & (xx >= 0) & (xx < fw); win[yy[ok], xx[ok]] = True
            win = ndimage.binary_dilation(win, iterations=12) if win.any() else win
            y, x = (i // cols) * fh, (i % cols) * fw; fr, k, bx = patch_frame(sheet[y:y + fh, x:x + fw], rim_cols, hole_cols, win)
            sheet[y:y + fh, x:x + fw] = fr; frames.append(k)
            if bx: boxes[i] = bx
        od = f'{WORK}/{hero}-{form}/{d}'; os.makedirs(od, exist_ok=True)
        Image.fromarray(sheet).save(f"{od}/{os.path.basename(a['sheet'])}", optimize=False)
        report[f'{hero}-{form}/{d}/{clip}'] = {'px': frames, 'boxes': boxes}
        print(hero, form, d, clip, 'px per frame', frames, flush=True)
    json.dump(report, open(f'{WORK}/report.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
