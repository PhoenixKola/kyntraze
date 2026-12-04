"""B63 Living Nexus art (ImageGen): universal title, world map, seven environment plates, six portal structures, seven decor sheets, crest sheet and resident sheet.
python art/nexus/run_b63.py [name...]   (no names: everything not yet generated; run from the repo root), then python art/nexus/process_b63.py. Originals stay in art/legends/source (not committed)."""
import sys, os, concurrent.futures as cf
sys.path.insert(0, 'art/legends'); sys.path.insert(0, 'art/odyssey')
from run_b44 import D, run as b44_run, J as B44_JOBS, refs
import run_b44
from run_b55 import TAIL, MAG

STYLE = (" Original premium anime action-RPG art: an ancient celestial capital suspended where the realms intersect, monumental carved stone, obsidian, luminous seams, floating architecture, old astronomical mechanisms and restrained magic. "
         "Crisp line art, cel shading with rich painterly detail, warm key light from the upper left, strong readable silhouettes." + TAIL)
PLATE = (" Landscape 16:9 game environment plate in a gentle three-quarter elevated view like a premium RPG town map: a broad open walkable stone-paved ground fills the lower 55 percent of the frame and is completely clear of objects, "
         "architecture and landmarks stand along the back and frame the left and right edges, and in the middle of the back area is an empty circular stone dais with nothing standing on it. No characters, no creatures." + STYLE)
GATE = (" A single freestanding ornate gateway structure seen straight from the front, tall portrait composition, centred, filling the frame with a small margin, drawn as a solid object with a clear silhouette and a base that sits on the ground. "
        "The opening in the middle of the gateway is an empty see-through hole." + MAG + STYLE)
DECOR = (" Arranged in a clean 3 by 2 grid with wide even gaps, every item fully inside its own cell and never touching another, each a separate standalone decorative object seen from a slightly elevated front angle, "
         "no ground, no shadows." + MAG + STYLE)

J = {
    'b63_title': ("Cinematic key art for a franchise title screen, landscape 16:9: four young heroes stand shoulder to shoulder on a vast floating terrace in front of a glowing celestial capital: Kai (gold light, black jacket), Ren (crimson, ember trails), Sora (azure and white), Vex (violet void). "
                  "Six distinct luminous realm motifs float in the sky around the city: a crimson rift, an expedition seal, a ring of cards, a strategic star grid, a garden of leaves, a stadium of light. The composition is strongly centred with calm dark space at the left edge and bottom for logo and menu." + STYLE, [f'{D}/ref_b63_kai.png', f'{D}/ref_b63_ren.png', f'{D}/ref_b63_sora.png', f'{D}/ref_b63_vex.png']),
    'b63_map': ("An illustrated parchment-and-starlight world map of a celestial capital seen from above, landscape 3:2: a round central plaza with a fountain, six paths radiating to six distinct districts around it: west an obsidian arena with embers, north-west a quiet expedition courtyard with banners, north-east a domed observatory with orbiting rings, east a hexagonal council terrace with a glowing table, south-west a lush garden with ponds, south-east an oval stadium with floodlights. "
                "Soft glowing routes join them, floating islands and clouds beyond the edges. Calm area at the bottom for a caption." + STYLE, []),
    # ---- environment plates
    'b63_plate_plaza': ("The Nexus Plaza: a grand celestial fountain of light water in the back middle, a wide ring of floating realm fragments drifting above it, the floor inlaid with a large six-way astronomical compass in gold and teal, soft sky with layered clouds and distant floating towers, white-gold and teal palette, four heraldic hero motifs carved into the surrounding pillars." + PLATE, []),
    'b63_plate_rush': ("The Combat Sanctum: an ember-lit obsidian arena forecourt, carved shrines and weapon racks along the back, training dummies in silhouette, an ancient rift altar glowing crimson at the rear wall, cracks of orange light in black stone, drifting embers, crimson-orange and black palette." + PLATE, []),
    'b63_plate_tactics': ("The Expedition Gate: a quiet expedition courtyard of pale stone with hanging cloth banners, stacked supply crates and rolled maps along the walls, a large route mosaic of inlaid paths on the floor, layered distant realm paths over a misty valley, sage green, parchment and warm amber palette." + PLATE, []),
    'b63_plate_legends': ("The Dueling Observatory: a celestial observatory terrace with a great brass domed telescope tower at the back, a huge rotating orrery of golden rings floating above the dais, faint floating card silhouettes of light, star charts inlaid in the floor, deep indigo, violet and gold palette." + PLATE, []),
    'b63_plate_convergence': ("The Council Chamber: an open strategic planning terrace with a ring of tall empty council seats around the back, a glowing circular holographic battlefield table, shifting constellation sigils on the pillars and floor, steel, cyan and silver palette with white light." + PLATE, []),
    'b63_plate_beasts': ("The Celestial Sanctuary: a lush sheltered garden courtyard with shallow pools and a waterfall at the back, flowering trees and swaying plants, soft sunbeams, a curved sanctuary colonnade of pale wood and stone, emerald green, soft gold and aqua palette." + PLATE, []),
    'b63_plate_arena': ("The Grand Stadium plaza: a grand sporting entrance forecourt with the curved wall of a huge stadium at the back, tall floodlight towers, banner poles and flag stands along the sides, a glowing training pitch ring on the floor, crowd glow beyond the wall, white, royal blue and gold palette." + PLATE, []),
    # ---- portal structures
    'b63_portal_rush': ("A tall obsidian arch split by a jagged glowing crimson fissure frame, flaming braziers on both sides, carved fists and embers worked into the stone, ember-lit." + GATE, []),
    'b63_portal_tactics': ("A stone expedition-seal gateway: a round archway ringed with a large carved compass-rose seal at its crown, hanging cloth banners down both sides, small lanterns, weathered pale stone with sage-green trim." + GATE, []),
    'b63_portal_legends': ("A gateway made of three concentric golden astrolabe rings standing upright on a stone base, small card-shaped plaques floating around the rings, indigo stone with gold inlay." + GATE, []),
    'b63_portal_convergence': ("A hexagonal frame gateway of steel and cyan light, constellation nodes joined by thin luminous lines along its edges, six angular pylons on its base, silver and teal." + GATE, []),
    'b63_portal_beasts': ("A living-wood arch of twisting branches heavy with leaves and glowing flowers, round aperture in the centre, mossy stones at the base, small crystal lanterns hanging from it." + GATE, []),
    'b63_portal_arena': ("An illuminated stadium tunnel mouth: a wide curved arch of white and blue stone with bright floodlight arrays above it, two tall flag poles with gold-and-blue flags at its sides, glowing trim lines." + GATE, []),
    # ---- decor sheets
    'b63_decor_plaza': ("Six plaza decor pieces: a tall gold-and-white hanging banner, a floating chunk of ruin with a small tree, a glowing teal crystal cluster, a carved stone lantern pillar, a drifting ring of golden light, a small marble statue of a robed figure." + DECOR, []),
    'b63_decor_rush': ("Six combat sanctum decor pieces: a tattered crimson banner on a pole, an iron brazier full of flame, a weapon rack with staves and gauntlets, a straw-and-wood training dummy, a floating shard of obsidian with a glowing crack, a cluster of red crystals." + DECOR, []),
    'b63_decor_tactics': ("Six expedition decor pieces: a green cloth banner on a pole, a stack of wooden supply crates with a rope, a standing map board with a parchment map, a hanging lantern on a post, a small campfire with a pot, a tall potted fern." + DECOR, []),
    'b63_decor_legends': ("Six observatory decor pieces: a floating glowing playing-card shape with a faint sigil, a small brass armillary sphere on a stand, a tall violet banner with gold trim, a floating chunk of stone carrying a small telescope, a glowing violet crystal on a pedestal, a stack of floating books." + DECOR, []),
    'b63_decor_convergence': ("Six council decor pieces: a tall cyan holographic banner, a floating hexagonal tile of light, a steel pylon with a glowing top, a small holographic chess-like miniature battlefield on a pedestal, a floating constellation sigil ring, a tall angular council chair." + DECOR, []),
    'b63_decor_beasts': ("Six sanctuary decor pieces: a flowering shrub with glowing blossoms, a hanging vine curtain with glowing flowers, a small stone fountain with flowing water, a mossy boulder with ferns, a tall leaf-sail banner on a wooden pole, a floating cluster of glowing seed lanterns." + DECOR, []),
    'b63_decor_arena': ("Six stadium decor pieces: a tall blue-and-gold flag on a pole, a floodlight tower with bright lamps, a round glowing training target ring on a stand, a ball rack with glowing energy cores, a gold trophy on a pedestal, a hanging club pennant." + DECOR, []),
    # ---- crests and residents
    'b63_crests': ("A 3 by 2 grid of six round district crests, each a bold gold-trimmed medallion with a central glyph in its district colour: a crimson rift splitting a fist, a green compass-rose seal, an indigo ring of orbiting cards, a cyan hexagonal star grid, an emerald leaf with a drop of light, a blue stadium arch with a star. Evenly spaced with clear gaps, every medallion the same size." + MAG + STYLE, []),
    'b63_hosts': ("A 3 by 2 grid of six full-body standing characters in a premium anime style, each a district host seen from the front, calm welcoming pose, evenly spaced with clear gaps: a broad scarred arena trainer in black and crimson, a lean expedition guide in a green travel cloak with a rolled map, a robed astronomer in indigo and gold holding a floating card, a precise strategist in silver and cyan with a tablet of light, a gentle sanctuary keeper in a leaf-green tunic with a small glowing creature on the shoulder, a cheerful sports coach in a blue and gold jacket with a whistle." + MAG + STYLE, []),
}
run_b44.J.update(J)

def b63_refs():
    from PIL import Image
    for h, src in (('kai', 'public/ui/kai-portrait-base.png'), ('ren', 'public/ui/heroes/ren-portrait-base.webp'), ('sora', 'public/ui/heroes/sora-portrait-base.webp'), ('vex', 'public/ui/heroes/vex-portrait-base.webp')):
        Image.open(src).convert('RGBA').save(f'{D}/ref_b63_{h}.png')

if __name__ == '__main__':
    refs(); b63_refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(5) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
