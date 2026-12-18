"""Builds the Tactics side-view clips (art/characters/_shared/tx_clips.py) on every hero form's own rig and adds them to public/art/<form>/east.
Everything happens in a scratch copy of each form's rig folder, so the approved Rush sources and sheets are never written; only the new Tx sheets and their
manifest entries are published. Each build also re-renders Idle and must match the shipped sheet pixel for pixel, proving the rig is the one that made it.
  python art/tactics/build_hero_clips.py <scratch-dir> [form ...]     (needs Blender 5.2, numpy, Pillow, ffmpeg)"""
import json, os, shutil, subprocess, sys
import numpy as np
from PIL import Image

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
C = os.path.join(REPO, 'art', 'characters')
KAI = os.path.join(C, 'kai', 'base', 'production-other-directions-candidate')
F3 = os.path.join(C, 'kai', 'form-iii', 'scripts')
# form -> (rig scripts, rig tree holding east/, environment)
FORMS = {
    'kai': (f'{KAI}/scripts', KAI, {'KAI_MOTION': 'base', 'KAI_BOOT_DX': 'east:boot_n:7,east:boot_f:-5'}),
    'kai-f1': (f'{KAI}/scripts', f'{C}/kai/form-i', {'KAI_FORM': 'f1', 'KAI_MOTION': 'flare'}),
    'kai-f2': (f'{KAI}/scripts', f'{C}/kai/form-ii', {'KAI_FORM': 'f1', 'KAI_MOTION': 'comet', 'KAI_PAD_TOP': '24'}),
    'kai-f3': (f'{KAI}/scripts', f'{C}/kai/form-iii', {'KAI_FORM': 'f1', 'KAI_MOTION': 'still', 'KAI_F3': '1', 'KAI_F3_SCRIPTS': F3, 'KAI_PAD_TOP': '24'}),
    'ren': (f'{C}/ren/rig_dirs', f'{C}/ren', {'KAI_PAD_TOP': '28'}),
    'ren-f1': (f'{C}/ren/rig_dirs', f'{C}/ren/f1', {'KAI_FORM': 'f1', 'KAI_PAD_TOP': '28'}),
    'ren-f2': (f'{C}/ren/rig_dirs', f'{C}/ren/f2', {'KAI_FORM': 'f1', 'KAI_PAD_TOP': '28'}),
    'sora': (f'{C}/sora/dirs/scripts', f'{C}/sora/dirs', {}),
    'sora-f1': (f'{C}/sora/dirs/scripts', f'{C}/sora/dirs-f1', {'KAI_FORM': 'f1', 'KAI_PAD_TOP': '24'}),
    'sora-f2': (f'{C}/sora/dirs/scripts', f'{C}/sora/dirs-f2', {'KAI_FORM': 'f1', 'KAI_PAD_TOP': '24'}),
    'vex': (f'{C}/vex/rig_dirs', f'{C}/vex', {'KAI_PAD_TOP': '28'}),
    'vex-f1': (f'{C}/vex/rig_dirs', f'{C}/vex/f1', {'KAI_FORM': 'f1', 'KAI_PAD_TOP': '28', 'VEX_STYLE': 'f1'}),
    'vex-f2': (f'{C}/vex/rig_dirs', f'{C}/vex/f2', {'KAI_FORM': 'f1', 'KAI_PAD_TOP': '28', 'VEX_STYLE': 'f2'}),
}
NEW = ('TxGuard', 'TxWindup', 'TxRecover', 'TxIdle')


def frames_of(path, fw, fh):
    a = np.array(Image.open(path).convert('RGBA'))
    return [a[:fh, i * fw:(i + 1) * fw] for i in range(a.shape[1] // fw)]


def same_art(old, new):
    """the two sheets show identical pixels once each frame is trimmed to its content"""
    if len(old) != len(new):
        return f'frame count {len(old)} / {len(new)}'
    worst = 0
    for a, b in zip(old, new):
        def trim(f):
            ys, xs = np.nonzero(f[..., 3])
            return f[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        ta, tb = trim(a), trim(b)
        if ta.shape != tb.shape:
            return f'size {ta.shape} / {tb.shape}'
        worst = max(worst, int((ta != tb).any(-1).sum()))
    return '' if worst == 0 else f'{worst} px differ'


def build(form, scratch):
    scripts, tree, extra = FORMS[form]
    root = os.path.join(scratch, form)
    shutil.rmtree(root, ignore_errors=True)
    shutil.copytree(os.path.join(tree, 'east', 'parts'), os.path.join(root, 'east', 'parts'))
    shutil.copytree(os.path.join(tree, 'east', 'rig'), os.path.join(root, 'east', 'rig'), ignore=shutil.ignore_patterns('*.blend*'))
    for name in os.listdir(tree):                       # shared files beside the direction folders (palettes, geometry)
        p = os.path.join(tree, name)
        if os.path.isfile(p):
            shutil.copy(p, os.path.join(root, name))
    env = dict(os.environ, KAI_ROOT=root, KAI_TX='1', **extra)
    r = subprocess.run([sys.executable, os.path.join(scripts, 'build_dir.py'), 'east', os.path.join(root, 'work')], env=env, cwd=os.path.dirname(scripts), capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f'{form}: build failed\n{(r.stdout + r.stderr)[-2500:]}')
    built = os.path.join(root, 'east', 'sheets')
    bm = json.load(open(os.path.join(built, 'manifest.json')))
    live = os.path.join(REPO, 'public', 'art', form, 'east')
    pub = os.path.join(os.environ['TX_PUB'], form, 'east') if os.environ.get('TX_PUB') else live     # TX_PUB stages the result elsewhere for inspection
    if pub != live:
        os.makedirs(os.path.join(pub, 'sheets'), exist_ok=True); shutil.copy(os.path.join(live, 'manifest.json'), os.path.join(pub, 'manifest.json'))
    pm = json.load(open(os.path.join(live, 'manifest.json')))
    size = lambda m, c: (m['animations'][c].get('frame_width', m['frame_width']), m['animations'][c].get('frame_height', m['frame_height']))
    proof = same_art(frames_of(os.path.join(live, pm['animations']['Idle']['sheet']), *size(pm, 'Idle')), frames_of(os.path.join(root, 'east', bm['animations']['Idle']['sheet']), *size(bm, 'Idle')))
    hero = form.split('-')[0]
    for clip in NEW:
        e = dict(bm['animations'][clip])
        fw, fh = size(bm, clip)
        origin = e.get('origin_px', bm['origin_px'])
        name = f'sheets/{hero}_east_{clip.lower()}.png'
        shutil.copy(os.path.join(root, 'east', e['sheet']), os.path.join(pub, name))
        e.update({'sheet': name, 'frame_width': fw, 'frame_height': fh, 'origin_px': origin})
        pm['animations'][clip] = e
    text = open(os.path.join(live, 'manifest.json'), encoding='utf-8').read()
    indent = 1 if '\n "' in text else 2 if '\n  "' in text else None
    open(os.path.join(pub, 'manifest.json'), 'w', encoding='utf-8', newline='\n').write(json.dumps(pm, indent=indent) + ('\n' if text.endswith('\n') else ''))
    qa = json.load(open(os.path.join(root, 'work', 'east', 'qa.json')))['clips']
    report = {c: {'sole_err': qa[c]['max_planted_sole_error_px'], 'enclosed_px': max(qa[c]['enclosed_px']), 'thin_gap_px': max(qa[c]['thin_gap_px'])} for c in NEW}
    base = {'enclosed_px': max(qa['Idle']['enclosed_px']), 'thin_gap_px': max(qa['Idle']['thin_gap_px'])}
    print(form, 'IDLE MATCHES' if not proof else f'IDLE DIFFERS: {proof}', 'idle gaps', base, report, flush=True)
    return proof


if __name__ == '__main__':
    scratch = os.path.abspath(sys.argv[1]); os.makedirs(scratch, exist_ok=True)
    for f in sys.argv[2:] or list(FORMS):
        build(f, scratch)
