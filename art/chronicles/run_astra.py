"""Astra's chapter art, the four newer mastery crests and the five-hero Tactics title art (ImageGen). python art/chronicles/run_astra.py [name...]; then --publish NAME... to write the game files."""
import concurrent.futures as cf, os, subprocess, sys
from PIL import Image
D = 'art/chronicles'; R = D + '/refs'; C = 'art/crests/source'; T = 'art/tactics'
def ref(src, name, box=None):
    out = f'{R}/{name}.png'
    if not os.path.exists(out):
        i = Image.open(src).convert('RGB'); (i.crop(box) if box else i).save(out)
    return out
ASTRA = ref('public/art/legends/ad_origin_astra.webp', 'astra'); PORT = 'art/characters/astra/ui/portraits.png'; ORVATH = ref('art/fam/orvath_f1.png', 'orvath')
BASE = ("Premium anime action-RPG chapter key art, cinematic 16:9 widescreen composition, painterly with crisp detail, dark fractured sci-fantasy with teal fracture energy and warm gold accents, dramatic lighting, strong silhouette and clear focal point, calm darker space on the left third for interface text. "
        "Characters must match the reference images exactly (hair, clothing, proportions, colours). No text, no letters, no numbers, no logo, no watermark, no UI. Original. ")
J = {
 'astra_1': (D, BASE + "ASTRA, CHAPTER ONE 'THE ONE WHO STAYED': Astra, the young woman with long wild black hair, one white streak, a golden crescent hairpin and a cream-and-dark coat from the first reference, stands alone on the cracked marble floor of a ruined celestial observatory, one hand lifted as golden crescents and broken columns hang weightless around her; a huge brass armillary sphere leans behind her and the citadel falls into cloud beyond.", [ASTRA, R + '/aetherfall.png']),
 'astra_2': (D, BASE + "ASTRA, CHAPTER TWO 'DEAD WEIGHT': Astra, the young woman from the first reference, stands among burnt pillars where falling ash has stopped in mid-air, her palm closing on a small dense black sphere ringed with gold; behind her coils Orvath, a vast calm pearl-white sea dragon with a white mane and teal light (the creature in the second reference); far above drifts a pale hollow winged figure.", [ASTRA, ORVATH, R + '/ashen.png']),
 'astra_3': (D, BASE + "ASTRA, CHAPTER THREE 'THE FAR SIDE': Astra in her Dominion form (the middle portrait of the first reference: white hair with teal ends, thin golden halo; same coat as the second reference) braces on a tilting floor of folded mirror glass, her open hand pressed against a tall thin seam of white light, and on the other side of the seam a faint huge hand presses back; Orvath the pearl-white sea dragon lowers his head beside her.", [PORT, ASTRA, ORVATH, R + '/paradox.png']),
 'crests_b': (C, "Create ONE image: a 2x2 grid sheet of four game 'mastery crest' medals for a premium sci-fi action game UI. Every medal MUST use exactly the same frame design as the medals in the attached reference sheet: a diamond (rotated square) dark-steel plate frame with riveted bevelled metal corners and small amber and teal accent brackets, a small ring loop at the top, painterly polished icon rendering with soft inner glow and crisp edges. Same size and centred in each cell with generous even spacing. Flat solid pure magenta (#FF00FF) background everywhere outside the medals. The emblem inside each diamond (centred, bold readable silhouette): "
   "1 (top left) ASHEN ECLIPSE: a black sun disc with bone-white claw marks across it and glowing orange embers. 2 (top right) EVENTIDE SERAPH: two folded feathered wings around a small star, dusk rose and pale gold over deep blue. 3 (bottom left) ASTRAL DOMINION: a silver crescent moon inside a thin teal orbit ring with two small stars. 4 (bottom right) SINGULARITY EMPRESS: a small pure black sphere bending a bright golden ring of light, with a tiny golden crown point above. "
   "Keep the frames identical; only the emblem and its glow colour change. No text, no letters, no numbers, no cell borders, no shadows outside the medal.", [C + '/crests.png']),
 'key_title5': (T, "Repaint the first attached illustration with FIVE heroes instead of four. Keep its composition, cliff of broken teal stone, night sky, tear of white light, painting style, the four men and their four spirit beasts exactly as they are, but move them slightly closer together and add a fifth hero at the far right: the young woman from the second reference (long wild black hair with one white streak, golden crescent hairpin, cream-and-dark coat with gold trim), standing in the same heroic pose looking up, with a pearl-white sea dragon spirit with a flowing mane and teal glow (third reference) rising faintly behind her. All five heroes fully inside the frame, none cropped. The LEFT 35 percent stays dark and calm for a menu. Premium painted 2D anime JRPG illustration, 16:9 widescreen. NO text, NO letters, NO UI, NO watermark, no frame.", [T + '/key_title.png', ASTRA, ORVATH]),
}
def run(n):
    d, pr, rf = J[n]; open(f'{d}/{n}-prompt.txt', 'w', encoding='utf-8').write(pr); cmd = [sys.executable, 'scripts/gen-image.py', d, n]
    for r in rf: cmd += ['--img', r]
    r = subprocess.run(cmd, capture_output=True, text=True); return n, r.returncode, (r.stdout + r.stderr)[-160:]
def publish(n):
    i = Image.open(f'{J[n][0]}/{n}.png').convert('RGB')
    if n == 'key_title5': i.resize((1280, 720), Image.LANCZOS).save('public/art/tactics/story/key_title.webp', quality=86, method=6); return
    i.resize((1280, 720), Image.LANCZOS).save(f'public/art/chronicles/{n}.webp', quality=86, method=6); i.resize((480, 270), Image.LANCZOS).save(f'public/art/chronicles/{n}_t.webp', quality=82, method=6)
if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--publish': [publish(n) for n in a[1:]]; sys.exit()
    with cf.ThreadPoolExecutor(2) as ex:
        for r in ex.map(run, a or [n for n in J if not os.path.exists(f'{J[n][0]}/{n}.png')]): print(r, flush=True)
