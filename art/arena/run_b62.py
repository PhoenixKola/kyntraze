"""B62 Fracture Arena art (ImageGen): key art, four stadium plates, destination art, club crests, cosmetic sheets, core orb, goal burst, trophy.
python art/arena/run_b62.py [name...] (repo root), then python art/arena/process_b62.py. Originals stay in art/legends/source (not committed)."""
import sys, os, concurrent.futures as cf
sys.path.insert(0, 'art/legends'); sys.path.insert(0, 'art/odyssey')
from run_b44 import D, run as b44_run, J as B44_JOBS, refs
from run_b55 import TAIL

STYLE = " Original premium anime sports-game art, crisp line art, cel shading with painterly detail, cinematic light, rich colour." + TAIL
SHEET = " Arranged in a clean grid with wide even gaps between items, every item fully inside its own cell and never touching another, each drawn as a bold readable emblem on a completely pure black (#000000) background, no labels, no text." + STYLE
WIDE = " Wide illustration, landscape 3:2, the focal subject large and clear, no text, the lower edge calm for UI overlays." + STYLE
STAD = (" Orthographic straight-down top view, landscape 16:9. In the exact centre is a large flat empty rectangular playing surface (about 62 percent of the image width and 62 percent of its height) with smooth rounded corners, calm even low-contrast surface texture, no lines, no markings, no goals, no objects and no characters on it. "
        "Around it a grand celestial esports stadium: raised rim wall, glowing light strips, banners and crystalline stands filling the borders to the image edge, ornate and atmospheric, brighter and busier toward the outer edge and calm near the playing surface." + STYLE)
P = lambda n: f'{D}/ref_{n}_portrait.png'
J = {
    'b62_key': ("Cinematic key art for a celestial anime arena sport, landscape 16:9: four athletes in dynamic sport poses sweeping across a glowing stadium pitch toward a luminous energy core in the centre: Kai (golden light, striking), Ren (crimson ember trails, lunging), Sora (azure and white, arcing a pass), Vex (violet void, sliding to defend). Match each attached portrait's face, hair and costume exactly. Crystalline stadium and light beams behind, motion streaks, no text." + STYLE, [P('kai0'), P('ren0'), P('sora0'), P('vex0')]),
    'b62_stad_aetherfall': ("Aetherfall Stadium: gold and white celestial marble architecture, drifting golden banners, soft sunlit clouds beyond the rim, warm gold light strips, pale cream-marble playing surface." + STAD, []),
    'b62_stad_gloam': ("Gloam Circuit Arena: a cool teal-and-steel industrial celestial ring, moving cyan light circuits, machine pylons, dark blue-grey metal playing surface with faint circuitry." + STAD, []),
    'b62_stad_ashen': ("Ashen Coliseum: ember-lit dark stone coliseum with torn crimson banners, glowing cracks of lava along the rim, drifting sparks and dust, charcoal-grey stone playing surface." + STAD, []),
    'b62_stad_paradox': ("Paradox Pavilion: violet floating crystal fragments and mirrored glass pavilion, shimmering magenta and indigo light, deep purple glassy playing surface." + STAD, []),
    'b62_home_quick': ("Two teams of three glowing celestial athletes clashing near a luminous energy core on a bright stadium pitch, dynamic action seen from a raised angle, an exciting match in progress." + WIDE, []),
    'b62_home_cup': ("A grand golden championship cup on a pedestal above a stadium of cheering lights, six team banners hanging around it, confetti of light." + WIDE, []),
    'b62_home_online': ("Two distant floating stadium platforms in a night sky joined by luminous threads of light, each with a glowing pitch, a bright core of energy racing between them." + WIDE, []),
    'b62_home_train': ("An empty practice stadium at dawn with target rings, floating hoops of light and holographic drill markers hovering over the pitch, a single energy core resting at the centre." + WIDE, []),
    'b62_home_heroes': ("A circular hall of honour with four glowing pedestals in gold, crimson, azure and violet, each bearing an empty athlete crest emblem, light shafts from above, no characters." + WIDE, []),
    'b62_home_records': ("An open celestial trophy cabinet of glowing glass shelves holding medals, emblems and banners, warm light, no characters." + WIDE, []),
    'b62_crests': ("A 4 by 2 grid of eight distinct round club crests for celestial sports teams, each a bold gold-trimmed medallion with a different central animal or symbol and colour: golden lion, crimson comet, teal wave, violet moth, azure heron, emerald stag, white owl, black wolf." + SHEET, []),
    'b62_cosm_banners': ("A 2 by 2 grid of four ornate hanging club banners, each a tall pennant with a different pattern and colour scheme: gold chevrons, crimson flames, teal waves, violet stars, no letters." + SHEET, []),
    'b62_cosm_emblems': ("A 2 by 2 grid of four small round player emblems, each a glowing gold-rimmed badge with a different symbol: a rising sun, a shield with wings, a crown of flames, a crescent with stars." + SHEET, []),
    'b62_cosm_cores': ("A 2 by 2 grid of four top-down views of a glowing round energy ball, each a different design of identical round shape and size: gold sun core with white rim, crimson ember core, azure crystal core, violet void core, each with a crisp bright outer rim." + SHEET, []),
    'b62_cosm_trails': ("A 2 by 2 grid of four horizontal speed trails of light flowing right to left, each a different style: golden sparks, crimson flame ribbon, teal water streak, violet stardust." + SHEET, []),
    'b62_cosm_celebs': ("A 2 by 2 grid of four goal celebration bursts seen from above, each a radial explosion of light: golden dragon swirl, crimson fox flames, azure phoenix feathers, violet portal rings." + SHEET, []),
    'b62_core': ("A single top-down glowing energy core, a perfect circle: a bright white-gold luminous sphere with swirling inner light, a crisp thin bright white rim, a subtle dark inner ring, centred and filling most of the image. Pure black background." + TAIL + STYLE, []),
    'b62_goalburst': ("A radial burst of golden-white light with sharp rays and sparks exploding outward from the centre, glowing light only." + " On a completely pure black (#000000) background, meant to be blended additively over a scene." + TAIL, []),
    'b62_trophy': ("A single ornate celestial championship trophy: a golden cup with wing-shaped handles and a glowing white-blue star core, standing on a small dark pedestal, centred, still-life illustration. Pure black background." + TAIL + STYLE, []),
}

J.update({
    'b62_icons_ab': ("A 3 by 4 grid of twelve round gold-rimmed ability medallions for a celestial sports game, one row per hero, each medallion a bold simple glyph in the hero colour. Row 1 gold (Kai): a forward fiery dash arrow, a sidestep arrow with a fist, a small golden dragon. Row 2 crimson (Ren): a diagonal lunge claw, a trail of ember paw prints, a nine-tailed fox head. Row 3 azure (Sora): a curved arrow arc, a glowing shield wall, a phoenix with wings spread. Row 4 violet (Vex): a blink portal with two rings, a swirling vortex anchor, a guardian shield with eyes." + SHEET, []),
    'b62_icons_base': ("A 3 by 2 grid of six round gold-rimmed action medallions for a celestial sports game: a fist striking a glowing ball, a curved pass arrow between two dots, a lightning bolt boost, a speed-dash chevron, a rising star resonance meter, a burst awakening sun. Each a bold simple glyph in white and gold on a dark blue medallion." + SHEET, []),
})
if __name__ == '__main__':
    B44_JOBS.update(J); refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
