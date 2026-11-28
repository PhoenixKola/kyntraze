"""B42 Fracture Tactics art (ImageGen): equipment, supply and technique icon sheets, two hub backdrops and two effect textures. python art/tactics/run_b42.py [name...]; then process_b42.py."""
import subprocess, os, sys, concurrent.futures as cf
env = dict(os.environ); env['CODEX_BIN'] = r'C:\Program Files\WindowsApps\OpenAI.Codex_26.1111.2228.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
D = 'art/tactics'
ICON = " Each is a bold, simple, richly painted anime JRPG item emblem inside a dark round medallion with a thin rim, reading clearly at 48 pixels, same style as the attached icon sheet. All medallions the same size, evenly spaced in an exact grid with clear black gaps between them. PURE BLACK (#000000) background everywhere else, no text, no letters, no numbers, no watermark."
RIM = " Rim colours by rarity: first row plain steel rims, second row row-positions described below."
def sheet(cols, rows, items, extra=''):
    return f"{cols * rows} game icons in a {cols} by {rows} grid, in this order left to right, top to bottom: " + ' '.join(f'{i + 1} {t};' for i, t in enumerate(items)) + extra + ICON
REF = ['art/tactics/icons.png']
FX = " Premium anime JRPG visual effect, painted with crisp bright core and soft falloff, one single centred element filling about 85% of a square frame, PURE BLACK (#000000) background everywhere else, no characters, no text, no letters, no watermark, no frame, no border."
BG = " Painted 2D anime JRPG menu backdrop, 16:9 widescreen, rich layered depth, warm focal light, the left and centre calm and darker so interface panels read clearly over it. NO characters, NO creatures, NO text, NO UI, NO watermark."
J = {
    'gear_focus': (sheet(3, 2, ['simple cloth hand wraps', 'iron knuckles glowing with ember orange', 'a hand-held blue star-glass crystal lens', 'a heavy cracked-stone breaker gauntlet', 'a short prismatic crystal blade with rainbow edge', 'an ornate gold-and-violet clawed gauntlet'], ' Steel rims on items 1 to 3, blue rims on items 4 and 5, a bright gold rim on item 6.'), REF),
    'gear_armor': (sheet(3, 2, ['a sturdy brown travelling vest', 'a chest plate made of dark crystal shards', 'a light teal wind-swept long coat', 'a heavy magenta-black guardian mantle with a high collar', 'a flowing rose-white feathered robe', 'a black void shield-armour with a violet core'], ' Steel rims on items 1 to 3, blue rims on items 4 and 5, a bright gold rim on item 6.'), REF),
    'gear_charm': (sheet(3, 2, ['a small copper charm with a yellow spark', 'a woven orange wrist band with a flame bead', 'a sharp silver pendant with a red eye gem', 'a small golden bell tied with a ribbon and a tiny beast motif', 'a knotted cord of two intertwined glowing threads, blue and red', 'a golden clockwork sigil with a cyan crystal'], ' Steel rims on items 1 to 3, blue rims on items 4 and 5, a bright gold rim on item 6.'), REF),
    'supplies': (sheet(4, 2, ['a round green healing potion flask', 'a slim cyan energy vial', 'a glowing phoenix ember feather in flame', 'a cluster of teal crystal currency shards', 'a dark teal machine core orb', 'a burning ember coal with cracks of lava', 'a single golden-white celestial feather', 'a violet shard of folded mirror glass']), REF),
    'arts': (sheet(4, 3, ['a golden dragon spiralling around a fist striking upward', 'nine crimson fox tails bursting from a red impact', 'a blue-white phoenix rising inside a star ring', 'a violet blade splitting a black horizon', 'a golden dragon head and a red fist falling together', 'a gold lance and a blue lance crossing in a bright point', 'a red and blue vortex pulling shards inward', 'a gold fist striking through a cracked violet seal', 'a red claw and a violet blade crossing', 'a blue anchor-star chained to violet rune seals', 'three beasts, gold dragon, red fox and blue phoenix, circling a white sun', 'a violet eclipse with a red claw and a blue star around it'], ' Rows one and two have gold rims, row three silver-white rims.'), REF),
    'hub_bg': ("A hidden keeper's refuge at night inside a ruined dark-teal circuit sanctuary: a low camp fire and lanterns on the right, weapon racks and crates, hanging banners, tall broken arches opening to a teal void with distant glowing sky shards." + BG, ['art/tactics/gloam_bg.png']),
    'shop_bg': ("A travelling relic merchant's stall inside the same ruined sanctuary: a wooden counter and shelves full of glowing potions, crystals, folded armour and charms on the right side, warm amber lantern light, deep teal shadows." + BG, ['art/tactics/gloam_bg.png']),
    'fx_ult_sigil': ("A grand magic circle seen straight on: three concentric rings of fine white-gold runes with eight long pointed rays, mostly open black in the middle. Neutral white and pale gold only (it will be tinted)." + FX, []),
    'fx_link': ("Two luminous energy ribbons spiralling around each other horizontally and meeting in a brilliant knot at the centre, with fine sparks. Neutral white only (it will be tinted)." + FX, []),
}
def run(n):
    pr, rf = J[n]; open(f'{D}/{n}-prompt.txt', 'w', encoding='utf-8').write(pr)
    cmd = [sys.executable, 'scripts/gen-image.py', D, n]
    for r in rf: cmd += ['--img', r]
    r = subprocess.run(cmd, capture_output=True, text=True, env=env); return n, r.returncode, (r.stdout + r.stderr)[-160:]
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(3) as ex:
        for r in ex.map(run, sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]): print(r, flush=True)
