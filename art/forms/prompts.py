"""Transformation art: writes one prompt per picture and runs the ImageGen bridge on the missing ones. python art/forms/prompts.py [name-filter ...] [--force]"""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
H = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(H)); CARDS = os.path.join(ROOT, 'public', 'art', 'legends', 'cards')
HERO = "Premium anime key-art illustration for a fantasy action game, landscape 3:2. The SAME character as the reference picture: keep the exact face, hair shape and colours, outfit and body type. {pose} Dramatic low camera angle with strong foreshortening, figure large in frame from the thighs up, head fully inside the picture with clear space above the hair, body slightly right of centre. Painted cel shading, razor sharp ink outlines, intense rim light in {rim}. The character ONLY: no flames, no aura, no glow haze, no particles, no wings, no animal, no floor. Background: one perfectly flat pure green colour #00FF00 filling every empty area, with clean hard edges against the character and no green on the character. No text, no letters, no logo, no border."
BACK = "Premium anime key-art BACKGROUND painting for a fantasy action game, landscape 3:2, matching the mood, colours and painting style of the reference picture but WITHOUT any person. {scene} Huge scale, extreme energy, strong diagonal motion lines converging on a point slightly right of centre, the centre right area bright so a figure can stand in front of it, edges falling into deep darkness. No people, no human figure, no text, no letters, no logo, no border."
PIECE = "Single 2D game sprite asset in chunky, crisp PIXEL ART: hard square pixels, dark outline, limited palette, bold readable silhouette, no blur, no soft glow, no anti-aliased haze. {what} One object only, complete, centred, with empty margin on all sides. Background: one perfectly flat pure green colour #00FF00, no shadow, no gradient, no green on the object. No character, no body, no text."
F = {
 'kai1': ('kai_f1', "He roars with both fists clenched at his hips, chest thrown forward, jacket and hair blown upward by a blast from below.", 'burning orange and gold', "A titanic golden-orange fire dragon coils around the frame and roars from the upper left, a pillar of solar fire erupting in the middle, molten rock shattering upward."),
 'kai2': ('kai_f2', "He lunges toward the viewer with one enormous foreshortened fist, teeth gritted in a fierce grin, hair swept back by speed.", 'brilliant gold', "A golden comet dragon of pure light tears diagonally across a violet dawn sky, forks of gold lightning, streaking meteors, clouds ripped open into a ring."),
 'kai3': ('kai_f3', "He stands perfectly calm, one open palm raised toward the viewer, eyes half closed and piercing silver, hair drifting weightlessly.", 'cold silver white', "A colossal silver dragon circles an enormous full moon above still, mirror-like water, pale mist, slow ribbons of silver light, everything silent and weightless."),
 'ren1': ('ren_f1', "He crouches forward like a beast about to pounce, one clawed hand reaching to the viewer, a savage grin showing a fang, eyes blazing red.", 'hot crimson', "A gigantic crimson fire fox head snarls out of a volcanic eruption with five burning tails fanning across a black and red sky, lava splitting the ground."),
 'ren2': ('ren_f2', "He looks up from under his hair with cold ember eyes, arms crossed low and fists loose, utterly menacing and still.", 'smouldering ember orange on ash grey', "A black sun with a thin burning corona hangs in an ash-filled sky, a colossal ash-grey nine-tailed fox with ember eyes looms out of the smoke, cinders drifting."),
 'sora1': ('sora_f1', "He raises one hand elegantly with fingers spread as if commanding blades, chin high, a cool confident smile, coat tails swept to one side.", 'electric ice blue', "A vast palace of sapphire crystal shatters outward into hundreds of blades, a phoenix of blue ice spreads its wings behind, ringed planet and stars above."),
 'sora2': ('sora_f2', "He opens both arms gracefully as if descending from heaven, eyes softly glowing, serene expression, hair and sleeves floating upward.", 'rose gold and lilac', "A sunset heaven of rose and violet clouds, gigantic translucent phoenix wings made of dawn light and constellations of golden stars joined by thin lines, feathers falling."),
 'vex1': ('vex_f1', "He tears open the air in front of him with both hands, leaning toward the viewer, one eye glowing violet, scarf whipping behind.", 'vivid violet', "A jagged violet rift rips the darkness in two, a monstrous horned shadow guardian with huge claws pushes through it, violet lightning, floating broken stone."),
 'vex2': ('vex_f2', "He stands turned three quarters with one fist over the glowing white star core in his chest, head slightly bowed, eyes white and merciless, torn cloak flaring.", 'stark white on black', "A black void with a shattered mirror sky: huge floating shards reflecting ruined arches, a single blinding white horizon line, a broken ring in the sky, monochrome silver and black."),
 'astra1': ('astra_f1', "She extends one open hand toward the viewer with regal calm, crescent blades implied by her gesture, chin raised, a slight knowing smile, hair flowing wide.", 'teal and pale gold', "A cosmic observatory of enormous golden orbital rings turns around a spiral galaxy, crescent moons in a row, teal nebula light, a white and teal celestial serpent winding through the rings."),
 'astra2': ('astra_f2', "She looks down at the viewer like an empress on a throne, one hand raised closing into a fist, hair of light spreading in every direction.", 'blazing white gold', "A black hole with a blinding golden accretion disc behind a colossal golden mechanical throne of rings and blades, stars bending inward, golden celestial serpent of flame."),
}
P = {
 'kai1-mantle': ('kai_f1', "A torn half-cape made of solid living FIRE, seen from behind, left half only: it attaches at its upper right corner and sweeps down and out to the left into four long ragged flame tongues with curling tips. Orange, amber and yellow with a white hot root."),
 'kai2-wing': ('kai_f2', "One majestic left DRAGON WING made of solid golden light: it attaches at its lower right corner and rises up and out to the left, four long spear-like finger bones with torn membranes between them, forked lightning along the bones. Bright gold, yellow and pale cream, brown-gold outline."),
 'kai3-moon': ('kai_f3', "A large thin broken ring halo in the shape of an engraved crescent MOON, seen from the front as a flat circle: thick at the bottom, tapering to two sharp points that nearly meet at the top, a coiled silver dragon engraved along it. Silver, white and pale blue."),
 'kai3-ribbon': ('kai_f3', "One long flowing SILVER RIBBON of silk-like light ending in a split dragon-whisker tip: it attaches at its right end and streams to the left in one elegant wave, wide at the root and tapering. Silver white with pale blue shadow."),
 'ren1-tail': ('ren_f1', "One long bushy FOX TAIL made of crimson fire standing upright: narrow root at the bottom centre, swelling in the middle, curling to one sharp flame tip at the top. Deep red, scarlet and hot orange highlights."),
 'ren2-tail': ('ren_f2', "One long bushy FOX TAIL of pale ash-grey fur standing upright: narrow root at the bottom centre, swelling in the middle, curling to a sharp tip at the top that burns with glowing orange embers. Ash grey, warm off-white, charcoal shadow, ember orange tip."),
 'ren2-eclipse': ('ren_f2', "A total solar ECLIPSE disc seen from the front: a perfectly black circle with a thin burning orange corona and short irregular flame spikes all around it."),
 'sora1-blade': ('sora_f1', "One long floating CRYSTAL BLADE standing upright: a faceted sapphire ice shard shaped like a great feather or sword, sharp point at the top, narrower cut root at the bottom. Electric blue, cyan facets, white edge highlights, navy outline."),
 'sora2-wing': ('sora_f2', "One magnificent large left ANGEL WING fully spread with three clear layers of long feathers: it attaches at its lower right corner and rises up and out to the left. Rose pink, lilac and cream feathers with golden tips."),
 'vex1-claw': ('vex_f1', "One gigantic spectral demon ARM of violet shadow, left arm: it attaches at its upper right corner as torn smoke, bends at a spiked elbow and ends at the lower left in a huge open hand with five long curved claws. Black-purple with vivid violet edges and glowing cracks."),
 'vex2-cloak': ('vex_f2', "Left half of a long TATTERED CLOAK blown outward by wind, seen from behind: it attaches at its upper right corner and streams down and out to the left into many long ragged torn strips. Black and charcoal cloth with bright silver-white edge light."),
 'vex2-ring': ('vex_f2', "A BROKEN HALO seen from the front as a flat circle: twelve separate sharp mirror shards of different lengths arranged in a ring with an empty centre, pointing outward. Silver, white and black reflections."),
 'astra1-ring': ('astra_f1', "An ornate golden ARMILLARY RING seen from the front: two thin concentric circles with an empty centre, joined by small star and crescent ornaments, four small spikes at top, bottom, left and right. Pale gold with teal gems."),
 'astra1-crescent': ('astra_f1', "One floating golden CRESCENT MOON BLADE, sharp points upward, polished pale gold with a teal gem in the middle."),
 'astra2-wheel': ('astra_f2', "A grand golden SUNBURST THRONE HALO seen from the front as a flat circle: a thick mechanical ring with an empty centre and sixteen long alternating blade rays pointing outward, engraved, regal. Rich gold, white gold highlights, dark bronze shadow."),
 'astra2-panel': ('astra_f2', "One long golden CEREMONIAL BLADE PANEL standing upright, like one section of a throne back or a mechanical feather: sharp point at the top, narrow hinge at the bottom, engraved lines. Rich gold, white highlights, dark bronze outline."),
}
MARK = "Single 2D game ground decal in chunky, crisp PIXEL ART, seen from exactly straight above, perfectly circular and symmetrical overall, filling the picture with a small empty margin: hard square pixels, limited palette, bold readable shape, no blur, no haze. {what} It is a flat mark on the floor, not an object. Background: one perfectly flat pure green colour #00FF00 around it and in every gap, no shadow, no gradient, no green in the mark. No text, no letters."
M = {
 'kai1': "A scorched sunburst: a charred black circle with sixteen burnt flame-shaped rays, glowing orange embers along the edges.",
 'kai2': "A comet impact: a round crater rim with jagged golden lightning cracks racing outward in every direction, black burnt stone between them.",
 'kai3': "Three thin concentric silver ripple rings like still water, a crescent moon engraved in the middle ring, delicate and calm.",
 'ren1': "Broken stone slabs split by five huge claw gashes from the centre outward, glowing red lava in the cracks.",
 'ren2': "A black eclipse disc with a thin orange ember ring and nine curling ash-grey tail strokes sweeping around it like a wheel.",
 'sora1': "A six-pointed snowflake of sharp sapphire ice crystals with a thin blue outer circle.",
 'sora2': "A mandala of rose and lilac feathers around a small golden star, thin constellation lines and golden dots on the outer circle.",
 'vex1': "A torn star-shaped rift: a jagged black hole in the floor with bright violet broken edges and splinters flying outward.",
 'vex2': "A shattered mirror: silver-white and black glass shards radiating from one small impact point, thin white cracks.",
 'astra1': "A golden orbit chart: three thin rings with small planets, four crescent moons and teal gems on the compass points.",
 'astra2': "A golden sun wheel with engraved rays around a solid black circle, the stone cracked and bent inward toward the centre.",
}
JOBS = {}
for k, what in M.items(): JOBS[f'{k}-mark'] = (MARK.format(what=what), F[k][0])
for k, (card, pose, rim, scene) in F.items(): JOBS[f'{k}-hero'] = (HERO.format(pose=pose, rim=rim), card); JOBS[f'{k}-back'] = (BACK.format(scene=scene), card)
for k, (card, what) in P.items(): JOBS[k] = (PIECE.format(what=what), card)
def run(n):
    text, card = JOBS[n]; open(os.path.join(H, n + '-prompt.txt'), 'w', encoding='utf-8').write(text)
    ref = os.path.join(H, 'ref', card + '.png')
    for _ in range(3):
        r = subprocess.run([sys.executable, os.path.join(ROOT, 'scripts', 'gen-image.py'), H, n, '--img', ref], capture_output=True, text=True)
        if r.returncode == 0 and os.path.exists(os.path.join(H, n + '.png')): return f'ok {n}'
    return f'FAIL {n} {(r.stdout + r.stderr)[-300:]}'
if __name__ == '__main__':
    from PIL import Image
    os.makedirs(os.path.join(H, 'ref'), exist_ok=True)
    for c in {j[1] for j in JOBS.values()}:
        o = os.path.join(H, 'ref', c + '.png')
        if not os.path.exists(o): Image.open(os.path.join(CARDS, c + '.webp')).convert('RGB').save(o)
    want = [a for a in sys.argv[1:] if not a.startswith('--')]; force = '--force' in sys.argv
    todo = [n for n in JOBS if (not want or any(w in n for w in want)) and (force or not os.path.exists(os.path.join(H, n + '.png')))]
    with ThreadPoolExecutor(5) as ex:
        for m in ex.map(run, todo): print(m, flush=True)
