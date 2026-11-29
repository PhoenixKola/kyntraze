"""B45 Fracture Legends art (ImageGen): the 48 new cards, the nine awakened forms and the four Overdrive states.
python art/legends/run_b45.py [name...]   (no names: everything not yet generated), then python art/legends/process_b44.py. Run run_b44.py too: it holds the B44 images still missing.
Large originals stay in art/legends/source (not committed)."""
import concurrent.futures as cf, json, os, sys
from PIL import Image

from run_b44 import CARD, FOE, D, P_KAI, refs as b44_refs, run as b44_run, J as B44_JOBS

PORTRAIT = {'kai': ['public/ui/kai-portrait-base.png', 'public/ui/kai-portrait-f1.png', 'public/ui/kai-portrait-f2.png', 'public/ui/kai-portrait-f3.png'],
            **{h: [f'public/ui/heroes/{h}-portrait-{f}.webp' for f in ('base', 'f1', 'f2')] for h in ('ren', 'sora', 'vex')}}
WHO = {'kai': 'Kai', 'ren': 'Ren', 'sora': 'Sora', 'vex': 'Vex'}
FOES = ['phase_harrier', 'choir_line', 'singularity_husk', 'sov_anchor']
BEASTS = ['dragon', 'fox', 'phoenix', 'guardian']


def ref(name):
    return f'{D}/ref_{name}.png'


def hero(h, stage=0):
    """The subject line for a hero, tied to the attached references."""
    return f"{WHO[h]}, exactly as in the attached portrait and sprite (match face, hair shape and colour, costume, colours and build; do not redesign)"


def sprite(h, stage):
    return ref(f'{h}{stage}_sprite')


def card(h, scene, stage=0):
    return (f"{hero(h, stage)} {scene}" + CARD, [ref(f'{h}{stage}_portrait'), sprite(h, stage)])


J = {
    # ---- Kai
    'kai_beast': ("A small young golden solar dragon, wingless and serpentine, curled mid-flight breathing a bright puff of sunfire, playful but fierce. Match the attached sprite's creature design." + CARD, [ref('fam_dragon')]),
    'kai_step': card('kai', "blurring forward in a sudden low dash step, golden afterimages trailing, fists ready."),
    'kai_bloom': card('kai', "holding a radiant blooming sphere of energy overhead that bursts into petals of light across a battlefield."),
    'kai_vortex': card('kai', "spinning with a swirling golden solar vortex that drags debris and flame around two dark foes.", 1),
    'kai_fang': card('kai', "lunging forward as a huge golden spirit dragon surges from the fist with open jaws.", 2),
    'kai_cannon': card('kai', "bracing both feet and firing an enormous comet-like beam of gold and white that fills the frame.", 2),
    'kai_echo': card('kai', "calm in a guard stance while a clear silver mirror-image afterimage stands in front, taking an incoming crimson strike on its crossed arms.", 3),
    'kai_rift': card('kai', "slicing a thin silver rift through the air with an open hand, precise and still, as an attacker is cut off mid-charge.", 3),
    # ---- Ren
    'ren_beast': ("A small ember fox kit with several short flickering tails of orange fire, crouched and darting forward. Match the attached sprite's creature design." + CARD, [ref('fam_fox')]),
    'ren_chain': card('ren', "swinging a chain of heavy red-flame hammer blows through two foes, ash flying."),
    'ren_cyclone': card('ren', "spinning at the centre of a towering crimson infernal cyclone of fire and ash.", 1),
    'ren_rampage': card('ren', "charging wildly forward wreathed in scarlet aura, ground shattering underfoot.", 1),
    'ren_maul': card('ren', "bringing down a massive eclipse-dark ash fist on a branded armoured foe under a black sun.", 2),
    'ren_rupture': card('ren', "snapping a clenched fist as nine glowing ember brands rupture at once around staggering silhouettes.", 2),
    'ren_cataclysm': card('ren', "standing as the whole ground erupts into an ashen cataclysm of fire pillars, a nine-tailed ash fox looming behind.", 2),
    'ren_impact': card('ren', "landing a close-range punch that detonates as a blood-red starburst while shouting encouragement to an unseen ally."),
    # ---- Sora
    'sora_champion': card('sora', "drawing blue starlight between both hands in a poised marksman stance on a night terrace, small star motes orbiting."),
    'sora_beast': ("A small dawn phoenix fledgling with soft blue and rose-gold feathers, fluttering with a trail of light. Match the attached sprite's creature design." + CARD, [ref('fam_phoenix')]),
    'sora_harrier': ("A sleek phase-shifting hunter flickering between two positions in a starlit ruin." + FOE + CARD, [ref('phase_harrier')]),
    'sora_voice': ("A hovering hollow choir voice emitting a straight line of luminous sound in a ruined cathedral." + FOE + CARD, [ref('choir_line')]),
    'sora_volley': card('sora', "releasing a fan of many blue needle bolts that curve toward several targets."),
    'sora_lance': card('sora', "firing a single long piercing lance of blue-white starlight."),
    'sora_horizon': card('sora', "commanding orbiting spheres that converge on a distant point along the horizon.", 2),
    'sora_prison': card('sora', "raising a crystal prison of blue facets that closes around a dark creature.", 1),
    'sora_spear': card('sora', "pointing down as three giant spears of light fall from the sky onto a marked circle.", 1),
    'sora_collapse': card('sora', "gathering a blue singularity that pulls shards and silhouettes inward before it bursts.", 1),
    'sora_pierce': card('sora', "loosing an arrow of connected constellation lines that pierces an attacker while a ribbon of light shelters an ally.", 1),
    'sora_descent': card('sora', "descending on pearl wings with a protective veil of feathers over an ally.", 2),
    'sora_judgment': card('sora', "pronouncing judgment from the evening sky as many pillars of light strike marked foes.", 2),
    'sora_rebirth': card('sora', "kneeling to restore a fallen ally in a warm spiral of dawn feathers and light.", 2),
    'sora_compass': ("An ornate brass and blue-crystal star compass floating open, its needle drawing a constellation in the air, still-life artifact illustration, no person." + CARD, []),
    'sora_observatory': ("A vast open-roofed evening observatory with turning brass rings and a sky full of connected stars, no characters, grand environment illustration." + CARD, []),
    # ---- Vex
    'vex_champion': card('vex', "holding a dark blade low in a calm counter stance in a ruined violet courtyard."),
    'vex_beast': ("A compact armoured abyssal guardian beast with violet glow, crouched protectively behind a rift shield. Match the attached sprite's creature design." + CARD, [ref('fam_guardian')]),
    'vex_husk': ("A hollow singularity husk with a collapsing dark core drifting through broken stone." + FOE + CARD, [ref('singularity_husk')]),
    'vex_anchor': ("A heavy floating void anchor of black stone and violet light chaining space in place." + FOE + CARD, [ref('sov_anchor')]),
    'vex_halo': card('vex', "turning a thin halo of pale light that deflects an incoming strike."),
    'vex_reversal': card('vex', "stepping through a small rift behind an attacker and reversing the blow."),
    'vex_mirror': card('vex', "raising a tall mirror pane of violet light that reflects a crimson attack.", 1),
    'vex_execution': card('vex', "leaping down to drive the blade into a large glowing violet oath seal that binds a looming shadow crystal monster with chains of light; the only person in the picture is Vex, no other humans, no gore.", 1),
    'vex_ruin': card('vex', "pressing a violet oath seal into the air so its chains wrap a distant foe.", 1),
    'vex_fang': card('vex', "calling a huge spectral abyssal fang that bursts from a rift to intercept an attacker.", 1),
    'vex_legion': card('vex', "surrounded by a rank of translucent phantom copies raising blades in defence.", 2),
    'vex_severance': card('vex', "severing space with one stroke so that a foe's half of the world slides away through a rift.", 2),
    'vex_domain': card('vex', "standing at the centre of a wide silver-violet domain ring where an enemy spell breaks apart.", 2),
    'vex_horizon': card('vex', "drawing a single horizontal cut along the whole horizon as darkness opens beneath it.", 2),
    'vex_edge': ("An exiled oathbound sword with a silver-violet edge standing in a cracked seal, still-life artifact illustration, no person." + CARD, []),
    'vex_threshold': ("A solitary stone threshold arch at the edge of the void, violet light spilling through, no characters, grand environment illustration." + CARD, []),
}

# ---- the nine awakened forms: each must read as a real evolution, not a recolour
FORMS = {
    'kai_f1': ('kai', 1, "Flarebound form: amber-gold flame coursing along the arms, hair lit by solar fire, a dragon of flame rising behind, explosive confident stance."),
    'kai_f2': ('kai', 2, "Cometheart form: blazing comet-gold aura with long trailing tails of light, mid-leap, a larger comet dragon coiling around."),
    'kai_f3': ('kai', 3, "Stillfire Apex form: perfectly calm silver-white stillness, quiet silver flame, hair silver, a great silver dragon encircling in restrained power; the most dignified of the chain."),
    'ren_f1': ('ren', 1, "Crimson Ascendant form: fierce crimson aura, burning knuckles, fox tails of red flame fanning behind."),
    'ren_f2': ('ren', 2, "Ashen Eclipse form: ash and ember under a black eclipsed sun, a huge nine-tailed ash fox looming, heavy and menacing."),
    'sora_f1': ('sora', 1, "Azure Sovereign form: regal azure light, floating crystal blades arrayed like a crown, an azure phoenix wing behind."),
    'sora_f2': ('sora', 2, "Eventide Seraph form: pearl and rose evening light, wide seraph wings of feathers, constellations, serene and luminous."),
    'vex_f1': ('vex', 1, "Riftbound form: violet rifts clinging to the armour, a towering abyssal guardian shape behind."),
    'vex_f2': ('vex', 2, "Voidheart Exile form: ashen silver-grey exile with a hollow bright core in the chest, a silent void guardian and a horizon-line cut behind."),
}
for key, (h, stage, scene) in FORMS.items():
    J[key] = card(h, scene + " Full figure, heroic portrait composition.", stage)

OVERDRIVE = {
    'kai_od': ('kai', 3, 'dragon', "fused with the young solar dragon: an immense silver-gold dragon wrapping the body, scales of light along the arms, a colossal beam gathering."),
    'ren_od': ('ren', 2, 'fox', "fused with the ember fox: ash fox mask light over the face, nine enormous burning tails erupting, brands glowing in the air."),
    'sora_od': ('sora', 2, 'phoenix', "fused with the dawn phoenix: a vast phoenix spread behind in pearl fire, feathers of light healing allies and marking foes."),
    'vex_od': ('vex', 2, 'guardian', "fused with the abyssal guardian: huge protective void gauntlets and shields manifest around, barriers closing over unseen allies."),
}
for key, (h, stage, beast, scene) in OVERDRIVE.items():
    J[key] = (f"{hero(h, stage)} in Overdrive, {scene} Clearly more transformed than the base form, full figure." + CARD, [ref(f'{h}{stage}_portrait'), sprite(h, stage), ref(f'fam_{beast}')])


def refs():
    """Small PNG references cut from shipped art: portraits, one idle frame per hero form, familiar and new foe."""
    import re
    os.makedirs(D, exist_ok=True); b44_refs()

    def plate(im, path, scale=3):
        bg = Image.new('RGBA', im.size, (40, 44, 52, 255)); bg.alpha_composite(im)
        bg.resize((im.width * scale, im.height * scale), Image.NEAREST).save(path)

    for h, portraits in PORTRAIT.items():
        for stage, source in enumerate(portraits):
            p = ref(f'{h}{stage}_portrait')
            if not os.path.exists(p): Image.open(source).convert('RGBA').save(p)
            p = sprite(h, stage)
            if os.path.exists(p): continue
            base = f"public/art/{h}{'' if stage == 0 else f'-f{stage}'}/east"
            m = json.load(open(f'{base}/manifest.json', encoding='utf-8')); idle = m['animations']['Idle']
            w, hh = idle.get('frame_width', m['frame_width']), idle.get('frame_height', m['frame_height'])
            plate(Image.open(f"{base}/{idle['sheet']}").convert('RGBA').crop((0, 0, w, hh)), p, 4)
    fam = json.load(open('public/art/fam/manifest.json', encoding='utf-8'))
    for b in BEASTS:
        p = ref(f'fam_{b}')
        if not os.path.exists(p): plate(Image.open(f'public/art/fam/{b}_f0.webp').convert('RGBA').crop((0, 0, fam[b]['fw'], fam[b]['fh'])), p)
    table = open('src/tactics/presentation/foeArt.ts', encoding='utf-8').read()
    for n in FOES:
        p = ref(n)
        if os.path.exists(p): continue
        meta = json.loads(re.search(rf'^  {n}: (\{{.*\}}),$', table, re.M).group(1))
        plate(Image.open(f'public/art/tactics/foe/{n}.webp').convert('RGBA').crop((0, 0, meta['fw'], meta['fh'])), p)


if __name__ == '__main__':
    refs()
    B44_JOBS.update(J)
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
