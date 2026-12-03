"""B58 Fracture Convergence arena plates (ImageGen): Gloam Circuit, Ashen Reliquary and Paradox Expanse. Aetherfall Citadel is the accepted B56 plate (public/art/convergence/arena.webp).
python art/convergence/run_b58.py [name...] (from the repo root, CODEX_BIN set), then python art/convergence/process_b58.py. Originals stay in art/legends/source (not committed)."""
import sys, os, concurrent.futures as cf
sys.path.insert(0, 'art/legends'); sys.path.insert(0, 'art/odyssey')
from run_b44 import D, run as b44_run, J as B44_JOBS, refs
from run_b55 import TAIL

BASE = " The backdrop for a strategy battle board, 16:9 landscape. In the lower middle a wide calm dark flat stage area stays EMPTY and uncluttered for a game board (no grid lines, no markings, no characters, no text). Tall structures at the far left and far right edges frame the scene, the centre of the image is calm, dark and low contrast, strong depth and atmosphere."
STYLE = " Original premium anime strategy-game art, crisp line art, cel shading with painterly detail, cinematic light."
J = {
    'b58_arena_gloam': ("A dim circuit-city vault at dusk: dark slate floor with faint teal conduit lines far from the centre, towering server-spire pylons and cable arches left and right, slow teal and cyan lights drifting in a hazy deep-blue air, small brass accents." + BASE + TAIL + STYLE, []),
    'b58_arena_ashen': ("A burnt cathedral reliquary: charred black stone floor with dull ember cracks only at the far edges, huge broken gothic arches and fallen reliquary shrines left and right, drifting ash and glowing embers in a smoky orange-red haze, a dim crimson light from high stained windows." + BASE + TAIL + STYLE, []),
    'b58_arena_paradox': ("A dimensional expanse: a calm dark glassy floor reflecting a violet void, floating shattered mirror-planes and impossible stairways left and right, soft violet and silver rifts and ripples in the far distance, faint stars, a cool silver-violet glow." + BASE + TAIL + STYLE, []),
}
if __name__ == '__main__':
    B44_JOBS.update(J); refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(3) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
