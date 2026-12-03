"""B57 Fracture Convergence art (ImageGen): relic icons, doctrine illustrations, trait crests, ability icons, stat icons and neutral encounter emblems.
python art/convergence/run_b57.py [name...]   (run from the repo root), then python art/convergence/process_b57.py. Originals stay in art/legends/source (not committed)."""
import sys, os, concurrent.futures as cf
sys.path.insert(0, 'art/legends'); sys.path.insert(0, 'art/odyssey')
from run_b44 import D, run as b44_run, J as B44_JOBS, refs
from run_b55 import ICON
from run_b56 import WAR

def grid(cols, rows, items, what):
    body = ' '.join(f'{i + 1} {t};' for i, t in enumerate(items))
    return f"{len(items)} {what} in a {cols} by {rows} grid, left to right then top to bottom: {body}"

RELICS = ['a heavy brass breastplate', 'a violet hooded mantle with glowing runes', 'a pair of steel leg greaves', 'a small winged boot charm', 'a swirling wind bracer', 'a glowing crystal lens in a brass ring',
          'a faceted prism splitting a ray of light', 'a glowing runic seal disc', 'a razor-sharp blade fragment', 'a hunter\'s scope with a crosshair', 'an arrowhead boring through a shield', 'a small brass bell with green light',
          'a glass vial of crimson liquid', 'a short pennant banner on a pole', 'a heraldic shield crest with a chevron', 'a cracked stone bastion tower with a glowing core']
DOCS = ['a brass chest of glowing coins', 'an open ledger with a glowing quill', 'a scholar\'s cap over a coin and a scroll', 'an iron-bound chest bursting with crystals', 'a wax seal stamp over two exchanging hands', 'a crescent moon above falling coins',
        'rows of helmets in a line', 'a sword wrapped in an oath ribbon', 'an hourglass with motion streaks', 'a glowing hanging lantern', 'a stone rampart with banners', 'a hawk above a target ring',
        'a war table with one extra empty chair', 'two clasped hands with matching sigils', 'a training dummy with crossed weapons', 'an iron gate at the front of a formation', 'a vow scroll resting behind a bow', 'a single banner on a lone hill']
TRAITS = ['a crescent moon behind a shadow veil (Gloam)', 'a flame inside cracked stone (Ashen)', 'a falling feather-star with clouds (Aetherfall)', 'a split mirror hexagon (Paradox)', 'a tower shield (Vanguard)',
          'two crossed rapiers (Duelist)', 'an open tome with a floating orb (Arcanist)', 'a bow with a drawn arrow (Marksman)', 'a warding barrier arch (Warden)', 'a spool with glowing threads (Weaver)']
ABIL = ['a glowing brass barrier dome', 'three arrows in a fan', 'a musical note with green light', 'an armoured fist with cracks', 'three claw slashes splitting armour', 'ground with rings of embers', 'a dash blur through a rift', 'a frosty musical note',
        'a halo burst of light', 'two linked orbs with sparks', 'shockwave arcs pushing outward', 'concentric ward rings', 'a double slash arc', 'a chain of light around a point', 'an anchor with a chain', 'a spiral gravity vortex',
        'a ring of chain links', 'a giant cleaving arc', 'a whirl of shattered mirror', 'floating crystal shards from a head', 'a cracked ground with a tower shape', 'a banner shield with an oath mark', 'two ghostly crowned figures', 'a clock face with falling sand',
        'a fist of sun fire', 'a red whirlwind', 'a blue beam of light', 'a purple rift with two blades', 'a fox paw with a flame', 'a rising sun and feather', 'a cone of dragon breath', 'a dark watching eye']
STATS = ['a red heart (health)', 'a sword (attack)', 'a steel armour plate (armor)', 'a glowing ward sigil (resistance)', 'a bow (range)', 'a lightning bolt (energy)', 'a winged boot (speed)', 'an empty glowing ring socket (relic slot)']
NEUT = ['a lone broken signpost with three shard creature silhouettes', 'a ruined choir loft with three hollow singers', 'a long wall of sentinels and shields', 'a court of rift mirrors with a hooded regent', 'a shattered keep with a huge armoured castellan', 'the broken remnants of a floating sovereign throne']
J = {
    'b57_relics': (grid(4, 4, RELICS, 'relic icons') + '.' + ICON + WAR, []),
    'b57_docs_a': (grid(3, 3, DOCS[:9], 'doctrine emblems') + '.' + ICON + WAR, []),
    'b57_docs_b': (grid(3, 3, DOCS[9:], 'doctrine emblems') + '.' + ICON + WAR, []),
    'b57_traits': (grid(5, 2, TRAITS, 'trait crests') + '.' + ICON + WAR, []),
    'b57_abil_a': (grid(4, 4, ABIL[:16], 'ability icons') + '.' + ICON + WAR, []),
    'b57_abil_b': (grid(4, 4, ABIL[16:], 'ability icons') + '.' + ICON + WAR, []),
    'b57_stats': (grid(4, 2, STATS, 'stat icons') + '.' + ICON + WAR, []),
    'b57_neutrals': (grid(3, 2, NEUT, 'encounter emblems') + '.' + ICON + WAR, []),
}

if __name__ == '__main__':
    B44_JOBS.update(J)
    refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
