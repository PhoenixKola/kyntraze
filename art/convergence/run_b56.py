"""B56 Fracture Convergence art (ImageGen): title key art, the celestial war-room arena backdrop, a foreground framing set, and category icons.
python art/convergence/run_b56.py [name...]   (run from the repo root), then python art/convergence/process_b56.py. Originals stay in art/legends/source (not committed)."""
import sys, os, concurrent.futures as cf
sys.path.insert(0, 'art/legends'); sys.path.insert(0, 'art/odyssey')
from run_b44 import D, run as b44_run, J as B44_JOBS, refs
from run_b55 import TAIL, MAG, BLACK, LAND, ICON, STYLE, P_KAI, P_REN, HERO

WAR = " Original premium anime strategy-game art: a celestial war-room, obsidian stone with warm brass inlays and restrained violet and teal light, crisp line art, cel shading with painterly detail, cinematic light."
J = {
    'b56_key': ("Cinematic key art, 16:9: a lone Conductor in a long dark coat seen from behind, standing at the rim of a vast floating obsidian-and-brass war table in the sky, commanding a small array of glowing hex-shaped fields; beyond them four young heroes (Kai with spiky black hair and a black and gold jacket, Ren with red hair and a red and black costume, Sora with silver-blue hair and a flowing pale coat, Vex in a dark long coat with a violet blade) stand ready in formation on the nearest cells, a silver dragon familiar and a small fox spirit hovering beside them, floating celestial realms and golden seams of light behind. The LEFT 40 percent is darker and calm for a menu. Match the heroes to the attached portraits." + TAIL + WAR, [P_KAI, P_REN, HERO('sora'), HERO('vex')]),
    'b56_arena': ("The backdrop for a strategy battle board, 16:9 landscape: a vast celestial war-room open to the sky, a calm wide dark obsidian terrace with brass-inlaid edges in the lower middle that stays EMPTY and uncluttered for a game board (no grid lines, no markings on the floor, no characters), tall carved stone pillars and banner frames far left and far right, floating ruined realms and soft violet-teal nebula clouds in the far distance, warm brass lanterns glowing at the edges, strong depth. The centre of the image is calm, dark and low contrast." + TAIL + WAR, []),
    'b56_fore': ("A set of 4 foreground framing silhouettes in a 2 by 2 grid, left to right then top to bottom: 1 a tall dark carved stone pillar with a brass band and a hanging banner (no emblem on the banner); 2 a cluster of floating broken obsidian shards with a faint violet glow; 3 a standing brass brazier with soft golden flame; 4 a curling glowing celestial vine of teal leaves. Each is a single standalone object, dark and softly lit from within, separated by wide gaps in an exact grid." + MAG + TAIL + WAR, []),
    'b56_icons': ("12 icons in a 4 by 3 grid, left to right then top to bottom: 1 a glowing aether crystal (currency); 2 a brass heart-shield crest (Conductor Integrity); 3 an ascending star-stair (level); 4 two circling arrows over a die (reroll); 5 a brass padlock (lock the shop); 6 a round shield with a steel wall (tank role); 7 a bow and drawn arrow (ranged role); 8 a floating spell orb with runes of light (caster role); 9 a gentle hand releasing healing light (support role); 10 a crossed blade and star (hero crest); 11 a stopwatch with a sunburst (prep timer); 12 a crossed pair of swords over a hexagon (combat)." + ICON + WAR, []),
}

if __name__ == '__main__':
    B44_JOBS.update(J)
    refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
