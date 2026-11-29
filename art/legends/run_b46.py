"""B46 Fracture Legends art (ImageGen): the 40 cards that complete the 120-card set.
python art/legends/run_b46.py [name...]   (no names: everything not yet generated), then python art/legends/process_b44.py."""
import concurrent.futures as cf, json, os, re, sys
from PIL import Image

from run_b44 import CARD, FOE, D, run as b44_run, J as B44_JOBS
from run_b45 import card, ref, refs as b45_refs

NOBODY = ' Objects and scenery only: no people, no characters, no faces, no hands.'
FOES = ['halo_sigil', 'castellan', 'seraph', 'warden', 'sov_arm', 'choir_cone', 'regent', 'choir_ring', 'hollow_choir', 'oathkeeper', 'mirror_tyrant', 'sov_head', 'chronophage', 'sovereign']


def foe(name, scene):
    return (scene + FOE + CARD, [ref(name)])


def thing(scene):
    return (scene + NOBODY + CARD, [])


def duo(a, b, scene):
    names = {'kai': 'Kai', 'ren': 'Ren', 'sora': 'Sora', 'vex': 'Vex'}
    return (f"A two-hero combination attack: {names[a]} (first attached portrait and sprite) and {names[b]} (second attached portrait and sprite), both matching their references exactly in face, hair and costume, {scene} Only these two people." + CARD,
            [ref(f'{a}0_portrait'), ref(f'{a}0_sprite'), ref(f'{b}0_portrait'), ref(f'{b}0_sprite')])


J = {
    'kai_sigil': foe('halo_sigil', "A floating golden halo sigil construct spinning with solar light above white marble ruins."),
    'kai_castellan': foe('castellan', "A colossal crownless armoured castellan standing guard in a golden throne hall."),
    'kai_seraph': foe('seraph', "A towering many-winged null seraph descending from a radiant sky."),
    'kai_dragonfall': duo('kai', 'ren', "leaping together as a golden dragon and a crimson fire pillar crash down as one."),
    'kai_fracture_oath': duo('kai', 'vex', "standing back to back, a golden barrier and a violet oath seal overlapping into a shield."),
    'kai_core': thing("A glowing comet core of molten gold set in a dark steel harness, floating over a stone plinth."),
    'kai_mantle': thing("A silver mantle cloak flowing on an empty stand with quiet silver flame along its hem."),
    'kai_beacon': thing("A tall sky beacon tower firing a column of golden light over floating islands."),
    'ren_warden': foe('warden', "An immense fracture warden roaring in a cracked ember-lit arena."),
    'ren_hand': foe('sov_arm', "A gigantic severed sovereign gauntlet floating and clenching among ash and embers."),
    'ren_cone': foe('choir_cone', "A hovering choir voice blasting a cone of red resonance across a burnt cathedral."),
    'ren_singularity': duo('ren', 'sora', "pulling a scarlet singularity between their hands, red fire and blue starlight spiralling inward."),
    'ren_catastrophe': card('ren', "slamming the ground so a colossal crimson catastrophe of fire engulfs the field.", 1),
    'ren_iron': thing("A heavy black branding iron glowing red-hot, resting on a charred anvil."),
    'ren_pelt': thing("A fox-fur pelt cloak with ember-tipped tails draped over a scorched stone shrine."),
    'ren_gate': thing("A towering gate of black iron wreathed in embers opening onto a lava realm."),
    'sora_regent': foe('regent', "A paradox regent with shifting clock-like geometry presiding over a starlit court."),
    'sora_ring': foe('choir_ring', "A hovering choir voice releasing perfect rings of blue sound in a moonlit loft."),
    'sora_choir': foe('hollow_choir', "A vast hollow choir singing in a ruined starlit cathedral."),
    'sora_convergence': duo('sora', 'kai', "converging a blue starlight beam and a golden energy beam into one point."),
    'sora_horizon_link': duo('sora', 'vex', "sealing the horizon together, constellation lines and violet oath seals forming a vast cage."),
    'sora_feather': thing("A single luminous pearl-and-rose seraph feather floating in evening light."),
    'sora_bow': thing("An elegant bow of blue starlight with a string of connected stars, floating above a night terrace."),
    'sora_skygate': thing("A circular sky gate of white stone and blue light standing open above a sea of clouds."),
    'vex_keeper': foe('oathkeeper', "A solemn armoured oathkeeper holding a glowing oath tablet in a violet hall."),
    'vex_tyrant': foe('mirror_tyrant', "A mirror tyrant surrounded by shattered reflective panes in a glass palace."),
    'vex_crown': foe('sov_head', "A floating sovereign crown-head construct radiating violet void light."),
    'vex_ruinbreaker': duo('vex', 'ren', "striking together: a violet reversal opens the guard and a crimson fist follows through."),
    'vex_oathbind': card('vex', "casting violet oath chains that wrap and weaken a charging shadow monster.", 1),
    'vex_cloak': thing("A tattered exile's cloak of deep violet hanging from a broken blade in a ruin."),
    'vex_wager': thing("A pair of mirrored dice-like crystal seals balanced on an obsidian table."),
    'vex_shrine': thing("A quiet mirror shrine of tall reflective stones under a violet moon."),
    'n_chrono': foe('chronophage', "A chronophage devouring floating clock fragments in a distorted hall."),
    'n_sovereign': foe('sovereign', "The sovereign of the void looming over a shattered cosmic throne."),
    'n_vial': thing("A slender vial of swirling cyan ether on a brass stand, vapour curling upward."),
    'n_ember': thing("A warm phoenix ember glowing inside a cradle of golden feathers."),
    'n_edge': thing("A short sturdy breaker blade with a cracked glowing edge driven into stone."),
    'n_crest': thing("An ornate ancient reliquary crest of gold and teal gems resting on dark velvet."),
    'n_relay': thing("A humming reactor relay pylon with teal energy arcs in a machine ruin."),
    'n_cache': thing("An open ancient reliquary chest releasing floating luminous blank cards in a vault."),
}


def refs():
    b45_refs()
    table = open('src/tactics/presentation/foeArt.ts', encoding='utf-8').read()
    for n in FOES:
        p = ref(n)
        if os.path.exists(p): continue
        meta = json.loads(re.search(rf'^  {n}: (\{{.*\}}),$', table, re.M).group(1))
        im = Image.open(f'public/art/tactics/foe/{n}.webp').convert('RGBA').crop((0, 0, meta['fw'], meta['fh']))
        bg = Image.new('RGBA', im.size, (40, 44, 52, 255)); bg.alpha_composite(im); bg.resize((im.width * 2, im.height * 2), Image.NEAREST).save(p)


if __name__ == '__main__':
    refs()
    B44_JOBS.update(J)
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]):
            print(r.result()[:2], flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
