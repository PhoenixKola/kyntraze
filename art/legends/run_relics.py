"""Painted emblems of the Fractured Paths (ImageGen): relics, shrine bargains, campfire and stall choices, two 3x3 sheets.
python art/legends/run_relics.py [name...] (repo root), then python art/legends/process_relics.py. Originals stay in art/legends/source (not committed)."""
import sys, os, concurrent.futures as cf
sys.path.insert(0, 'art/legends')
from run_b44 import D, run as b44_run, J as B44_JOBS

STYLE = (" Each is one single richly painted fantasy object, premium anime game-item illustration: crisp line art, cel shading with painterly detail, warm gold metal and glowing light, a bold silhouette that reads at 48 pixels."
         " All objects the same size, centred in their cell, filling about 75 percent of it, evenly spaced in an exact 3 by 3 grid with clear empty gaps, never touching a neighbour."
         " No medallion, no frame, no ring behind them. The background is completely FLAT PURE MAGENTA (#FF00FF) with no shadow, glow or gradient on it, and no magenta, pink or purple in the objects."
         " No text, no letters, no numbers, no watermark, no logo.")
def grid(items): return "9 objects in a 3 by 3 grid, left to right then top to bottom: " + ' '.join(f'{i+1} {t};' for i, t in enumerate(items))
A = ['a copper coil wound round a glass core with a bright blue spark jumping inside', 'an open brown leather purse spilling glowing golden crystal coins', 'a small iron camping kettle over a neat blue-gold campfire of crossed logs',
     'a thick merchant ledger book with brass corners and a large red wax seal', 'a brass explorer spyglass lens with a glowing cyan eye-like glass', 'a round silver and teal ward shield with a soft green healing glow',
     'an anatomical-free simple heart carved of glowing red-hot ember stone with gold bands', 'a golden five-point bounty star badge with a dagger through it', 'a golden sundial disc with a rising sun']
B = ['a hanging wrought-iron lantern burning with blood-red flame', 'a brass pawnbroker scale with a glowing card on one pan and coins on the other', 'a squat grinning dark stone idol with a wide open glowing orange mouth',
     'a pair of carved ivory dice with glowing gold pips leaning on a small stack of golden coins', 'a round stone basin of calm glowing blue mirror water', 'a rolled bedroll beside a small warm campfire',
     'a smith hammer striking a glowing golden card on a small anvil, sparks', 'an ornate playing card burning away to ash in orange flame', 'a glowing teal healing potion in a faceted glass bottle with a gold stopper']
J = {'relics_a': (grid(A) + STYLE, []), 'relics_b': (grid(B) + STYLE, [])}
if __name__ == '__main__':
    B44_JOBS.update(J); os.makedirs(D, exist_ok=True)
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(2) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
