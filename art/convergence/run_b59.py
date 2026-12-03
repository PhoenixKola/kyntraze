"""B59 Fracture Convergence art (ImageGen): eight conductor portraits, badge/cosmetic sheets, Academy chapter art, home tiles, outcome and records art.
python art/convergence/run_b59.py [name...] (repo root, CODEX_BIN set), then python art/convergence/process_b59.py. Originals stay in art/legends/source (not committed)."""
import sys, os, concurrent.futures as cf
sys.path.insert(0, 'art/legends'); sys.path.insert(0, 'art/odyssey')
from run_b44 import D, run as b44_run, J as B44_JOBS, refs
from run_b55 import TAIL

STYLE = " Original premium anime strategy-game art, crisp line art, cel shading with painterly detail, cinematic light, rich colour." + TAIL
PORT = " Head-and-shoulders portrait of an original fictional rival conductor for an anime auto-battler, facing three-quarter to camera, a strong readable silhouette, dramatic rim light, centred in a SQUARE frame with safe margins, a simple dark atmospheric backdrop with a subtle glow in their signature colour." + STYLE
SHEET = " Arranged in a clean grid with wide even gaps between items, every item fully inside its own cell and never touching another, each drawn as a bold readable emblem icon, on a completely pure black (#000000) background, no labels." + STYLE
WIDE = " Wide illustration, landscape 3:2, the focal subject large and clear, the lower edge calm for a caption overlay." + STYLE
J = {
    'b59_c0': ("A calm young woman conductor in a deep teal tailored coat with fine silver circuitry lines, short dark hair, steady confident eyes, a small floating teal rune-baton at her shoulder." + PORT, []),
    'b59_c1': ("A broad, grinning man conductor with ash-grey braided hair and a scorched crimson cloak clasped with a charred reliquary pin, ember light on his scarred cheek." + PORT, []),
    'b59_c2': ("A tall elegant androgynous conductor with long pale-gold hair and a white and azure ceremonial mantle with winged shoulder plates, serene half-smile, soft golden light." + PORT, []),
    'b59_c3': ("A sharp-featured young conductor with violet-streaked silver hair and a shattered-glass collar, mismatched eyes, faint violet rifts bending around their head." + PORT, []),
    'b59_c4': ("An older stern woman conductor with grey-streaked dark hair tied back, a layered navy and bronze officer's coat with seven small bells on the lapel, a measured gaze." + PORT, []),
    'b59_c5': ("A thin scholarly man conductor with round brass spectacles and curly chestnut hair, an ink-stained midnight blue robe with floating loose pages of pale light around him." + PORT, []),
    'b59_c6': ("A freckled young woman conductor with a copper ponytail and goggles pushed up on her forehead, an ember-orange field jacket, a mischievous grin, sparks drifting past." + PORT, []),
    'b59_c7': ("A composed young man conductor with sea-green wind-swept hair and a flowing teal and white scarf, calm closed-mouth smile, a faint glowing tide pattern behind him." + PORT, []),
    'b59_badges': ("A 4 by 3 grid of twelve distinct achievement badge emblems for an anime strategy game, each a round medallion with a different central symbol: a lit baton, a four-point final-four crest, a golden crown of converging rays, an open academy tome with a laurel, a hero silhouette bursting into light, a dragon and a fused star, a three-star rank crest, a deep-rooted tree, a plain cloak with no hero, a shield with a high number mark but no letters, a black-and-gold ascendant wing, and a veteran laurel with ten notches." + SHEET, []),
    'b59_cosmetics': ("A 3 by 3 grid of nine cosmetic profile items: four hanging cloth banners (a dawn banner with a rising sun over teal, a gilded banner with three stars on deep blue, an ashen wolf banner in charcoal and ember red, an ascendant banner in violet and white with a wing) and five round crests (a scholar's quill-and-book crest, an ember flame crest, a verdant leaf crest, a bastion tower crest, a veteran laurel crest)." + SHEET, []),
    'b59_chapters': ("A 3 by 2 grid of six chapter crests for a learning path, each an ornate round gold-trimmed medallion: 1 a single glowing unit orb being lifted, 2 a hex formation of three small orbs, 3 a coin pouch with a rising arrow, 4 two linked glowing trait runes with a relic gem, 5 a hero silhouette with a small beast silhouette merging in light, 6 a round table of eight seats with a crown above." + SHEET, []),
    'b59_lesson1': ("A glowing unit portal on a stone dais as a hand reaches out to recruit a small armoured warrior from a shop of floating cards, the dais lit warm gold, a hex board glowing faintly in the distance." + WIDE, []),
    'b59_lesson2': ("A top-down angled view of a glowing hexagonal battlefield where a front line of heavy armoured guardians holds ground and a back line of archers and mages stands behind them, soft blue and gold highlights on the cells." + WIDE, []),
    'b59_lesson3': ("A ceremonial treasury of floating luminous aether coins stacking into towers above a hex board, a tiny rising interest glow, calm teal and gold light, a bench of small unit figurines on a shelf." + WIDE, []),
    'b59_lesson4': ("A workshop altar where three linked glowing rune circles, each in a different colour, activate as a relic gem is set into a warrior's gauntlet, sparks of matching colour rising." + WIDE, []),
    'b59_lesson5': ("Four glowing hero silhouettes in different power poses with four large luminous celestial beasts (a gold dragon, a nine-tailed fox, a phoenix, a hooded guardian) arcing toward them and merging into light, a cosmic dusk behind." + WIDE, []),
    'b59_lesson6': ("A grand circular tournament hall seen from above with eight glowing conductor platforms around a central hex battlefield, banners hanging, a crown of light above the centre, teal gold and violet." + WIDE, []),
    'b59_home_play': ("A dramatic scene of eight conductors' glowing platforms ringed around a vast hex battlefield where two armies clash in a burst of golden and teal light, a crown of converging light rising above the winner's platform." + WIDE, []),
    'b59_home_practice': ("A quiet training laboratory with a holographic hex board, floating unit figurines on a workbench and glowing rune dials, calm blue and amber light." + WIDE, []),
    'b59_home_academy': ("An ancient academy library hall with tall arched windows, floating open tomes projecting small glowing battle holograms, warm lantern light and teal dusk." + WIDE, []),
    'b59_outcome_win': ("A triumphant dawn over a vast hex battlefield, rays of golden light converging on a raised dais with a gleaming crown of light, drifting petals of light, banners rising, no characters." + WIDE, []),
    'b59_outcome_loss': ("A quiet dusk over a vast hex battlefield after the fight, embers and fading light drifting, a fallen banner and a single lantern glowing, calm and reflective, no characters." + WIDE, []),
    'b59_records': ("A hall of records: a long wall of glowing banners and medallion niches in dark stone, a central display case with a golden crest, warm candlelight and teal rim light, no characters." + WIDE, []),
}
if __name__ == '__main__':
    B44_JOBS.update(J); refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(3) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
