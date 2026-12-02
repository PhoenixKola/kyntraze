"""B49 Fracture Legends art (ImageGen): the Academy and Practice Lab backdrops, the tutor, one panel per lesson and the graduation card.
python art/legends/run_b49.py   then python art/legends/process_b44.py."""
import concurrent.futures as cf, os

from run_b44 import D, run as b44_run, J as B44_JOBS

TAIL = " No text, no letters, no numbers, no symbols that look like writing, no UI, no watermark, no logo."
PANEL = (" Premium anime card-game illustration, landscape 16:9: crisp line art, cel shading with rich painterly detail, cinematic lighting, one clear focal subject, "
         "a dark celestial dueling hall with warm gold, ember and indigo light. Holographic projections made of light, not people with faces.")
J = {
    'tutor': ("An original serene holographic instructor for a card-battle academy, portrait bust: a tall luminous figure made of translucent teal and gold light, a smooth faceless head crowned by a thin floating halo ring, "
              "a high collar and flowing coat of layered glowing light panels, one open hand presenting a single floating blank glowing card. Dark celestial background, centred in a SQUARE frame with safe margins, premium anime game character art." + TAIL, []),
    'academy_bg': ("A grand celestial training hall for a card-battle academy, landscape 16:9: a wide dark stone amphitheatre with floating holographic practice cards, gentle gold and teal light shafts, a starry dome. "
                   "Calm, dim and low-contrast in the middle so a user interface reads clearly on top. No people, no characters." + TAIL, []),
    'lab_bg': ("A hushed holographic practice laboratory, landscape 16:9: a dark circular chamber with a glowing empty dueling table at the centre, floating scenario panels as pure light shapes, violet and teal glow, a few brass instruments. "
               "Calm, dim and low-contrast in the middle so a user interface reads clearly on top. No people, no characters." + TAIL, []),
    'lesson_1': ("Five holographic cards fanned in mid-air above a dark celestial table, one of them being swapped out through a ring of light for a fresh card, a single glowing blue energy crystal floating below." + PANEL + TAIL, []),
    'lesson_2': ("Two streams of light, one gold and one violet, passing back and forth over a dark dueling table like a rally, while leftover glowing crystals drift into a small luminous reserve vault at the table edge." + PANEL + TAIL, []),
    'lesson_3': ("A glowing golden sword-shaped token hovering over the near side of a dark dueling table, a crystal creature hologram charging along an open lane toward a bright enemy core crystal." + PANEL + TAIL, []),
    'lesson_4': ("An armoured crystal guardian hologram stepping into a lane in front of a lunging raider hologram, a burst of blue and gold impact sparks between them, a core crystal safe behind the guardian." + PANEL + TAIL, []),
    'lesson_5': ("A tall stack of glowing spell cards floating one above another resolving from the top down, a golden seal disc cutting through the middle one, a faded bolt dissolving into nothing on one side." + PANEL + TAIL, []),
    'lesson_6': ("A relic gauntlet of brass and steel clasping onto a crystal creature hologram, a large glowing field emblem spread across the table, and three floating light emblems: a barrier shield, a ward ring and a breaching spear." + PANEL + TAIL, []),
    'lesson_7': ("A heroic armoured silhouette made of golden light rising on a column of rings, cracks of radiance splitting its surface to reveal a larger brighter form, progress rings filling around it." + PANEL + TAIL, []),
    'lesson_8': ("A huge luminous dragon spirit spiralling into a glowing fighter silhouette in a burst of overdrive light, a small hourglass of light dissolving above them as the fusion ticks away." + PANEL + TAIL, []),
    'graduation': ("An ornate radiant laurel ring held open in the centre of a dark celestial hall, four glowing hero crests (a gold dragon, a crimson fox, a blue phoenix and a violet guardian shield) orbiting inside it, rising sparks, a grand commencement atmosphere, landscape 16:9. No people." + TAIL, []),
}

if __name__ == '__main__':
    B44_JOBS.update(J)
    names = [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]):
            print(r.result()[:2], flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
