"""Companion form repaints (owner request after Pass C): the hue-shifted form sheets looked unnatural and the stage I sheets kept dark rims from their
black generation background. Each target is repainted by ImageGen from the shipped, already-aligned sheet of the companion's native form (composited
on flat magenta), keeping every pose and grid cell, with a real per-form colour scheme. cut.py keys and aligns the results onto the shipped layout.

  python art/fam/forms/gen.py [name ...]      (names like dragon_f0, fox_s2_f1; default: every target without a result yet; 4 run at once)"""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../..')); PUB = os.path.join(R, 'public/art/fam'); REF = os.path.join(D, 'refs')
NATIVE = {'dragon': 1, 'fox': 2, 'phoenix': 2, 'guardian': 1, 'orvath': 1}
SPECIES = {'dragon': 'young solar dragon', 'fox': 'nine-tailed spirit fox', 'phoenix': 'celestial phoenix', 'guardian': 'abyssal armoured wyvern guardian', 'orvath': 'celestial leviathan serpent'}
PAL = {
    'dragon': ['cool azure blue and sky-blue scales, pale ice-blue belly and fin membranes, deep navy-blue shadows, white-blue highlights, bright cyan eyes',
               'molten orange and gold scales, cream belly, amber eyes, deep red-orange shadows (the attached colours)',
               'polished yellow-gold scales like gold coins (clearly yellow, NOT orange or red), champagne and pale lemon highlights, olive-bronze and deep ochre shadows, ivory belly, pale gold wing membranes, honey eyes; layered metallic shading, never flat',
               'cold platinum-silver and pearl-white scales like polished silver, pale ice-blue rim light, cool blue-grey steel shading (NOT purple, NOT lavender, NOT violet), silver-blue eyes'],
    'fox': ['ember orange-red fur with cream and pale gold tips, warm amber flame glow, dark rust-red shading, golden eyes',
            'crimson and scarlet fur with rose highlights, bright red-orange flame tips, deep wine-red shading, amber eyes',
            'deep umber and bronze fur with copper highlights and glowing orange veins, a dark eclipse disc on the chest (the attached colours)'],
    'phoenix': ['sky-blue and cyan plumage, white feather highlights, deep teal-blue shading, pale gold accents, bright eyes',
                'royal cobalt and periwinkle plumage, silver-white feather highlights, deep ultramarine shading, pale gold accents',
                'pearl white and blush pink plumage with lilac shading and pale gold accents (the attached colours)'],
    'guardian': ['indigo and slate-blue armour plates, lavender highlights and edges, deep blue-violet shading, pale violet glow lines',
                 'deep violet and purple armour plates, bright orchid highlights, dark plum shading (the attached colours)',
                 'gunmetal and steel-grey armour plates, cool silver highlights and edges, blue-grey shading, faint pale violet glints'],
    'orvath': ['rich golden-yellow and champagne-gold body (clearly GOLD, NOT pink, NOT peach, NOT orange), ivory highlights, warm bronze and ochre shading, gold crescent ornaments, pale amber glow',
               'silver-white body with teal and aqua fins, gold crescent ornaments, cool slate shading (the attached colours)',
               'radiant gold body with white-gold highlights, warm amber and honey shading, gold crescent ornaments'],
}

def targets():
    out = []
    for cid, nat in NATIVE.items():
        n = len(PAL[cid])
        for f in range(n):   # stage I: every form, natives too (their black-background edges; Orvath's thin stage I necks)
            out.append((f'{cid}_f{f}', cid, 1, f, f'{cid}_f{nat}' if cid != 'orvath' else f'{cid}_f{f}'))
        for st in (2, 3):
            for f in range(n):
                if f != nat: out.append((f'{cid}_s{st}_f{f}', cid, st, f, f'{cid}_s{st}_f{nat}'))
    return out

def ref(src):
    """the native sheet as shipped before the repaint (RGBA, lossless): cut.py aligns every repainted pose to it"""
    os.makedirs(REF, exist_ok=True); p = os.path.join(REF, src + '.webp')
    if not os.path.exists(p): Image.open(os.path.join(PUB, src + '.webp')).convert('RGBA').save(p, 'WEBP', lossless=True, exact=True)
    return p

def mag(src):
    """the reference on flat magenta, which is what the painter is shown (a scratch file, not kept)"""
    os.makedirs(os.path.join(D, '_tmp'), exist_ok=True); p = os.path.join(D, '_tmp', src + '.png')
    if not os.path.exists(p): im = Image.open(ref(src)).convert('RGBA'); bg = Image.new('RGBA', im.size, (255, 0, 255, 255)); bg.alpha_composite(im); bg.convert('RGB').save(p)
    return p

def prompt(name, cid, st, f, src):
    import json; m = json.load(open(os.path.join(PUB, 'manifest.json')))[cid if st == 1 else f'{cid}_s{st}']; rows = m['rows']; n = 4 * rows
    same = '(the attached colours)' in PAL[cid][f]
    return (f'Repaint the attached sprite sheet of a {SPECIES[cid]} companion creature. Keep EXACTLY the same {n} poses in the same {4} columns by {rows} rows grid, '
            'every pose in the same cell, at the same size and position, with the same silhouette, anatomy, line work, feathers, fins and details. '
            + ('Keep the colours, but repaint cleanly: ' if same else 'Change ONLY the colour scheme to: ') + PAL[cid][f].replace(' (the attached colours)', '') + '. '
            + ("IMPORTANT: in EVERY pose the serpent's NECK is clearly drawn as a thick, continuous scaled segment joining the head to the body coil (no gap, the head never floats apart from the body). " if cid == 'orvath' and st == 1 else '') +
            'Hand-painted premium 2D game art with natural shading: soft gradients, highlights, mid tones and shadows that follow the forms, crisp rim light. '
            'The darkest tones are deep saturated colours, never black or near-black, and there is NO dark outline or halo around the creature. '
            'Perfectly flat solid MAGENTA (#FF00FF) background filling every cell, no ground, no shadow, no grid lines, absolutely no text, letters, numbers, logo or watermark.')

def master(name):
    """the generated sheet: the fresh .png, or the webp q95 master it is archived as"""
    for ext in ('.png', '.webp'):
        if os.path.exists(os.path.join(D, name + ext)): return os.path.join(D, name + ext)
    return None

def run(t):
    name, cid, st, f, src = t
    if master(name): return name, 'exists'
    open(os.path.join(D, name + '-prompt.txt'), 'w', encoding='utf-8').write(prompt(*t))
    r = subprocess.run([sys.executable, os.path.join(R, 'scripts/gen-image.py'), D, name, '--img', mag(src)], capture_output=True, text=True)
    return name, ('ok' if r.returncode == 0 else 'FAILED ' + (r.stdout + r.stderr)[-300:])

if __name__ == '__main__':
    want = set(sys.argv[1:]); todo = [t for t in targets() if not want or t[0] in want]
    for t in todo: mag(t[4])
    with ThreadPoolExecutor(4) as ex:
        for name, res in ex.map(run, todo): print(name, res, flush=True)
