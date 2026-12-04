"""B61 Fracture Beasts art (ImageGen): 31 species, 13 guardian kits, 8 zone maps, 6 battle backdrops.
python art/beasts/run_b61.py [name...] (repo root), then python art/beasts/process_b61.py. Originals stay in art/legends/source (not committed); prompts are written beside them."""
import sys, os, re, concurrent.futures as cf
sys.path.insert(0, 'art/legends'); sys.path.insert(0, 'art/odyssey')
from run_b44 import D, run as b44_run, J as B44_JOBS, refs
from run_b55 import TAIL, MAG

INK = " Original premium anime creature-collection illustration drawn like a hand-inked naturalist field guide: confident dark-brown ink line art, soft gouache cel shading, rich warm colour, a clean readable silhouette, a single creature, full body, three-quarter view facing right, centred with generous margins, the whole creature visible."
AFF = {'flame': 'ember orange, crimson and warm gold glow', 'tide': 'teal, azure and pearl white', 'verdant': 'leaf green, moss and soft gold', 'stone': 'amber, slate grey and pale crystal', 'storm': 'electric yellow, indigo and white', 'umbral': 'violet, midnight blue and pale lavender light'}
STAGE = {1: 'a small, endearing, rounded young creature', 2: 'a larger, leaner, more confident evolved creature', 3: 'a majestic, imposing fully evolved creature with ornate natural armour or plumage'}

def parse():
    sp = open('src/beasts/content/species.ts', encoding='utf-8').read()
    rows = re.findall(r"R\(\{ id: '(\w+)', name: '([^']+)', fam: '(\w+)', stage: (\d), aff: '(\w+)'.*?rar: '(\w+)'.*?blurb: '([^']+)'", sp)
    gd = open('src/beasts/content/guardians.ts', encoding='utf-8').read()
    gk = re.findall(r"\{ id: '(\w+)', name: '([^']+)', aff: '(\w+)'.*?blurb: '([^']+)', scale", gd)
    return rows, gk

J = {}
rows, gk = parse()
for id_, name, fam, stage, aff, rar, blurb in rows:
    kind = ('an ethereal, translucent, glowing celestial echo creature wreathed in drifting light, ' if rar == 'legend' else STAGE[int(stage)] + ', ')
    J[f'b61_sp_{id_}'] = (f"{name}: {blurb} Draw {kind}colour palette of {AFF[aff]}. Distinct, original creature design." + INK + MAG + TAIL, [])
for id_, name, aff, blurb in gk:
    J[f'b61_gd_{id_}'] = (f"{name}: {blurb} Draw a large, powerful, original guardian creature, colour palette of {AFF[aff]}, ornate and imposing but not frightening." + INK + MAG + TAIL, [])
ZONE = " Painted fantasy field-atlas map illustration of a single region seen from a high three-quarter angle, one clear winding path network connecting several open clearings, wide open walkable ground, landmarks around the edges, soft atmospheric depth, warm hand-inked parchment-adventure feel with rich colour, landscape 3:2, no characters, no creatures, no text, no letters, no UI." + TAIL
Z = {
    'haven': "Keeper's Haven: a terraced hillside village of lantern-lit pale stone houses, an academy hall with a tall tower, a small garden with a well, cobbled paths and a sanctuary pond, warm evening light.",
    'canopy': "Verdant Canopy: a cathedral forest of giant living trees with sunbeams in coins, rope bridges, moss paths, mushroom rings and glowing berry patches, lush greens and gold.",
    'ashen': "Ashen Reach: black volcanic glass plains with slow chimneys of smoke, ember-lit cracks, old stone beacon towers, ash-grey and orange glow.",
    'basin': "Tidemirror Basin: a vast mirror-still lake with stepping-stone paths, wooden piers, reed islets, a pale sunken stair and soft blue-teal mist, perfect sky reflections.",
    'spire': "Stormspire Terraces: stone stairways and terraces cut into a cloud-wrapped spire, lightning rods, wind banners, gaps with narrow bridges, indigo storm sky and white lightning.",
    'quarry': "Gloam Quarry: a deep terraced crystal quarry pit with glowing amethyst and amber veins, mine rails, lamps, dark stone, dim warm lantern light.",
    'rift': "Umbral Rift: a torn night-violet seam in the world with floating rock islands, thin glowing threads of dusk-silk, pale lantern flowers and a starry void, deep violet and midnight blue.",
    'heart': "Heart of the Fold: a sacred circular plaza floating between realms, dawn-coloured light, concentric stone rings, four faint seal pedestals and woven threads of light converging overhead.",
}
for k, v in Z.items(): J[f'b61_zone_{k}'] = (v + ZONE, [])
BG = " Wide atmospheric battle backdrop, landscape 16:9, a calm open ground plane in the lower third for two creatures to stand on, a rich painted distant scene above, soft depth of field, no characters, no creatures, no text." + TAIL
B = {
    'meadow': 'a sunlit forest glade with soft green light and drifting pollen',
    'ember': 'a black glass plain under a smoky orange sky with distant chimneys of fire',
    'water': 'a shallow mirror lake at dusk with pale reeds and reflected clouds',
    'storm': 'a high stone terrace in a swirling indigo storm with distant lightning',
    'stone': 'a deep crystal quarry with glowing veins and warm lamps',
    'rift': 'a violet night rift with floating rocks and a starry tear in the sky',
}
for k, v in B.items(): J[f'b61_bg_{k}'] = (f"A battle backdrop: {v}." + BG, [])

KEEP = " Original premium anime character illustration in a hand-inked field-guide style: confident dark-brown ink line art, soft gouache cel shading, a full-body young adventurer standing, three-quarter view facing right, slightly chibi proportions (large head, small body), a brass lantern at the belt, a leather satchel and a pouch of woven seals, the whole figure visible with generous margins." + MAG + TAIL
K = {
    0: 'A young Keeper with short messy dark hair, a teal travel coat with gold trim and sturdy boots.',
    1: 'A young Keeper with a long auburn braid, a green scarf, a cream tunic and a short russet cape.',
    2: 'A young Keeper with silver curly hair, an indigo cloak with star embroidery and fingerless gloves.',
}
for k, v in K.items(): J[f'b61_npc_keeper{k}'] = (v + KEEP, [])
BUST = " Original premium anime bust portrait in a hand-inked field-guide style: confident dark-brown ink line art, soft gouache cel shading, expressive face looking slightly toward the viewer, head and shoulders centred, a soft warm parchment-coloured painted backdrop with a faint vignette, square 1:1 composition, no text." + TAIL
P = {
    'tamsin': 'Tamsin, a cheerful first-year Academy apprentice, round glasses, short brown bob, green student robe, ink-stained fingers.',
    'oren': 'Oren, a stern broad-shouldered gate keeper with a grey moustache, brass helmet pushed back and a heavy cloak.',
    'mara': 'Mara Vell, a confident sharp-eyed rival Keeper about 17, spiky copper hair with a red headband, a fitted dark travel jacket and a determined smirk.',
    'wren': 'Wren, a freckled forest forager with leaf-green hair tied in a knot, a basket of berries and a bright grin.',
    'juno': 'Juno, an athletic canopy climber with a yellow bandana, rope over the shoulder and a daring grin.',
    'bede': 'Bede, a gentle elderly seal pilgrim in a hooded moss-coloured robe with a wooden staff and kind eyes.',
    'cole': 'Cole, a soot-smudged ember-glass hauler with goggles on his forehead, rolled sleeves and a leather apron.',
    'ivi': 'Ivi, a wiry chimney sweep girl with a grey-streaked braid, a black cap and a long brush on her shoulder.',
    'pell': 'Pell, a quiet beacon tender in an orange hooded cloak with a small lantern and weathered kind face.',
    'lio': 'Lio, a calm lake fisher in a teal oilskin coat with a straw hat and a fishing net.',
    'sera': 'Sera, a thoughtful mirror reader with long silver-blue hair, a pale blue robe and a small hand mirror.',
    'naru': 'Naru, a lanky stilt walker with a wide hat, bare feet and a relaxed amused smile, damp reeds in the hair.',
    'kes': 'Kes, a speedy terrace messenger with a windswept white scarf, a courier satchel and goggles.',
    'dara': 'Dara, a lightning rod keeper with wild static-raised hair, a copper rod strapped to the back and a bright laugh.',
    'hob': 'Hob, a stocky crystal cutter with a dusty beard, a miner helmet lamp and thick gloves.',
    'ima': 'Ima, a small determined lamp bearer in a patched cloak, carrying a bright glass lantern in both hands.',
    'vesh': 'Vesh, a tall stern quarry warden in dark plate with amber crystal pauldrons and a scarred cheek.',
    'nox': 'Nox, a hooded rift scout with violet-tinted skin shadows, narrowed eyes and a half-mask.',
    'lyre': 'Lyre, a graceful seam mender with long dusk-violet hair threaded with silver silk, holding a glowing needle.',
    'elder_maro': 'Elder Maro, the warm elderly head of the Keeper Academy, white beard, round spectacles, deep blue robe with a lantern pin.',
    'healer_ysolde': 'Healer Ysolde, a serene sanctuary healer with a flower crown, a pale green apron and gentle hands.',
    'shopkeeper': 'Brindle, a cheerful round-faced shopkeeper with rosy cheeks, a patterned waistcoat and a pencil behind the ear.',
    'academy_master': 'Professor Alder, a lively academy instructor with unruly hair, a patched tweed coat and a pointing stick.',
}
for k, v in P.items(): J[f'b61_npc_{k}'] = (v + BUST, [])
SHEET = " Arranged in a clean grid with wide even gaps, every item fully inside its own cell and never touching another, each a bold readable painted emblem on a completely pure black (#000000) background, no labels, no text." + TAIL
J['b61_icons_items'] = ("A 4 by 3 grid of twelve distinct item icons for a creature-collection game, hand-inked field-guide style with gouache shading: (1) a woven sigil disc seal, (2) a denser gold-ringed greater seal disc, (3) a rainbow-edged affinity seal disc, (4) a small green tonic vial, (5) a large glowing vital draught flask, (6) a glowing revive seed, (7) a blue energy nectar drop in a tiny jar, (8) a clear salve tin, (9) a ripe red bond berry cluster, (10) a brass field lens, (11) a small brass keeper's charm on a cord, (12) a small leather coin pouch." + SHEET, [])
J['b61_icons_seals'] = ("A 4 by 1 row of four large distinct realm seal medallions, hand-inked field-guide style: a green leaf-and-antler seal, a red-orange flame-and-glass seal, a teal drop-and-mirror seal, a yellow-indigo lightning-and-feather seal, each ornate with a gold rim." + SHEET, [])
J['b61_key_title'] = ("Cinematic key art for a creature-collection adventure, landscape 3:2: a young Keeper with a brass lantern seen from behind on a cliff edge at dawn with a small ember lion cub, a teal amphibian and a green fawn at their feet, looking out over a vast valley of eight distinct realms stitched together by glowing threads of light: green forest, black glass ash plains, a mirror lake, a storm spire, a crystal quarry, a violet rift and a luminous heart at the horizon. The upper left is calm sky for a logo. Hand-inked field-guide style with rich gouache colour." + TAIL, [])

if __name__ == '__main__':
    B44_JOBS.update(J); refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
