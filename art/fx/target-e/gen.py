"""Target Pass E: the four heroes' ability material plates. python art/fx/target-e/gen.py <hero> [name...]
Writes art/fx/target-e/<hero>/<name>-prompt.txt and <name>.png (gen-image.py appends PROVENANCE.md); cut.py keys, crops and writes the runtime set."""
import os, subprocess, sys, concurrent.futures as cf
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../..'))
MAG = "Perfectly flat solid MAGENTA (#FF00FF) background everywhere else, no magenta or pink inside the art"
GRN = "Perfectly flat solid pure GREEN (#00FF00) background everywhere else, no green inside the art"
TAIL = (", no ground plane, no cast shadow, no characters, no people, no text, letters, numbers, logo or watermark. "
        "Premium hand-painted 2D action game VFX element, original design, sculpted readable silhouette, dark body with narrow bright edging, rich midtones, "
        "carefully shaped highlights, crisp edges, clean isolated shape with generous empty margin on every side, readable when scaled down to 64 pixels.")
SIDE = "Seen from the side at a slightly high 3/4 game camera. "
TOP = "TOP-DOWN VIEW, the shape lies flat on the ground and is drawn as a single centred circular shape filling most of the square frame. "
BAND = "A seamless HORIZONTAL texture band: a straight strip of CONSTANT height filling the full image width edge to edge, centred vertically, about one third of the image tall, no ends, no taper, it tiles left to right. "

PAL = {
 'ren': {'b': ("compressed crimson martial force: deep blood-red and near-black dense core, hot scarlet rims, a few warm sandy dust motes; physical pressure, NOT fire, no flames", MAG),
         'f1': ("burning scarlet forge flame: dense spiralling crimson and orange flame tongues, molten yellow-white hot inner edges, dark ember-red shadows", MAG),
         'f2': ("charcoal ash and black smoke with glowing copper and molten-orange fissures, thin ivory-hot contour lines, soot-dark body, restrained palette", MAG)},
 'sora': {'b': ("clean azure optics: deep navy-blue body, bright cyan refractive edges, pearl-white glints, precise and elegant", MAG),
          'f1': ("sapphire crystal and astral glass: deep sapphire faceted crystal, icy cyan inner seams, tiny white star glints, translucent layers", MAG),
          'f2': ("mother-of-pearl and opal: soft pearl white, rose and lilac tints, iridescent opal rainbow refraction on the edges, tiny stars, feather-light and ethereal, a little dark indigo for contrast", GRN)},
 'vex': {'b': ("dark violet spatial edge: near-black faceted shell, deep violet midtones, thin violet and silver cutting edges", GRN),
         'f1': ("fractured amethyst mirrors: translucent amethyst glass facets, reflective silver-lilac highlights, spectral layered refraction", GRN),
         'f2': ("black glass and graphite void: glossy black glass, graphite grey interior, bright silver edges, only subdued violet accents, near monochrome", GRN)},
 'astra': {'b': ("polished brass and gold metal with teal reflected shadows and a dark cosmic blue-black body, visible mass and weight", MAG),
           'f1': ("pale silver and teal gravitational glass, cool cyan light, elegant orbital architecture, dark navy depth", MAG),
           'f2': ("molten gold and dark dense singularity black, imperial gold filigree, incandescent amber edges", MAG)},
}

# name -> (form, framing, description)
ELEMENTS = {
 'ren': {
  'b_impact': ('b', SIDE, "One compact asymmetric IMPACT KERNEL: a dense dark-red core bursting outward into a few sharp uneven spikes of compressed air, heavier on the right side, a ring of fine grit flying out"),
  'b_cone': ('b', SIDE, "A short PRESSURE FUNNEL pointing RIGHT: a cone of compressed air that starts narrow at the left and flares open to the right, translucent layered rings of force inside it"),
  'b_arc': ('b', SIDE, "One CRESCENT ARC of compressed air, a thick curved crescent swoosh opening to the right, sharp tapered tips, dense dark-red leading edge with a bright scarlet rim"),
  'b_streak': ('b', SIDE, "One short tapered PUNCH STREAK pointing RIGHT: a bright compact head on the right and a narrowing dark-red tail to the left, like a fist moving fast"),
  'b_crack': ('b', TOP, "A GROUND FRACTURE: irregular jagged cracks radiating out from a crushed centre, glowing scarlet inside the cracks, dark broken stone plates between them, uneven lengths"),
  'b_ring': ('b', TOP, "A SEGMENTED SHOCK FRONT: a thin ring broken into eight curved dense red segments with small gaps, each segment thicker in the middle, faint dust trailing inside the ring, empty centre"),
  'b_comet': ('b', SIDE, "A COMET HEAD with a tapered WAKE pointing RIGHT: a dense red-black glowing head on the right, a narrow tapered wake streaming left with a few hot fragments peeling away"),
  'b_debris': ('b', SIDE, "A small cluster of flying DEBRIS: broken rock chips and grit with hot red edges, scattered in a loose upward fan"),
  'b_dust': ('b', SIDE, "A low puff of WARM DUST kicked up from the ground, wide and flat, sandy beige with a faint red tint, soft billows"),
  'f1_impact': ('f1', SIDE, "One compact asymmetric FLAME IMPACT: a dense molten core bursting into short curled flame tongues and sparks, heavier on the right side"),
  'f1_cone': ('f1', SIDE, "A short FLAME PRESSURE CONE pointing RIGHT: narrow at the left, flaring open to the right, spiralling flame rings inside"),
  'f1_arc': ('f1', SIDE, "One CRESCENT of fire, a thick curved flame crescent opening to the right with a molten bright leading edge and dark red curling trail"),
  'f1_crack': ('f1', TOP, "A MOLTEN GROUND FRACTURE: jagged cracks radiating from a crushed centre, bright molten orange inside the cracks, dark scorched plates between them"),
  'f1_ring': ('f1', TOP, "A SEGMENTED RING OF FIRE: a thin ring broken into curved flame segments with small gaps, empty dark centre"),
  'f1_vortex': ('f1', TOP, "A FLAME CYCLONE seen from above: dense layered spiral arms of crimson and orange flame curling inward around a darker centre, embers on the spiral, clockwise"),
  'f1_fist': ('f1', SIDE, "One sculpted SPECTRAL FIST made of dense crimson flame, knuckles pointing straight DOWN, a strong closed fist with forearm fading upward into flame, translucent but solid shape"),
  'f1_core': ('f1', TOP, "A compressed EMBER SPHERE: a tightly held molten core inside rotating hot bands of flame, fine flame strands, a dark crimson outline"),
  'f1_plume': ('f1', SIDE, "An upward FLAME PLUME: a tall narrow column of fire rising vertically from a point at the bottom, curling at the top"),
  'f1_comet': ('f1', SIDE, "A FLAME COMET pointing RIGHT: a molten head on the right with a narrow tapered fiery wake streaming left"),
  'f1_debris': ('f1', SIDE, "A small cluster of hot EMBERS and burning fragments scattered in an upward fan"),
  'f2_impact': ('f2', SIDE, "One compact asymmetric ASH IMPACT: a soot-black burst with copper molten cracks through it and thin ivory-hot edges, sharp uneven spikes, heavier on the right"),
  'f2_arc': ('f2', SIDE, "One heavy CRESCENT CLAW SWEEP of black ash opening to the right, an ivory-hot thin leading edge and copper glow underneath, smoky trailing edge"),
  'f2_claw': ('f2', SIDE, "Three parallel CLAW RAKE marks slashing diagonally from upper left to lower right, ash-black strokes with copper molten cores and ivory-hot tips"),
  'f2_jawU': ('f2', SIDE, "The UPPER JAW of a spectral fox made of black ash and copper fire, seen from the side facing RIGHT, a sculpted snout with a row of ivory-hot fangs pointing down, no eyes, no lower jaw"),
  'f2_jawL': ('f2', SIDE, "The LOWER JAW of a spectral fox made of black ash and copper fire, seen from the side facing RIGHT, a sculpted jaw with a row of ivory-hot fangs pointing up, no upper jaw"),
  'f2_tail': ('f2', SIDE, "One long curved spectral FOX TAIL current made of ash and shadow, sweeping in an S curve from left to right, thick at the left root, tapering to a wispy tip on the right, copper glow along its edge"),
  'f2_fox': ('f2', SIDE, "A spectral FOX-SHAPED ATTACK surging RIGHT: the silhouette of a lunging fox made of dense black ash and shadow, readable head, outstretched forelimbs, body dissolving into long flowing smoke trails to the left, copper fire edging and ivory-hot eye-line"),
  'f2_core': ('f2', TOP, "An ECLIPSE CORE: a black sun disc with a thin ivory-hot rim and a ragged copper corona of flame around it"),
  'f2_crack': ('f2', TOP, "A COPPER FISSURE LATTICE in the ground: an incandescent web of molten copper cracks radiating and branching from a centre, black ash plates between them"),
  'f2_ring': ('f2', TOP, "A SEGMENTED ASH SHOCK RING: a thin ring broken into curved soot segments with copper glowing seams, empty centre"),
  'f2_brand': ('f2', TOP, "A small singed EMBER BRAND: a three-pronged glowing copper ember mark like a burned claw sigil, with an ivory-hot centre and smoky edges"),
  'f2_debris': ('f2', SIDE, "A small cluster of flying CINDERS and ash flakes with copper glowing edges, loose upward fan"),
 },
 'sora': {
  'b_needle': ('b', SIDE, "One tiny tapered NEEDLE projectile pointing RIGHT: a clear sharp tip on the right, a bright pearl centre, a faint narrow cyan tail to the left"),
  'b_shard': ('b', SIDE, "A small CRYSTAL CONTACT FRAGMENT burst: a few sharp azure glass splinters flying out from a point, pearl glints"),
  'b_lance': ('b', BAND, "A layered SOLID ENERGY BEAM: a dark-blue body, cyan refractive shoulders along the top and bottom edges, one luminous pearl filament along the centre, fine moving interior threads"),
  'b_cap': ('b', TOP, "A BEAM APERTURE: an optical lens flower with six thin pointed azure petals and a pearl centre, crisp concentric rims"),
  'b_orb': ('b', TOP, "One dimensional CRYSTAL-LIGHT ORB: a faceted azure sphere with refractive inner planes, a pearl hot spot, thin cyan rim"),
  'b_burst': ('b', TOP, "A vivid EDGE-FRAGMENT BURST: a ring of sharp azure crystal fragments flying outward from an empty centre, pearl glints"),
  'b_lens': ('b', TOP, "A STAR-LENS APERTURE: an eight-pointed geometric star lens with concentric thin azure rings and a dark clear centre"),
  'f1_blade': ('f1', SIDE, "One floating sculpted CRYSTALLINE BLADE pointing RIGHT: a long faceted sapphire glass blade with a refracting cyan core seam and a sharp point on the right"),
  'f1_prism': ('f1', SIDE, "One tall jagged CRYSTAL PRISON PANEL standing vertically: a translucent sapphire glass shard with dark clear edges and glowing inner cyan seams, pointed top"),
  'f1_shards': ('f1', SIDE, "A cluster of shattered CRYSTAL FRAGMENTS flying outward: many sharp sapphire glass pieces of different sizes"),
  'f1_spear': ('f1', SIDE, "One tall sculpted CELESTIAL SPEAR pointing straight DOWN: a long faceted sapphire crystal shaft with a sharp lower point and a small star crown at the top, cyan light along the edges"),
  'f1_seal': ('f1', TOP, "A precise INLAID CELESTIAL SEAL: a thin circular sapphire inlay with fine star-chart lines and a small four-pointed star at the centre, crisp"),
  'f1_sing': ('f1', TOP, "A dark sapphire SINGULARITY: a deep black-blue core with a luminous cyan accretion rim and curved streams of light dust spiralling into its centre"),
  'f1_orb': ('f1', TOP, "A rich luminous SPHERE with suspended blue glass fragments around it, rotating internal filaments of cyan light, a pearl core"),
  'f1_burst': ('f1', TOP, "A magnificent CRYSTAL STAR RUPTURE: sharp sapphire glass spikes and star glints exploding outward from a bright centre, uneven lengths"),
  'f1_beam': ('f1', BAND, "A thick coherent SAPPHIRE BEAM: a deep sapphire glass body with moving internal cyan flutes, faceted prismatic outer shoulders along top and bottom"),
  'f1_lens': ('f1', TOP, "A sapphire STAR-LENS APERTURE: an eight-pointed faceted crystal star with concentric glass rings and a dark clear centre"),
  'f2_feather': ('f2', SIDE, "One opalescent sculpted FEATHER projectile pointing RIGHT: a curved feather silhouette with rose and pearl prism edges and a clean thin streak behind it to the left"),
  'f2_star': ('f2', TOP, "One small delicate STAR FACET: a crisp five-pointed faceted pearl star with opal edges"),
  'f2_lance': ('f2', BAND, "A high-contrast PEARL LANCE beam: a narrow dark indigo body with pearl-white core filament and iridescent opal edges along the top and bottom"),
  'f2_node': ('f2', TOP, "A luminous CELESTIAL NODE: a small radiant pearl star inside two thin concentric rose-lilac rings with tiny star points"),
  'f2_flance': ('f2', SIDE, "One descending FEATHER-LANCE pointing straight DOWN: a long graceful spear shape made of overlapping pearl feathers, sharp lower point, opal edge light"),
  'f2_phoenix': ('f2', SIDE, "A translucent PHOENIX-SHAPED CURRENT sweeping RIGHT: an abstract elegant bird of light with wide spread wings made of pearl and rose-lilac feathers, long flowing tail streams to the left, translucent and ethereal"),
  'f2_nova': ('f2', TOP, "A PRISMATIC NOVA RING: a dark indigo balanced centre surrounded by a brilliant opal rim of refracted light with small star sparks"),
  'f2_wing': ('f2', TOP, "A WINGED STAR CORE: a pearl star at the centre with thin luminous feather plates unfurled around it like wings, interlocking layers"),
  'f2_burst': ('f2', TOP, "An OPAL SHARD BURST: pearl and opal crystal fragments and tiny stars flying outward from an empty centre"),
  'f2_lens': ('f2', TOP, "A pearlescent CONSTELLATION STAR-LENS: an eight-pointed star of thin pearl lines with rose-gold edges and concentric rings"),
 },
 'vex': {
  'b_cut': ('b', SIDE, "One crisp angular CUT ARC: a thin sharp crescent slash opening to the right, a dark faceted shell along its inner side and a bright violet-silver cutting edge, sharp tips"),
  'b_halo': ('b', SIDE, "A curved GLASS GUARD ARC: a tall crescent shield of dark glass curving to face RIGHT, segmented inlaid violet edge along its outer curve"),
  'b_mirror': ('b', SIDE, "A sharp MIRROR BREAK: dark glass shards bursting outward from a central crack, violet-silver edges on the shards"),
  'b_seam': ('b', SIDE, "One TAPERED SPACE SEAM lying horizontally: a thin crack in space, needle points at both ends and widest in the middle, a black void inside, violet rims"),
  'b_sigil': ('b', TOP, "A deliberate dark-violet SEAL SIGIL: a sharp geometric circle of broken lines with a thin violet glow and silver breaklines, dark centre"),
  'b_burst': ('b', SIDE, "An INCISION BURST: two crossing sharp silver-violet cuts forming an X with a small dark-glass shatter at the crossing"),
  'f1_cut': ('f1', SIDE, "One CRESCENT SLASH of fractured amethyst glass opening to the right, glass fracture edges, a bright silver-lilac cutting edge"),
  'f1_mirror': ('f1', SIDE, "A refined PRISM MIRROR GUARD: a tall curved crescent of layered translucent amethyst glass facing RIGHT, reflective membrane, silver-lilac edge"),
  'f1_shards': ('f1', SIDE, "A contained PRISM SPLIT: amethyst mirror facets bursting outward from a centre"),
  'f1_portal': ('f1', TOP, "An oval RIFT PORTAL of crystal-dark depth: a ring of amethyst glass facets around a deep dark violet interior"),
  'f1_seal': ('f1', TOP, "A dark FISSURE SEAL: a jagged dark crack at the centre surrounded by a faceted amethyst halo ring of glass shards"),
  'f1_blade': ('f1', SIDE, "A charged violet BLADE pointing RIGHT: progressively interlocking angular amethyst shards forming a sword shape with a narrow bright silver cutting edge"),
  'f1_pillar': ('f1', SIDE, "A vertical ERUPTION rising from the ground: a narrow column of shattered amethyst glass and violet light bursting upward"),
  'f2_cut': ('f2', SIDE, "One SILVER INCISION: a long thin bright silver cut line curving slightly, with black glass edges splitting open beside it"),
  'f2_distort': ('f2', TOP, "A small SPACE DISTORTION: a ripple of black glass with concentric silver refraction rings, like space bending"),
  'f2_tear': ('f2', BAND, "A broad TEAR IN SPACE: an irregular dark inner void volume running lengthwise, luminous silver boundary edges along the top and bottom, layered fissure details and black glass shards"),
  'f2_aperture': ('f2', TOP, "A SPATIAL APERTURE: an oval opening in space with a black glass rim of shards and a graphite void inside, silver edge"),
  'f2_domain': ('f2', TOP, "A DOMAIN BOUNDARY: a dark glass ring made of broken concentric arcs and sparse silver slivers, translucent empty interior"),
  'f2_core': ('f2', TOP, "A dense BLACK-GLASS CORE: a glossy black sphere with a rim of suspended sharp glass shards around it, silver edges"),
  'f2_erupt': ('f2', SIDE, "A local DARK MASS ERUPTION: black glass shards and graphite void bursting upward and outward from a point, silver edges"),
  'f2_sigil': ('f2', TOP, "A near-monochrome JUDGMENT SEAL: a thin silver circle of fine black-glass seal plates aligned around a dark centre"),
 },
 'astra': {
  'b_crescent': ('b', SIDE, "One polished metallic CRESCENT BLADE: a curved crescent with a shaded gold rim, dark body and teal reflected underside, sharp tips"),
  'b_field': ('b', TOP, "An IMPLODING GRAVITY FIELD on the ground: a dimensional dark centre, fine gold orbital lines curving inward, specks of dust, a thin gold rim"),
  'b_front': ('b', TOP, "A heavy GRAVITY PRESSURE FRONT: a thick ring of compressed gold and teal force breaking outward, uneven edge, empty centre"),
  'b_well': ('b', TOP, "A GRAVITATIONAL WELL: a dark mass centre with a beautifully layered gold and teal accretion disc spiralling around it"),
  'b_burst': ('b', TOP, "A focused gold and teal PRESSURE BURST: a dense starburst of gold force with teal shadows from a dark centre"),
  'b_ring': ('b', TOP, "A layered PLANETARY RING: two concentric gold metal rings with teal inner glow, simple and massive"),
  'b_fracture': ('b', TOP, "A GROUND FRACTURE pattern: broken stone plates and radial cracks with gold light in the cracks"),
  'b_column': ('b', SIDE, "A restrained vertical FORCE COLUMN: a narrow pillar of gold and teal pressure rising from the ground, fading at the top"),
  'f1_crescent': ('f1', SIDE, "One elegant silver CRESCENT BLADE with richer layered concave surfaces, silver rim, cyan reflected underside"),
  'f1_field': ('f1', TOP, "A pale silver and teal GRAVITY FIELD: concentric orbital glass rings and fine inward lines around a dark centre"),
  'f1_crown': ('f1', TOP, "A regal ORBITAL CROWN halo: layered silver rings with orbit tracks and small teal nodes, elegant architecture"),
  'f1_annulus': ('f1', TOP, "A flowing ANNULAR FIELD: a wide silver-teal ring of spiralling flow with a clearly empty calm centre"),
  'f1_tear': ('f1', BAND, "A travelling GRAVITATIONAL CURRENT: a flowing band of silver and teal compressed space with spiral flow lines"),
  'f1_halo': ('f1', TOP, "A polished SILVER HALO: a crisp thin silver ring with teal inner light and small orbiting motes"),
  'f1_burst': ('f1', TOP, "A silver and teal PRESSURE BURST: sharp silver force spikes from a dark centre"),
  'f1_ring': ('f1', TOP, "An arching RING SCAFFOLD: overlapping silver orbital arcs forming a planetary architecture"),
  'f1_fracture': ('f1', TOP, "A GROUND FRACTURE with cool teal light in radial cracks and broken pale stone plates"),
  'f1_column': ('f1', SIDE, "A restrained vertical FORCE COLUMN of silver and teal pressure rising from the ground"),
  'f2_crescent': ('f2', SIDE, "One ornate golden imperial CRESCENT BLADE with filigree edge and a dense dark core"),
  'f2_field': ('f2', TOP, "A monumental GRAVITY FIELD: layered gold rings opening around a dark singularity centre"),
  'f2_crown': ('f2', TOP, "A BROKEN IMPERIAL CROWN ring: concentric broken gold crown segments with gaps around a dark centre"),
  'f2_throne': ('f2', TOP, "A black-gold SINGULARITY THRONE: a dense black core with tense inward streams of molten gold light"),
  'f2_line': ('f2', BAND, "A piercing GOLD FORMATION: a full-bodied band of molten gold pressure with dark core and sharp incandescent edges"),
  'f2_shell': ('f2', TOP, "A wide PRESSURE SHELL: a richly shaded dome ring of gold-black force with incandescent edges"),
  'f2_burst': ('f2', TOP, "An abrupt molten gold MASS IMPACT: a dense gold starburst with black core"),
  'f2_ring': ('f2', TOP, "A monumental BROKEN CROWN of overlapping gold-black ring segments with depth"),
  'f2_fracture': ('f2', TOP, "A GROUND FRACTURE with molten gold cracks and black stone plates"),
  'f2_column': ('f2', SIDE, "A restrained vertical FORCE COLUMN of molten gold and black pressure rising from the ground"),
 },
}

def prompt(hero, name):
    form, frame, desc = ELEMENTS[hero][name]; pal, bg = PAL[hero][form]
    return f"{desc}. {frame}Material and palette: {pal}. {bg}{TAIL}"

def run(job):
    hero, n = job; d = os.path.join(D, hero); os.makedirs(d, exist_ok=True)
    open(os.path.join(d, f'{n}-prompt.txt'), 'w', encoding='utf-8').write(prompt(hero, n))
    r = subprocess.run([sys.executable, os.path.join(R, 'scripts/gen-image.py'), d, n], capture_output=True, text=True)
    return hero, n, r.returncode, (r.stdout + r.stderr)[-200:]

if __name__ == '__main__':
    heroes = [sys.argv[1]] if len(sys.argv) > 1 and sys.argv[1] in ELEMENTS else list(ELEMENTS)
    names = [a for a in sys.argv[2:]] if len(sys.argv) > 2 else None
    jobs = [(h, n) for h in heroes for n in ELEMENTS[h] if (names is None or n in names) and not os.path.exists(os.path.join(D, h, n + '.webp')) and not os.path.exists(os.path.join(D, h, n + '.png'))]
    with cf.ThreadPoolExecutor(6) as ex:
        for h, n, rc, out in ex.map(run, jobs): print(h, n, 'ok' if rc == 0 else 'FAILED ' + out, flush=True)
