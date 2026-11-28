"""B43 Fracture Tactics art (ImageGen): explorable overhead maps, story panels, keepers and their portraits, map props, keepsake icons and UI emblems. python art/tactics/run_b43.py [name...]; then process_b43.py."""
import subprocess, os, sys, concurrent.futures as cf
env = dict(os.environ); env.setdefault('CODEX_BIN', r'C:\Program Files\WindowsApps\OpenAI.Codex_26.1111.2228.0_x64__2p2nqsd0c76g0\app\resources\codex.exe')
D = 'art/tactics'

MAP = (" A single hand-painted 2D anime JRPG exploration map seen from a high top-down three-quarter camera (like a classic 16-bit-era RPG overworld, rendered with rich modern painterly detail), landscape 3:2, the whole area visible at once with a consistent small character scale (a person would be about one twentieth of the image height)."
       " The walkable ground must be wide, flat, evenly lit and instantly readable: clearly paved floors, plazas and paths at least three people wide, sharply separated from impassable drops, walls and scenery. Tall objects stand only at the edges of walkable ground. Keep the middle of each open floor free of clutter."
       " NO characters, NO creatures, NO monsters, NO text, NO letters, NO UI, NO grid, NO watermark, no border.")
KEY = (" Premium painted 2D anime JRPG story illustration, 16:9 widescreen, cinematic composition and lighting, the lower third calmer and darker so a dialogue box reads clearly over it. NO text, NO letters, NO UI, NO watermark, no frame.")
HEROES = " The heroes must match the attached character portraits exactly (face, hair, costume and colours)."
MAGENTA = " Each item is separate, fully visible, evenly spaced in an exact grid with wide gaps, on a completely FLAT PURE MAGENTA (#FF00FF) background with no shadows on the background, no magenta or pink-purple inside the items, no text, no letters, no watermark."
ICON = " Each is a bold, simple, richly painted anime JRPG item emblem inside a dark round medallion with a thin rim, reading clearly at 48 pixels, same style as the attached icon sheet. All medallions the same size, evenly spaced in an exact grid with clear black gaps between them. PURE BLACK (#000000) background everywhere else, no text, no letters, no numbers, no watermark."

P_KAI, P_REN, P_SORA, P_VEX = 'public/ui/kai-portrait-base.png', 'art/tactics/ref_ren.png', 'art/tactics/ref_sora.png', 'art/tactics/ref_vex.png'
ALL = [P_KAI, P_REN, P_SORA, P_VEX]

J = {
    # ---- explorable maps
    'map_nexus': ("A calm hidden sanctuary for travellers floating in a deep teal-and-indigo void: a central round stone plaza with a large glowing ring emblem inlaid in the floor; short broad walkways lead from the plaza to a merchant's stall platform with crates and awnings (left), a camp platform with tents and a fire pit (right), a library platform with bookshelves and a lectern (top left) and a tall stone portal arch on its own platform (top centre). Warm lantern light, teal rune lines, soft gold." + MAP, ['art/tactics/hub_bg.png']),
    'map_gloam': ("The Gloam Circuit: a dead machine hall turned into ruins. Dark teal stone and metal floors with glowing cyan circuit lines and amber lamps. A winding route from a small entrance platform at the bottom, through a central relay plaza, with side alcoves to the left and right, up to a large circular guardian arena at the top. Broken pillars, pipes and relay towers at the edges, black-teal drops between sections, joined by broad bridges." + MAP, ['art/tactics/gloam_bg.png']),
    'map_ashen': ("The Ashen Expanse: a burned fortress above rivers of glowing lava. Charcoal flagstone courtyards and broad stone causeways. A route from a broken outer gate at the bottom left, through an ember-lit training courtyard in the middle, a collapsed records vault to the right, up to a great scorched circular arena at the top. Rivers of lava separate the sections, ash drifts, torn red banners, ruined battlements at the edges." + MAP, ['art/tactics/ashen_bg.png']),
    'map_aetherfall': ("Aetherfall Citadel: a ruined white-marble citadel adrift above a sea of clouds. Pale stone terraces with gold trim and blue crystal accents connected by wide bridges and stairs: an arrival terrace at the bottom, a garden court in the middle, a choir loft with broken organ pipes to the left, an observatory platform to the right, and a grand round gate court at the top. Open sky and clouds in every gap." + MAP, ['art/tactics/aetherfall_bg.png']),
    'map_paradox': ("The Paradox Dimension: an impossible folded hall of violet-black glass floors with thin cyan and gold edges, floating in a dark starry void. Broad mirrored platforms joined by wide glass bridges: an entry platform at the bottom, a hall of tall mirrors in the middle, a small clocktower island to the left, a shard garden to the right and a large circular throne platform at the top." + MAP, ['art/tactics/paradox_bg.png']),
    'map_seam': ("The far side of the seam: the edge of the world. A narrow-to-wide road of floating pale stone slabs stitched together with glowing golden threads, rising from the bottom of the image to a vast broken circular dais at the top where an enormous tear of white light splits a black-violet void. A few side ledges with old memorial stones. Awe-inspiring, quiet and ominous." + MAP, ['art/tactics/paradox_bg.png']),
    'worldmap': ("A beautiful illustrated world map for a JRPG chapter select, painted on a dark deep-teal void: four floating realms around a central glowing sanctuary ring. Bottom left: a dead teal machine hall with cyan circuit lights. Right: a burned black fortress over rivers of lava. Top left: a white-and-gold citadel above clouds. Top right: a violet folded glass dimension. At the very top centre: a thin vertical tear of white light. Faint golden threads connect the realms to the central sanctuary. 16:9, no text, no letters, no icons, no UI, no watermark.", []),
    # ---- story panels
    'key_title': ("Four young anime heroes standing together on a cliff of broken teal stone, seen slightly from below, looking up at an enormous vertical tear of white light across a night sky; behind each hero faintly rises their spirit beast: a golden dragon, a crimson nine-tailed fox, a blue phoenix and a violet armoured guardian. Composition keeps the LEFT 40 percent darker and calmer for a menu." + HEROES + KEY, ALL),
    'key_ch1': ("A young hero with spiky hair running into a dark ruined machine hall at night as a relay tower flickers back to life with cyan light; deep in the hall the silhouette of a giant hollow armoured warden made of pale light is forming." + HEROES + KEY, [P_KAI, 'art/tactics/gloam_bg.png']),
    'key_ch2': ("A broad-shouldered red-haired fighter holding a burned fortress gate open with both arms against a storm of ash and embers, lava glowing beyond, a hollow winged seraph of pale light descending in the smoke." + HEROES + KEY, [P_REN, 'art/tactics/ashen_bg.png']),
    'key_ch3': ("A young archer-mage standing on a broken white marble bridge above clouds at golden hour, listening as hundreds of small lights, the names of lost keepers, rise like a choir from the ruined citadel." + HEROES + KEY, [P_SORA, 'art/tactics/aetherfall_bg.png']),
    'key_ch4': ("An exiled swordfighter walking alone across a violet mirrored glass hall where each mirror shows an older memory of a council of robed figures; their reflection looks back over their shoulder." + HEROES + KEY, [P_VEX, 'art/tactics/paradox_bg.png']),
    'key_ch5': ("Seen from behind: four heroes walking up a road of floating stone slabs stitched with golden threads toward a colossal tear of white light, where a faceless figure wearing an empty crowned armour is assembling itself from drifting pieces." + HEROES + KEY, ALL),
    'key_end1': ("Four young heroes standing shoulder to shoulder before the tear of light, each holding one glowing golden thread in an outstretched hand, the threads weaving into a great knot; their spirit beasts of gold, crimson, blue and violet circle overhead; the light is calm and warm." + HEROES + KEY, ALL),
    'key_end2': ("Dawn at a small hidden sanctuary camp: four young heroes resting around a low fire, relaxed and quietly happy, keeping watch; far away in the morning sky a thin calm line of light remains." + HEROES + KEY, ALL),
    # ---- people
    'npc_portraits': ("A character portrait sheet for an anime JRPG: six different non-player characters in an exact 3 columns by 2 rows grid, each a head-and-shoulders portrait inside its own equal square panel with a dark teal painted background, consistent line art and cel shading matching the attached hero portrait. Top row: 1 a young relay technician with goggles pushed up into short teal-black hair and a work jacket; 2 an old grey-bearded gatewarden with a burn scar and dented armour; 3 a gentle blind choir listener with long silver hair and a pale blue shawl. Bottom row: 4 a hooded archivist with round spectacles and violet robes; 5 a cheerful stout travelling merchant with a big pack and an amber scarf; 6 an elderly calm lorekeeper woman with braided white hair holding a book. Thin black gaps between panels, no text, no letters, no watermark.", [P_KAI]),
    'npc_sprites': ("Six full-body standing sprites for a top-down anime JRPG map, seen from a high three-quarter camera facing the viewer, small chunky proportions about three heads tall, crisp dark outlines, painted pixel-art style matching the attached character sprite. In an exact 3 columns by 2 rows grid. Top row: 1 a young relay technician with goggles in teal-black hair and a work jacket; 2 an old grey-bearded gatewarden with dented armour and a spear; 3 a gentle blind choir listener with long silver hair and a pale blue shawl. Bottom row: 4 a hooded archivist with round spectacles and violet-grey robes; 5 a cheerful stout merchant with a huge pack and amber scarf; 6 an elderly lorekeeper woman with braided white hair holding a book." + MAGENTA, ['art/tactics/ref_sprite.png', f'{D}/npc_portraits.png']),
    # ---- map props
    'props_a': ("Eight map props for a top-down anime JRPG, each seen from a high three-quarter camera, painted with crisp dark outlines, in an exact 4 columns by 2 rows grid: 1 a closed ornate treasure chest with gold trim; 2 the same chest open and empty; 3 a glowing relay terminal pillar with a cyan screen; 4 a stone brazier with a warm orange flame; 5 a cluster of tall blue crystals; 6 an old memorial stone with a softly glowing golden rune; 7 a camp fire with two log seats; 8 a wooden merchant counter with potions and an awning." + MAGENTA, ['art/tactics/ref_sprite.png']),
    'props_b': ("Six map props for a top-down anime JRPG, each seen from a high three-quarter camera, painted with crisp dark outlines, in an exact 3 columns by 2 rows grid: 1 a tall stone portal arch filled with a swirling teal light; 2 a floating golden save crystal over a small stone base; 3 a wooden lectern with an open glowing book; 4 a small broken cyan beacon lamp on a post; 5 a floating shard of mirror with violet glow; 6 a coiled golden thread spool glowing on a stone." + MAGENTA, ['art/tactics/ref_sprite.png']),
    # ---- icons and emblems
    'keepsakes': ("8 game icons in a 4 by 2 grid, in this order left to right, top to bottom: 1 a brass relay key with a cyan light; 2 a small amber lamp lantern; 3 a scorched red banner ribbon with a gold clasp; 4 a dented iron gate seal; 5 a pale blue tuning fork with feathers; 6 a silver star map disc; 7 a violet mirror pendant; 8 a golden threaded compass. All with bright gold rims." + ICON, [f'{D}/icons.png']),
    'ui_crests': ("8 menu emblems in a 4 by 2 grid, in this order left to right, top to bottom: 1 a jagged cyan fracture rift with an orange spark (enter the fracture); 2 two crossed blades over a turning dial (tactics battle); 3 an open ancient book with a glowing rune (archives); 4 a precise brass and teal gear (settings); 5 a compass over a floating island (world map); 6 a rolled quest scroll with a wax seal (quest log); 7 a camp tent with a fire (rest camp); 8 a coin pouch with crystal shards (shop)." + ICON, [f'{D}/icons.png']),
}


def refs():
    """Small PNG references cut from shipped art (the portraits and one overhead sprite)."""
    from PIL import Image
    for h in ('ren', 'sora', 'vex'):
        p = f'{D}/ref_{h}.png'
        if not os.path.exists(p): Image.open(f'public/ui/heroes/{h}-portrait-base.webp').convert('RGBA').save(p)
    p = f'{D}/ref_sprite.png'
    if not os.path.exists(p):
        im = Image.open('public/art/kai/south/sheets/kai_south_idle.png').convert('RGBA').crop((0, 0, 152, 167))
        bg = Image.new('RGBA', im.size, (40, 44, 52, 255)); bg.alpha_composite(im); bg.resize((608, 668), Image.NEAREST).save(p)


def run(n):
    pr, rf = J[n]; open(f'{D}/{n}-prompt.txt', 'w', encoding='utf-8').write(pr)
    cmd = [sys.executable, 'scripts/gen-image.py', D, n]
    for r in rf: cmd += ['--img', r]
    r = subprocess.run(cmd, capture_output=True, text=True, env=env); return n, r.returncode, (r.stdout + r.stderr)[-200:]


if __name__ == '__main__':
    refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in ex.map(run, names): print(r, flush=True)
