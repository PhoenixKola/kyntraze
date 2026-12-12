"""P04 owner fix: publish Ren/Vex rig sheets rebuilt after the forearm cap repaint (cap.py) to public/art/<hero>[-fN]/<dir>/.
A sheet is copied only when the committed public sheet is byte-identical to the committed art sheet and the rebuilt clip's manifest entry is
unchanged, so clips shipped from other sources (Tactics Tx*, P03 Fly*, separately authored north/south form abilities) and every manifest stay
untouched.  Run from a clean public/art tree:  python art/p04/forearm-cap/publish.py"""
import json, os, shutil, subprocess
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
def head(p): return subprocess.check_output(['git', 'show', 'HEAD:' + p], cwd=ROOT)
n = skipped = 0
for h in ('ren', 'vex'):
    for form in ('', 'f1', 'f2'):
        for d in ('south', 'north', 'east', 'west'):
            art = f'art/characters/{h}/' + (form + '/' if form else '') + f'{d}/sheets/'; pub = f'public/art/{h}' + ('-' + form if form else '') + f'/{d}/'
            old = json.loads(head(art + 'manifest.json'))['animations']; new = json.load(open(os.path.join(ROOT, art, 'manifest.json')))['animations']
            for clip, p in json.loads(head(pub + 'manifest.json'))['animations'].items():
                if clip not in new: continue
                f = os.path.basename(new[clip]['sheet'])
                if new[clip] != old.get(clip) or head(pub + p['sheet']) != head(art + f): skipped += 1; continue
                shutil.copyfile(os.path.join(ROOT, art, f), os.path.join(ROOT, pub, p['sheet'])); n += 1
print(n, 'clips published,', skipped, 'kept (shipped from another source)')
