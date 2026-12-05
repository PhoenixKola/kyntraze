"""B68 Celestial Bonds ImageGen jobs: ten growth pose sheets (5 companions x Stage II/III, 4x4: 12 combat poses + greeting/happy/rest/turn), two fusion-armour sheets, the sanctuary shrine and the Bond Art icons.
python art/fam/b68/gen_b68.py [name...]   (repo root; skips sheets that already exist)"""
import subprocess, os, sys, concurrent.futures as cf
env = dict(os.environ); env['CODEX_BIN'] = r'C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
D = 'art/fam/b68'; F = 'art/fam'
HEAD = ("A pose sheet for ONE companion creature in the same hand-painted premium 2D game style as the attached reference, crisp bold silhouettes and rim light. The attached image shows its STAGE I form (a small young beast): keep the SAME species identity, signature colours and materials, but this is its GROWN, more mature and more heroic form with clearly different anatomy and a bigger, more imposing silhouette, not just a scaled copy. "
        "Exactly 16 poses in a clean 4 columns by 4 rows grid, every pose the SAME creature at the SAME size and the same design, SIDE VIEW facing RIGHT, each fully inside its own cell with generous pure black margin, nothing touching the cell edges. "
        "Row 1: four IDLE poses (calm stance or hover, small breathing and sway differences so they loop). Row 2: four MOVE poses (a fast forward run, glide or flight cycle in four distinct phases, crisp shapes, NO motion blur and NO speed lines). "
        "Row 3: pose 9 ATTACK WINDUP (coiled back, gathering energy), pose 10 ATTACK STRIKE (lunging forward, fully extended), pose 11 ATTACK RECOVER (following through, settling), pose 12 HIT REACTION (flinching backward, eyes shut). "
        "Row 4: pose 13 GREETING (head raised and turned attentively toward the viewer side, a calm welcoming posture), pose 14 HAPPY (a joyful flourish, proud and pleased), pose 15 REST (settled or curled in calm sleep, eyes closed), pose 16 TURN (mid-turn, body rotating three-quarter from right-facing toward the viewer). "
        "PURE BLACK (#000000) background, no ground, no scenery, no cast shadow, absolutely no text, letters, numbers, grid lines, logo or watermark. Original design. ")
C = {
 'dragon': ("SOLAR DRAGON", "#a", "STAGE II 'Radiant Wyrm': an elongated sinuous long-bodied wyrm, defined swept horns, a row of solar fins along the spine and tail, slim articulated limbs, larger wings of fire-lit membrane, molten orange and gold scales with a cream belly and amber eyes. Palette: molten orange, gold, cream, a little red; NOT blue, NOT purple.",
            "STAGE III 'Crowned Solar Dragon': a regal long serpentine dragon with a segmented luminous solar crown of golden spikes around the head, majestic controlled wings and flowing fin ribbons, ornate gold plating over orange scales, a long tail ending in a blazing tuft, proud noble bearing. Palette: molten orange, gold, cream; NOT blue, NOT purple."),
 'fox': ("ASH FOX", "", "STAGE II 'Cinder Vulpine': a taller lean fox with longer limbs, a sharper narrower face, THREE distinct fiery tails each with its own flame shape, ember-lit fur, charcoal and burnt orange with pale ivory markings. Palette: charcoal black, bone ash, burnt orange, ember red; NOT blue.",
         "STAGE III 'Nine-Tail Sovereign': a feral noble large fox with NINE individually readable long tails fanned out behind it, each tail tipped with a different ember flame, a mane of glowing ember fur around the neck, a regal sharp face and a small crown-like ember mark on the brow. Palette: charcoal black, bone ash, burnt orange, ember red; NOT blue."),
 'phoenix': ("PHOENIX", "", "STAGE II 'Aurora Phoenix': a larger graceful bird with big articulated feathered wings, a long trailing train of aurora-coloured feathers with tiny four-pointed stars, a crested head, a luminous star core at the breast. Palette: cream pearl, pale rose, dusk violet, thin aqua-pink-gold prism edge light; NOT blue, NOT plain white, NOT red.",
             "STAGE III 'Celestial Dawn': a majestic phoenix with an unmistakable radiant crown of star-feathers on the head, grand wings with sweeping geometric star-feather arcs, an extremely long flowing train of constellation streamers, a bright star core. Palette: cream pearl, pale rose, dusk violet, prism gold; NOT blue, NOT plain white, NOT red."),
 'guardian': ("ABYSSAL GUARDIAN", "", "STAGE II 'Rift Sentinel': an armoured void drake-sentinel with articulated armour limbs, a larger body and an expanded spectral shell of floating dark shards around the shoulders, horned crested head with a pale lavender eye slit, spiked tail, pale lavender energy cracks across deep violet-black plating. Palette: near-black violet, deep purple, pale lavender; NOT blue, NOT pink, NOT red.",
              "STAGE III 'Abyssal Colossus': an imposing ancient colossus-like guardian with a huge ancient mask-like face holding a glowing core, asymmetric layered armour plates and one oversized shoulder bulwark, a heavy deliberate stance, spectral shard halo, pale lavender energy cracks. Palette: near-black violet, deep purple, pale lavender; NOT blue, NOT pink, NOT red."),
 'orvath': ("ORVATH, a celestial GRAVITY SERPENT (wingless, small crescent-horned head, calm teal eyes)", "", "STAGE II 'Orbit Leviathan': a longer sleeker serpent with defined side fins, crescent-shaped armour segments along the body, a long gravity coil body that loops through the air, silver-white scales with deep teal edge lines and antique gold crescent shards orbiting on rings. Palette: silver-white, deep teal, antique gold; NOT red.",
            "STAGE III 'Horizon Leviathan': a majestic ringed serpent leviathan with a large fractured gold halo behind the head, a crown of three gold crescent horns, dramatic coiling silhouette in a grand S-curve, silver-white and gold scales with teal glints, many orbiting crescent shards. Palette: silver-white, antique gold, teal; NOT red."),
}
REF = {'dragon': f'{F}/dragon.png', 'fox': f'{F}/fox.png', 'phoenix': f'{F}/phoenix.png', 'guardian': f'{F}/guardian.png', 'orvath': f'{F}/orvath_f1.png'}
J = {}
for cid, (name, _, s2, s3) in C.items():
    J[f'{cid}_s2'] = (HEAD + f"The creature: a companion {name}. " + s2, [REF[cid]])
    J[f'{cid}_s3'] = (HEAD + f"The creature: a companion {name}. " + s3, [REF[cid]])
FUSE = ("Companion-beast OVERDRIVE FUSION effect art for a premium anime action game, hand-painted 2D, razor-sharp shapes, bright luminous cores. {WHAT} "
        "FIVE rows by TWO columns on a pure black background, one item per cell, each fully inside its cell with generous black margin. Column 1 = a SPIRIT ARMOUR EMBLEM: the companion's mature beast reimagined as a symmetrical spectral armour and ornament that would hang behind a hero's back, front view, wide and ornate, translucent glowing, dark empty centre where the hero stands. Column 2 = a SPIRIT WRAP: the beast as a translucent glowing spirit coiled in a ring around an empty centre, front view. "
        "Rows top to bottom: ROW 1 solar dragon (molten orange, gold, cream), ROW 2 ash fox (charcoal, ember orange, ivory), ROW 3 phoenix (cream pearl, pale rose, prism gold), ROW 4 abyssal guardian (violet-black, deep purple, pale lavender), ROW 5 Orvath gravity serpent (silver-white, teal, gold crescents). PURE BLACK background, no text, letters, numbers, grid lines or watermark. Original design.")
J['fuse_s2'] = (FUSE.replace('{WHAT}', "STAGE II (awakened): moderately grand, an elegant spectral armour with wings, fins or tails extended as ornament."), [f'{F}/fuse.png'])
J['fuse_s3'] = (FUSE.replace('{WHAT}', "STAGE III (celestial): extremely grand and majestic, a huge crowned spectral beast-armour with layered halo rings, wide wings or tail fans and star motes, far larger and more elaborate than a simple aura."), [f'{F}/fuse.png'])
J['shrine'] = ("A single freestanding celestial companion shrine for a fantasy sanctuary garden, one object seen from a slightly elevated front angle: a round carved pale-stone dais with five low perches of different heights (one with a coiled-serpent rest, one a feather stand, one a fox bed, one a dragon ledge, one an armoured guardian plinth) arranged around a small glowing teal-gold bond crystal, soft glowing runes and a few floating crescent lights, emerald, soft gold and aqua palette. Premium anime action-RPG art, crisp line art with painterly detail, warm key light from the upper left. "
               "Isolated on a perfectly flat solid MAGENTA (#FF00FF) background with no shadows, no ground texture and no text.", [])
J['icons'] = ("Ten game ability icons for companion techniques, premium anime action-RPG UI style, bold readable symbols with a bright core and a thin ornate gold-edged round medallion frame, all identical in size on a clean 5 columns by 2 rows grid with wide gaps, pure BLACK (#000000) background, no text. "
              "Row 1 (five Stage II arts): 1 solar intercept (an orange fireball dashing straight at a target), 2 ember pounce (a fox paw print in flame), 3 dawn lance (a pearl-white light lance), 4 rift guard (a violet shield sigil), 5 gravity coil (a teal spiral pulling in crescents). "
              "Row 2 (five Stage III arts): 1 wyrm ring (a golden expanding ring of flame), 2 tail relay (three sequential ember darts), 3 star wing (two crossing star-feather arcs), 4 warden pulse (a violet shockwave burst), 5 horizon sweep (two golden crescent orbit arcs). Original design.", [])
MAG = lambda t: (t.replace('PURE BLACK (#000000) background', 'perfectly flat solid MAGENTA (#FF00FF) background').replace('generous pure black margin', 'generous magenta margin').replace('charcoal black', 'deep crimson').replace('near-black violet', 'deep indigo-violet').replace('near-black', 'deep indigo').replace('NOT blue.', 'NOT blue.')
    + " NEVER use black or near-black anywhere on the creature (the darkest tone is a deep saturated colour), because the background is magenta and the cut-out must be clean. Every eye is fully drawn, bright and complete, every wing is fully drawn with its whole membrane and feathers, nothing cropped or missing.")
for k in list(J):
    if k[:-3] in C: J[k] = (MAG(J[k][0]) + (" This guardian HAS two large articulated armoured wings of spectral shards clearly visible in every pose." if k.startswith('guardian') else ''), J[k][1])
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
    names = sys.argv[1:] or list(J)
    with cf.ThreadPoolExecutor(2) as ex:
        for res in ex.map(run, names): print(res, flush=True)
