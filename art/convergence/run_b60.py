"""B60 Fracture Convergence online art (ImageGen): the celestial lobby chamber, the home online card, eight seat sigils.
python art/convergence/run_b60.py [name...] (repo root), then python art/convergence/process_b60.py. Originals stay in art/legends/source (not committed)."""
import sys, os, concurrent.futures as cf
sys.path.insert(0, 'art/legends'); sys.path.insert(0, 'art/odyssey')
from run_b44 import D, run as b44_run, J as B44_JOBS, refs
from run_b55 import TAIL

STYLE = " Original premium anime strategy-game art, crisp line art, cel shading with painterly detail, cinematic light, rich colour." + TAIL
SHEET = " Arranged in a clean grid with wide even gaps between items, every item fully inside its own cell and never touching another, each drawn as a bold readable emblem on a completely pure black (#000000) background, no labels, no text." + STYLE
WIDE = " Wide illustration, landscape 3:2, the focal subject large and clear, no text, no characters, the lower edge calm for UI overlays." + STYLE
J = {
    'b60_lobby': ("The interior of a vast circular celestial meeting chamber seen from a slightly raised angle: eight empty ornate podiums ring a glowing hexagonal battlefield table at the centre, each podium lit by a different coloured aura (teal, ember red, gold, violet, azure, rose, green, silver), tall arched windows open onto a starfield and a ringed moon, hanging banners, drifting motes of light, the centre of the floor calm and dark for overlay panels." + WIDE, []),
    'b60_home_online': ("Two distant floating celestial platforms in a night sky joined by luminous threads of light, each platform with a ring of small glowing podiums around a shared glowing hex table, a crown of converging light rising between them, teal and gold light, stars and clouds." + WIDE, []),
    'b60_seats': ("A 4 by 2 grid of eight distinct podium seat sigils for eight rival conductors, each a round gold-trimmed medallion with a different glowing central symbol and colour: teal wave, ember flame, golden sun, violet rift, azure wing, rose bloom, green leaf, silver moon." + SHEET, []),
}
if __name__ == '__main__':
    B44_JOBS.update(J); refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(3) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
