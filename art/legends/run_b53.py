"""B53 Fracture Legends art (ImageGen): two card backs, the card frame family, Core vessels, status / resource / action / node emblems, title tiles and arena layers.
python art/legends/run_b53.py [name...]   (no names: everything not yet generated), then python art/legends/process_b53.py. Originals stay in art/legends/source (not committed)."""
import sys, concurrent.futures as cf
from run_b44 import D, run as b44_run, J as B44_JOBS

TAIL = " No text, no letters, no numbers, no symbols that look like writing, no UI, no watermark, no logo."
MAG = " The whole background is one completely FLAT PURE MAGENTA (#FF00FF) with no shadow, no gradient and no texture on it, and no magenta or pink-purple anywhere inside the subject, so it can be cut out cleanly."
BLACK = " On a completely pure black (#000000) background, glowing light only, meant to be blended additively over a scene." + TAIL
STYLE = " Original premium collectible-card-game art: a celestial dueling observatory, dark cosmic enamel, sculpted gold and silver metal, etched luminous glass, crisp line art, cel shading with rich painterly detail, strong readable silhouette, centred with generous safe margins."
FRAME = (" An empty ornamental trading-card FRAME seen straight on, portrait 5:7 proportions filling the picture height. ONLY the border exists: a slim ornamental rim about 6 percent of the width on the left, right and top, a slightly heavier crest ornament at the top centre and a calmer plinth at the bottom centre. "
         "The entire inside of the frame and everything outside it is flat pure magenta. Perfectly symmetrical left to right, crisp clean edges, no card art inside, no characters." + MAG + TAIL)
ICON = (" Each is a bold, simple, richly painted fantasy emblem inside a dark round medallion with a thin metal rim, reading clearly at 40 pixels, all medallions the same size, evenly spaced in an exact grid with clear gaps, on a completely FLAT PURE MAGENTA (#FF00FF) background with no shadows on the background, no magenta inside the medallions." + TAIL)
BACK = (" A trading-card BACK design seen straight on, portrait 5:7 proportions filling the picture height, a rounded-rectangle card with a thin ornate metal border, a large centred emblem and symmetrical ornament repeating around it, the same design top to bottom and left to right (it is read upside down too). Outside the card is flat pure magenta." + MAG + TAIL)

J = {
    # ---- two card backs: yours is warm celestial, the opponent's is cool and contrasting
    'b53_back_you': ("The back of YOUR card: deep midnight navy enamel with a luminous warm gold and amber sun-and-comet emblem at the centre ringed by thin rotating star-chart circles, golden filigree corners." + BACK + STYLE, []),
    'b53_back_foe': ("The back of the OPPONENT's card: cold obsidian-violet enamel with a luminous icy cyan and silver crescent-and-eclipse emblem at the centre ringed by sharp angular constellation lines, silver filigree corners, clearly a different design from a gold sun." + BACK + STYLE, []),
    # ---- the card frame family: shape and ornament tell the kind at a glance
    'b53_fr_champion': ("Champion frame: grand and regal, a winged crown crest at the top, flowing gold wings curling down both sides, small gem sockets on the corners, radiant and heavy." + FRAME + STYLE, []),
    'b53_fr_unit': ("Unit frame: a sturdy armoured plate rim like a bastion, angular shield-shaped top crest, riveted steel and bronze, practical and strong." + FRAME + STYLE, []),
    'b53_fr_familiar': ("Familiar frame: a living curved rim grown from vines, feathers and glowing tendrils, a rounded crescent crest at the top with a small glowing eye-gem, soft and creature-like." + FRAME + STYLE, []),
    'b53_fr_deliberate': ("Deliberate technique frame: a measured scroll-and-rune rim, a tall pointed arch crest at the top with an engraved sigil, calm blue-silver and gold, like a spell tablet." + FRAME + STYLE, []),
    'b53_fr_reactive': ("Reactive technique frame: sharp lightning-edged rim with zig-zag bolts and a split-diamond crest at the top, cyan and white energy trim, tense and quick, like a trap card." + FRAME + STYLE, []),
    'b53_fr_relic': ("Relic frame: a heavy ancient artifact rim, ringed bands and bolts of dark brass with a hexagonal socket crest at the top holding a dim gem, weathered and mechanical." + FRAME + STYLE, []),
    'b53_fr_field': ("Fracture field frame: a wide landscape-window rim of broken floating stone shards held together by glowing seams, a horizon-line crest at the top, violet and teal light along the cracks." + FRAME + STYLE, []),
    'b53_fr_awakened': ("Awakened form frame: a radiant evolved rim of layered gold plates and rising flame-like rays, an ornate ascending star crest at the top and bottom, unmistakably more special than a normal frame." + FRAME + STYLE, []),
    'b53_fr_overdrive': ("Overdrive fusion frame: a double-ringed rim fusing two crests, gold on one side and silver on the other, joined by a blazing prismatic core crest at the top with radiating light, the most spectacular frame." + FRAME + STYLE, []),
    # ---- Core vessels: a jewelled glass dome that the dashboard fills with light
    'b53_core_you': ("A round Core VESSEL seen straight on: a thick ornate gold ring holding an empty clear glass dome (the dome interior is dark transparent glass with a soft highlight), four small gem prongs around the ring, warm amber enamel, heroic and bright. The glass interior is plain dark blue-black." + MAG + TAIL + STYLE, []),
    'b53_core_foe': ("A round Core VESSEL seen straight on: a thick ornate silver and violet ring holding an empty clear glass dome (the dome interior is dark transparent glass with a soft highlight), four sharp crystal prongs around the ring, cold enamel, ominous. The glass interior is plain dark blue-black." + MAG + TAIL + STYLE, []),
    # ---- emblem sheets
    'b53_status': ("10 status emblems in a 5 by 2 grid, left to right then top to bottom: 1 a glowing barrier dome shield (barrier); 2 a rune-engraved ward seal circle (ward); 3 a piercing arrowhead crest breaking a line (breach); 4 a heater shield with a single bar (guard); 5 an ash-grey burning mark scar (ash brand); 6 a bright four-point star with a trailing dot (star trace); 7 a hand raised over a flame, an oath mark (oath); 8 a drooping sleeping lantern (exhausted); 9 an ancient brass artifact gear (relic); 10 a blazing double-star burst (overdrive)." + ICON + STYLE, []),
    'b53_resource': ("6 resource emblems in a 3 by 2 grid, left to right then top to bottom: 1 a faceted blue energy crystal; 2 a smaller dim reserve diamond; 3 a turquoise echo shard fragment; 4 a spark-like golden glint star; 5 a round hollow relic socket; 6 a small heart-shaped glowing core gem." + ICON + STYLE, []),
    'b53_actions': ("6 action emblems in a 3 by 2 grid, left to right then top to bottom: 1 two crossed gold swords (attack); 2 a curved shield wall (block); 3 a bright reflexive lightning burst (react); 4 an hourglass with a pause bar (pass); 5 a sealed wax-and-gold checkmark stamp (confirm); 6 a broken ring with a back arrow (cancel)." + ICON + STYLE, []),
    'b53_rarity': ("4 rarity emblems in a 4 by 1 row, left to right: 1 a plain small round grey-white stone; 2 a polished sapphire diamond; 3 a violet amethyst crown gem with side spikes; 4 a large golden star crest with a radiant halo." + ICON + STYLE, []),
    'b53_nodes': ("8 adventure map node emblems in a 4 by 2 grid, left to right then top to bottom: 1 two crossed swords over a card (duel); 2 a horned skull helm with a violet flame (elite); 3 an open treasure chest spilling cards and light (cache); 4 a candle shrine with a small floating flame (shrine); 5 a cosy lantern tent (rest); 6 a spiked crown over a fractured gate (boss); 7 a merchant's balance scale with a coin purse (shop); 8 a floating question-mark-like swirl of mist (unknown, no letters, just a spiral)." + ICON + STYLE, []),
    'b53_slots': ("4 top-down engraved projector SIGILS seen from directly above, in a 2 by 2 grid, left to right then top to bottom: 1 a round sigil plate with an empty ring for a unit, thin glowing cyan rune lines in dark stone; 2 a hexagonal relic sigil plate with a small socket; 3 a wide field sigil plate with a horizon line and three stars; 4 a fused double-ring sigil plate (two overlapping rings). Each is a flat circular or hexagonal dark stone disc with softly glowing inlay lines and a plain dark interior." + MAG + TAIL + STYLE, []),
    # ---- title feature tiles (landscape illustrations; words stay in the DOM)
    'b53_tile_duel': ("Two young anime duellists facing each other across a glowing circular card table on a floating platform at dusk, one in gold light and one in crimson, holographic cards rising between them, dramatic and symmetrical, landscape 3:2." + TAIL + STYLE, []),
    'b53_tile_paths': ("A winding luminous road of floating stone steps across five distinct sky realms (a teal ruin, an ember fortress, white marble clouds, a violet mirror hall, a golden seam) fading into the distance, a lone hero silhouette on the path with a lantern, landscape 3:2." + TAIL + STYLE, []),
    'b53_tile_online': ("Two bright arches of light, one gold and one cyan, facing each other across a dark sky with a thin glowing thread of light connecting them over drifting islands, a feeling of friends meeting, empty centre, landscape 3:2." + TAIL + STYLE, []),
    'b53_tile_workshop': ("A craftsman's alchemical card workshop table lit by warm lamps: stacks of shimmering cards, a glowing turquoise echo shard on a brass scale, ink pens and a small forge of light, cosy and rich, no people, landscape 3:2." + TAIL + STYLE, []),
    # ---- additive arena layers
    'b53_clouds': ("Wide soft drifting cloud-bank wisps lit warm gold from above with pale violet undersides, thin layered streamers across the full width, a horizontal band composition, landscape 16:9." + BLACK, []),
    'b53_runes': ("A huge flat circular ring of fine glowing rune glyph rows and thin concentric star-chart lines seen from directly above in pale gold and cyan, symmetrical, landscape 3:2 with the ring centred, abstract glyphs only." + BLACK, []),
    'b53_motes': ("A 4 by 2 grid of eight separate small soft glowing light motes and spark shapes: round bokeh dot, four-point sparkle, tiny ember, thin streak, floating petal of light, tiny star, soft ring, drifting dust speck, each in warm gold or pale cyan, evenly spaced with wide black gaps." + BLACK, []),
}

if __name__ == '__main__':
    B44_JOBS.update(J)
    names = sys.argv[1:] or [n for n in J if not __import__('os').path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in ex.map(b44_run, names): print(r, flush=True)
