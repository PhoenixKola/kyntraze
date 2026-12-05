"""B67 Fracture Nemesis ImageGen jobs: per rival a concept reference (3 forms), three 4x4 pose sheets, a companion sheet, a fusion sheet, a transformation sheet, portraits and key art; plus a crest sheet and encounter backdrops.
python art/nemesis/gen_b67.py concept            # phase 1: the three concept sheets (design lock)
python art/nemesis/gen_b67.py sheets             # phase 2: pose, companion, fusion, transformation sheets (uses the concepts as references)
python art/nemesis/gen_b67.py extras             # phase 3: portraits, key art, crests, backdrops
python art/nemesis/gen_b67.py <job> [<job>...]   (repo root; skips jobs whose PNG already exists)"""
import subprocess, os, sys, concurrent.futures as cf
env = dict(os.environ); env['CODEX_BIN'] = r'C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
D = 'art/nemesis'; STYLE_REF = 'art/characters/astra/concept/astra-px-base.png'
STYLE = ("High-detail hand-painted PIXEL-ART in the same style, detail level and line weight as the attached style reference (crisp readable pixel clusters, a rich limited palette, rim light, deliberate dark-hue outlines that are part of the art style). ADULT proportions, about 7.5 heads tall, mature and powerful, clearly distinct from the attached reference character. "
         "Flat solid MAGENTA (#FF00FF) background, no ground, no shadow, no scenery, absolutely no text, letters, numbers, grid lines, logo or watermark. NEVER use magenta, pink or violet anywhere on the character or its companion. Original design, not a copy of any existing character.")
RIVAL = {
 'vaelor': dict(name='VAELOR, the Severed Blade', who='a precise, disciplined adult male duelist, a former gate sentinel, tall and lean, calm severe face, short swept dark hair, a long segmented longblade that can split into two',
   pal='midnight steel blue armour and long coat with copper and burnished bronze trim, pale bone-white cloth, a thin ember-orange glow along the blade seams',
   base='BASE FORM "Severed Sentinel": a fitted sentinel coat over light articulated plate, one long segmented longblade held low, restrained and upright stance, a broken gate-seal pendant at the belt.',
   f1='FORM I "Severance Mantle": the same man, the longblade now split into two articulated half-blades, a layered articulated armoured mantle over the shoulders, a longer coat split at the hip, copper glow brighter.',
   f2='FORM II "Crown of Severance": the same man transfigured, a floating lattice of six small blades forming a crown-halo behind him, an altered stance with a longer swept coat silhouette, armour plates drifting slightly apart, strong copper-gold glow, imposing and regal.',
   comp='KHAROS, his companion: an obsidian mantis-like celestial beast the size of a large hound, smooth dark blue-grey chitin with copper glints, two scythe forelimbs, a crescent crest and glowing amber eyes, elegant and predatory.',
   fuse='SEVERED CROWN fusion: Vaelor in Form II with Kharos fused into him: the mantis plates become armour on his arms and back, scythe blades extend from his forearms as blade-wings, the crown lattice larger and brighter, copper-gold energy.'),
 'ilyra': dict(name='ILYRA, the Glass Oracle', who='an elegant adult woman, keeper of fractured possibilities, cool poised face, long straight pale hair, holding a pair of faceted mirror-glass folding fans',
   pal='opal white and pale jade green, glass-clear crystal, soft teal glow and silver trim (cool colours only)',
   base='BASE FORM "Veiled Oracle": a long layered opal robe with a high collar, a thin glass veil across the brow, two closed mirror fans at her hips, a serene upright stance.',
   f1='FORM I "Prism Veil": the same woman, four faceted glass panels orbiting her like a veil, the robe sleeves cut into asymmetric crystal-edged layers, the fans open and shimmering.',
   f2='FORM II "Thousand Reflections": the same woman transfigured, an asymmetric crystalline regalia with refracted afterimage silhouettes, a high prismatic crown of glass shards, multiple floating mirror panels, brilliant jade-white glow, regal and uncanny.',
   comp='LUMAETH, her companion: a mirrored ray-like familiar, a flat gliding manta shape made of silver-clear glass plates with a soft teal inner glow, long tapering tail, graceful and weightless.',
   fuse='PRISM ASCENDANT fusion: Ilyra in Form II with Lumaeth fused into her: the ray wings become large translucent prism wings behind her, glass plates armour her shoulders, a bright moving prism halo, jade-white energy.'),
 'draeven': dict(name='DRAEVEN, the Ruin Shepherd', who='a broad, heavy adult male exiled protector corrupted by siege relics, weathered stern face, short cropped hair and a heavy beard, wielding a huge chained maul',
   pal='rust brown, dull bone white and dark emerald green, a cold green ember glow in the cracks, worn iron',
   base='BASE FORM "Exiled Shepherd": a heavy patched armour of rust-brown plates and bone-white cloth, a thick chain wrapped around the left arm, the heavy chained maul resting on one shoulder, a hunched powerful stance.',
   f1='FORM I "Ruinbound": the same man, armour broken and fused with siege relic fragments, chain appendages that move on their own from the back and shoulders, cold green fire in the cracks, wider and more menacing.',
   f2='FORM II "Bastion of Ruin": the same man transfigured, a massive spectral armour of ruined bastion walls around him with an exposed glowing green core in the chest, a changed heavy gait, huge shoulders, chains like banners, imposing but still hero-sized.',
   comp='THAROK, his companion: a plated celestial ram the size of a large ox, bone-white armour plates over rust-brown hide, thick curled horns wrapped in chain, glowing emerald eyes and cracks, sturdy and stubborn.',
   fuse='RUIN INCARNATE fusion: Draeven in Form II with Tharok fused into him: ram horns and plated armour fused onto his head and shoulders, the bastion armour thicker, chains thicker, a blazing emerald core, lumbering and immense but hero-sized.'),
}
POSES = ("Exactly 16 poses in a clean 4 columns by 4 rows grid, every pose the SAME character at the SAME scale and design, SIDE VIEW facing RIGHT (east), each fully inside its own cell with generous magenta margin, nothing touching the cell edges, feet of every pose on the same baseline. "
         "Row 1: pose 1-4 IDLE (a ready combat stance with small breathing and cloth motion differences so it loops). Row 2: pose 5-8 MOVE (a controlled advancing walk or run cycle in four distinct phases, no motion blur, no speed lines). "
         "Row 3: pose 9 ATTACK WINDUP (a coiled anticipation clearly telegraphing a strike), pose 10 ATTACK STRIKE (the strike fully extended, weapon or hands committed, NO slash trail or effects), pose 11 ATTACK RECOVER (following through, off-balance and open), pose 12 HIT REACTION (flinching backward). "
         "Row 4: pose 13 GUARD BRACE (a defensive braced stance), pose 14 CAST / ULTIMATE WINDUP (the signature power gathered, arms raised or weapon charged), pose 15 INTRO / REVEAL (a confident entrance pose, looking toward the viewer side), pose 16 DEFEAT (kneeling or collapsing, weapon lowered, dignified).")
CPOSES = ("Exactly 16 poses in a clean 4 columns by 4 rows grid, every pose the SAME creature at the SAME scale, SIDE VIEW facing RIGHT, each fully inside its own cell with generous magenta margin. "
          "Row 1: 4 IDLE poses (hover or stand, small differences so they loop). Row 2: 4 MOVE poses (a fast glide, leap or gallop cycle in four phases, no motion blur). "
          "Row 3: pose 9 ASSIST WINDUP (gathering, clearly telegraphing), pose 10 ASSIST STRIKE (its signature action fully committed, no effects), pose 11 RECOVER (open and exposed), pose 12 HIT REACTION. "
          "Row 4: pose 13 MERGE A (dissolving into streaming light), pose 14 MERGE B (almost gone, a bright mote), pose 15 REFORM A (condensing back out of light), pose 16 REFORM B (nearly complete, landing).")
FPOSES = ("Exactly 16 poses in a clean 4 columns by 4 rows grid, the fused FORM, every pose the same character and scale, SIDE VIEW facing RIGHT, each fully inside its own cell with generous magenta margin, same baseline. "
          "Row 1: pose 1-2 IDLE, pose 3-4 MOVE. Row 2: pose 5 ATTACK WINDUP, pose 6 ATTACK STRIKE (committed, no effects), pose 7 RECOVER (open, exposed), pose 8 HIT REACTION. "
          "Row 3: pose 9 SPECIAL WINDUP (wings or armour flared wide), pose 10 SPECIAL STRIKE (a dramatic committed charge or sweep, no effects), pose 11-12 SPECIAL FINISH (a held pose then a tired settle). "
          "Row 4: pose 13-14 MERGE (the companion streaming into the rival: first half then complete), pose 15-16 REFORM (the companion tearing back out: first half then complete).")
TPOSES = ("A transformation sequence sheet of exactly 8 poses in 4 columns by 2 rows, the same character in the same scale, SIDE VIEW facing right, each fully inside its own cell. Row 1: four frames of the first transformation, BASE FORM becoming FORM I (frame 1 base stance gathering, frame 2 armour or weapon splitting apart with light, frame 3 mid-change fully lit, frame 4 FORM I standing). "
          "Row 2: four frames of the second transformation, FORM I becoming FORM II (frame 5 FORM I braced, frame 6 power surging with the new elements appearing, frame 7 mid-change fully lit, frame 8 FORM II standing). No separate effects layers, just the character evolving.")
J = {}
for rid, r in RIVAL.items():
    cast = f"{r['name']}: {r['who']}. Palette: {r['pal']}. "
    J[f'{rid}_concept'] = (f"Character DESIGN REFERENCE SHEET for {cast}" + "Three full-body views side by side on one wide image, all in side view facing right at the same scale: " + r['base'] + ' ' + r['f1'] + ' ' + r['f2'] + f" Also, small and to the right of each form, the companion {r['comp']} Keep the face, build and identity recognisable across all three forms. " + STYLE, [STYLE_REF])
    for sfx, form in (('base', 'base'), ('f1', 'f1'), ('f2', 'f2')):
        J[f'{rid}_{sfx}'] = (f"A pose sheet for ONE rival character, {cast}Draw ONLY this form: {r[form]} Use the attached design reference sheet for identity, palette and form details. " + POSES + ' ' + STYLE, [f'{D}/{rid}_concept.png', STYLE_REF])
    J[f'{rid}_companion'] = (f"A pose sheet for the rival's COMPANION creature. {r['comp']} Palette: {r['pal']}. Use the attached design reference sheet. " + CPOSES + ' ' + STYLE, [f'{D}/{rid}_concept.png', STYLE_REF])
    J[f'{rid}_fusion'] = (f"A pose sheet for the rival {r['name']} in his or her FUSED form. {r['fuse']} Use the attached design reference sheet. " + FPOSES + ' ' + STYLE, [f'{D}/{rid}_concept.png', STYLE_REF])
    J[f'{rid}_transform'] = (f"{cast}Use the attached design reference sheet. " + TPOSES + ' ' + STYLE, [f'{D}/{rid}_concept.png', STYLE_REF])
    J[f'{rid}_portraits'] = (f"Three bust portraits for {cast}On one image in 3 columns, each portrait head and shoulders, three-quarter view, looking slightly toward the viewer, dramatic anime-game portrait lighting, hand-painted with crisp pixel-art-compatible detail: column 1 " + r['base'] + ' column 2 ' + r['f1'] + ' column 3 ' + r['f2'] + " Keep the face recognisably the same person in every column. Flat solid MAGENTA (#FF00FF) background, no text, no frame. NEVER use magenta, pink or violet on the character.", [f'{D}/{rid}_concept.png'])
    J[f'{rid}_keyart'] = (f"A dramatic hero-pose illustration (codex key art) of {cast}{r['f1']} Standing in a confident low-angle three-quarter pose with the companion at their side, painterly and cinematic, a rich atmospheric background of a ruined fractured arena in the character's palette. No text, no letters, no logo.", [f'{D}/{rid}_concept.png'])
    J[f'{rid}_backdrop'] = (f"A wide cinematic duel-entrance backdrop for the rival {r['name']}: an empty fractured arena platform at dusk in this palette ({r['pal']}), dramatic sky, drifting fragments, long shadows, atmospheric depth and open space in the lower centre for characters, painterly game background, absolutely no characters, no text, no UI.", [])
J['crests'] = ("Three heraldic rival CRESTS, medallion emblems on one wide image in 3 columns, each a distinct ornate round crest with metal rim, game-UI quality, hand-painted: column 1 VAELOR: a vertical longblade split in two over a gate arch, midnight steel and copper. column 2 ILYRA: a faceted mirror shard forming an eye, opal white and jade. column 3 DRAEVEN: a chained maul head over a broken bastion wall, rust brown and dark emerald. Flat solid MAGENTA (#FF00FF) background, no text, no letters. NEVER use magenta, pink or violet in the crests.", [])
PHASES = {'concept': [f'{r}_concept' for r in RIVAL], 'sheets': [f'{r}_{k}' for r in RIVAL for k in ('base', 'f1', 'f2', 'companion', 'fusion', 'transform')], 'extras': [f'{r}_{k}' for r in RIVAL for k in ('portraits', 'keyart', 'backdrop')] + ['crests']}
def run(n):
    pr, rf = J[n]; open(f'{D}/{n}-prompt.txt', 'w', encoding='utf-8').write(pr)
    if os.path.exists(f'{D}/{n}.png'): return n, 0, 'exists'
    cmd = ['python', 'scripts/gen-image.py', D, n]
    for r in rf: cmd += ['--img', r]
    for t in range(3):
        r = subprocess.run(cmd, capture_output=True, text=True, env=env)
        if r.returncode == 0: break
    return n, r.returncode, (r.stdout + r.stderr)[-160:]
if __name__ == '__main__':
    names = []
    for a in sys.argv[1:] or ['concept']: names += PHASES.get(a, [a])
    with cf.ThreadPoolExecutor(2) as ex:
        for res in ex.map(run, names): print(res, flush=True)
