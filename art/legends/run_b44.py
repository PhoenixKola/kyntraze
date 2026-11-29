"""B44 Fracture Legends art (ImageGen): one illustration per card, the duel arena, the card back and the title key art.
python art/legends/run_b44.py [name...]   (no names: everything not yet generated), then process_b44.py. Large originals stay in art/legends/source (not committed)."""
import subprocess, os, sys, concurrent.futures as cf
from PIL import Image

env = dict(os.environ)
if 'CODEX_BIN' not in env:  # the Store app moves with every update
    app = subprocess.run(['powershell', '-NoProfile', '-Command', '(Get-AppxPackage OpenAI.Codex).InstallLocation'], capture_output=True, text=True).stdout.strip()
    if app: env['CODEX_BIN'] = os.path.join(app, 'app', 'resources', 'codex.exe')
D = 'art/legends/source'
CARD = (" Premium anime trading-card illustration: crisp line art, cel shading with rich painterly detail, dramatic cinematic lighting, a strong readable silhouette, the subject large and centred inside a SQUARE frame with safe margins, a detailed atmospheric background that matches the subject."
        " No text, no letters, no numbers, no symbols that look like writing, no card frame, no border, no UI, no watermark, no logo.")
KAI = "Kai, the young fighter in the attached portrait (match face, spiky black hair, black jacket with white and gold trim, bandaged hands exactly)"
REN = "Ren, the red-haired fighter in the attached portrait (match face, hair, red and black costume and facial scar exactly)"
FOE = " The creature must match the attached reference sprite exactly in shape, armour, colours and proportions, repainted as a detailed illustration."
P_KAI, P_REN = 'public/ui/kai-portrait-base.png', f'{D}/ref_ren.png'
foe = lambda n: f'{D}/ref_{n}.png'

J = {
    # ---- Kai
    'kai_champion': (f"{KAI} in a confident fighting stance on a floating stone platform, golden energy gathering around the fists, a faint golden dragon shape coiling behind." + CARD, [P_KAI]),
    'kai_lancer': ("A winged lancer sentinel diving through a golden evening sky above white marble ruins, lance levelled." + FOE + CARD, [foe('sky_lancer')]),
    'kai_bulwark': ("A towering shield guardian planting its huge shield into a citadel bridge, a warm golden barrier spreading over the allies behind." + FOE + CARD, [foe('citadel_bulwark')]),
    'kai_comet': (f"{KAI} throwing a blazing straight punch that trails a comet of golden fire and speed lines, close dynamic angle." + CARD, [P_KAI]),
    'kai_lance': (f"{KAI} firing a thick lance of cyan-white energy from both hands across a dark ruined hall, stone shattering along its path." + CARD, [P_KAI]),
    'kai_guard': (f"{KAI} raising crossed bandaged forearms as a hexagonal golden flame barrier blooms in front, an incoming crimson blast breaking against it." + CARD, [P_KAI]),
    'kai_gauntlet': ("A single ornate combat gauntlet of dark steel and brass with a glowing cyan relay core, floating over a stone plinth wreathed in golden sparks, still-life artifact illustration, no person." + CARD, []),
    'kai_circuit': ("A circular stone dueling hall whose floor circuitry ignites in warm gold and cyan lines spreading outward from the centre, relay pylons around it, no characters, grand environment illustration." + CARD, []),
    # ---- Ren
    'ren_champion': (f"{REN} cracking knuckles with crimson embers swirling around, a faint crimson nine-tailed fox shape rising behind." + CARD, [P_REN]),
    'ren_hammer': ("A massive armoured enforcer swinging a huge molten hammer down in a lava-lit fortress, ground cracking." + FOE + CARD, [foe('bruiser')]),
    'ren_stalker': ("A lean blade-armed raider lunging low through drifting ash and embers, glowing eyes, claws leaving red streaks." + FOE + CARD, [foe('flanker')]),
    'ren_break': (f"{REN} smashing a burning crimson fist through a crystal shield that explodes into shards." + CARD, [P_REN]),
    'ren_meteor': (f"{REN} descending like a meteor with a flying knee wrapped in red flame over a scorched arena, viewed from below." + CARD, [P_REN]),
    'ren_finisher': (f"{REN} delivering a final uppercut that erupts into a blood-red star of light against a black sky, silhouette of a defeated armoured foe thrown upward." + CARD, [P_REN]),
    'ren_knuckles': ("A pair of ash-black iron knuckle guards glowing with red ember cracks, resting on a charred stone altar with floating cinders, still-life artifact illustration, no person." + CARD, []),
    'ren_ring': ("A vast circular scorched arena ringed by lava and torn red banners under a smoky red sky, the ring edge glowing with fire, no characters, grand environment illustration." + CARD, []),
    # ---- neutral followers
    'n_walker': ("A jagged crystal-shard humanoid creature prowling forward through a dim teal machine ruin." + FOE + CARD, [foe('pursuer')]),
    'n_channeler': ("A floating shard-crystal caster gathering a violet crystal bolt between its hands in a broken hall." + FOE + CARD, [foe('channeler')]),
    'n_aegis': ("A heavy crystal shield bearer bracing behind an enormous faceted shield as sparks fly off it." + FOE + CARD, [foe('aegis')]),
    'n_cantor': ("A hovering robed rift singer releasing rings of luminous sound over its companions in a ruined choir loft." + FOE + CARD, [foe('cantor')]),
    'n_scribe': ("A floating halo-crowned scribe inscribing a glowing circular sigil in the air above white marble ruins." + FOE + CARD, [foe('halo_scribe')]),
    'n_mimic': ("A shape-shifting mirror creature mid-transformation in a violet glass hall, its reflection showing a different silhouette." + FOE + CARD, [foe('rift_mimic')]),
    # ---- neutral techniques
    'n_spark': ("Two forked bolts of cyan rift lightning splitting from a jagged crack in the air over a floating ruin toward two distant dark crystal shards. Objects and magic only: no people, no characters, no faces, no hands." + CARD, []),
    'n_mend': ("A single ornate glass healing flask tipped in mid-air, pouring luminous green-gold liquid onto a cracked crystal shard whose cracks seal with warm light. Objects and magic only: no people, no characters, no faces, no hands." + CARD, []),
    'n_ward': ("A translucent blue aether ward shaped like layered petals closing protectively around a small floating spirit flame." + CARD, []),
    'n_null': ("A large ornate golden seal disc slamming down from above onto a swirling violet spell vortex, breaking it into harmless fragments. Objects and magic only: no people, no characters, no faces, no hands." + CARD, []),
    'n_recall': ("Space folding like paper around a small violet crystal wisp creature that is being drawn back into a large floating blank card made of light, violet and teal. Objects and magic only: no people, no characters, no faces, no hands." + CARD, []),
    'n_insight': ("An ancient open book in a dark library releasing two luminous floating pages and constellations of light." + CARD, []),
    # ---- neutral relics and fractures
    'n_plate': ("A suit of crystalline shard plate armour standing empty on a stand, facets glowing teal, still-life artifact illustration." + CARD, []),
    'n_lens': ("A brass-framed starglass lens floating above velvet, a tiny galaxy visible through it, still-life artifact illustration." + CARD, []),
    'n_sanctuary': ("A peaceful hidden sanctuary: a round stone plaza with a softly glowing healing ring, warm lanterns, floating in a teal void, no characters, environment illustration." + CARD, []),
    'n_storm': ("A violent fracture storm tearing across a floating battlefield, jagged white-violet rifts striking the stone, no characters, environment illustration." + CARD, []),
    # ---- battlefield and chrome
    'arena': ("A grand dark celestial dueling platform for an anime card battle, seen from a high three-quarter camera looking straight along its length, landscape 16:9. A broad rectangular obsidian-and-dark-bronze stone table of honour floats in a deep starry indigo void; its flat open playing surface fills the middle of the image and recedes in clear perspective, narrower at the far edge and wider at the near edge. "
              "Warm gold and ember inlay lines divide it into a far half and a near half with a glowing ring emblem exactly in the middle. Ornate gold-trimmed edges, distant floating pillars, braziers with ember light at the four corners, nebula and light shafts beyond. The playing surface itself is smooth, fairly dark and uncluttered so cards and characters read clearly on it. Rich cinematic depth. No cards, no characters, no creatures, no text, no letters, no UI, no watermark.", []),
    'card_back': ("The back of a premium fantasy trading card, portrait 2:3, perfectly symmetrical and filling the whole image edge to edge: deep midnight navy with an ornate thin gold filigree border and a central emblem of a cracked golden ring around an eight-pointed ember star. No text, no letters, no watermark.", []),
    'key_title': ("Cinematic key art for an anime card battle game, 16:9: two rival duelists' glowing cards lie on a dark celestial dueling platform; rising from them as large luminous holographic projections stand Kai (golden light, right of centre) and Ren (crimson light, far right) facing each other, spirit dragon and nine-tailed fox shapes behind them. The LEFT 45 percent is dark and calm for a menu. Match both heroes to the attached portraits. No text, no letters, no UI, no watermark.", [P_KAI, P_REN]),
}


def refs():
    """Small PNG references cut from shipped art: Ren's portrait and one idle frame per foe."""
    import re, json
    os.makedirs(D, exist_ok=True)
    p = f'{D}/ref_ren.png'
    if not os.path.exists(p): Image.open('public/ui/heroes/ren-portrait-base.webp').convert('RGBA').save(p)
    table = open('src/tactics/presentation/foeArt.ts', encoding='utf-8').read()
    for n in ['pursuer', 'flanker', 'bruiser', 'channeler', 'aegis', 'cantor', 'sky_lancer', 'halo_scribe', 'citadel_bulwark', 'rift_mimic']:
        p = foe(n)
        if os.path.exists(p): continue
        meta = json.loads(re.search(rf'^  {n}: (\{{.*\}}),$', table, re.M).group(1))
        im = Image.open(f'public/art/tactics/foe/{n}.webp').convert('RGBA').crop((0, 0, meta['fw'], meta['fh']))
        bg = Image.new('RGBA', im.size, (40, 44, 52, 255)); bg.alpha_composite(im); bg.resize((im.width * 3, im.height * 3), Image.NEAREST).save(p)


def run(n):
    pr, rf = J[n]; open(f'{D}/{n}-prompt.txt', 'w', encoding='utf-8').write(pr)
    cmd = [sys.executable, 'scripts/gen-image.py', D, n]
    for r in rf: cmd += ['--img', r]
    r = subprocess.run(cmd, capture_output=True, text=True, env=env); return n, r.returncode, (r.stdout + r.stderr)[-300:]


if __name__ == '__main__':
    refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(run, n) for n in names]): print(r.result(), flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
