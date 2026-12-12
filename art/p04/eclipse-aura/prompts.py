"""P04 owner fix: Ren Form II (Ashen Eclipse) Overdrive as a CONTOUR AURA around Ren, built exactly like Form I's Crimson fox (art/fx-b26: four-frame
pixel-art sheets on pure black, drawn with ADD blend, wrapped round the fighter by src/game/render/ashFx.ts) but in the Eclipse palette.
python art/p04/eclipse-aura/prompts.py [names]  -> writes <name>-prompt.txt and runs scripts/gen-image.py with the Form I sheet as the style reference."""
import os, subprocess, sys
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(D, '..', '..', '..'))
PRE = ("Pixel-art game VFX in the chunky crisp pixel style of the reference image (visible pixels, hard edges, limited palette, no smooth airbrush gradients, no painterly blur). "
       "PURE BLACK background (#000000) everywhere, no ground plane, no character, no text, no frame, no border, no watermark. Original design. Additive-blend friendly: glows are bright shapes on black. "
       "Theme: ASHEN ECLIPSE, a darker evolution of the reference's fox aura: the beast is a spectral CONTOUR of pale IVORY-WHITE ash rim light and BURNT ORANGE ember cracks over a dim charcoal-grey core, "
       "with drifting ash flakes and a few embers. Palette strictly: dim charcoal grey, ash grey, pale ivory, burnt orange, deep ember orange; NO crimson, NO bright red, no blue, no gold, no green. "
       "Sheet with exactly FOUR separate sprites in one row, evenly spaced, separated by wide black gaps (no sprite touching another or the sheet edge). ")
FOX = ("an original spectral ASHEN ECLIPSE NINE-TAILED FOX (kitsune-like energy beast, NOT a dragon, NOT a serpent, NOT copied from any existing artwork): pointed ears, narrow muzzle, "
       "glowing ember eyes, shaggy ash mane, large forepaws with claws, the body drawn mostly as a glowing ivory outline with ember cracks so it reads as an aura that a fighter stands inside")
SHEETS = {
 'eclipse_rest': f"Each is the WHOLE beast: {FOX}, seen from the SIDE facing RIGHT, standing tall and compact with its head raised high, chest forward, forepaws planted, and exactly NINE long ash-flame tails all rooted at its rump and fanning UP and to the LEFT behind it in a graceful fan, each tail a clearly separate readable curved silhouette with a bright tip. The silhouette is about as tall as it is wide. Four loop frames of a slow breathing sway.",
 'eclipse_stream': f"Each is the WHOLE beast: {FOX}, seen from the SIDE facing RIGHT in a low forward lean as if charging with a fighter, compact body, head forward, and exactly NINE ash-flame tails rooted at its rump streaming back to the LEFT, thin and long but no longer than the body, nine readable separate silhouettes with bright tips. Four loop frames with the tails flexing.",
 'eclipse_flare': f"Each is the WHOLE beast: {FOX}, seen from the FRONT facing the viewer, symmetrical, crouched with both large forepaws at the bottom corners and its face at the top centre, exactly NINE ash-flame tails fanning radially up and out behind it like a fan. The middle of the body is mostly dark so a fighter can stand in front of it. Four frames: tails gathered, snapping inward, opening, fully fanned.",
 'eclipse_back': f"Each is the WHOLE beast: {FOX}, seen from BEHIND (no face visible: two pointed ears, the back of the mane, the back and the rump), standing tall and symmetrical, exactly NINE ash-flame tails rooted at the rump fanning symmetrically up and out to both sides. The middle of the body is mostly dark so a fighter can stand in front of it. Four frames: tails gathered, swaying left, flared wide, swaying right.",
}
REF = os.path.join(ROOT, 'art', 'fx-b26', 'tails_rest.png')
for n in sys.argv[1:] or list(SHEETS):
    open(os.path.join(D, f'{n}-prompt.txt'), 'w', encoding='utf-8').write(PRE + SHEETS[n])
    r = subprocess.run(['python', os.path.join(ROOT, 'scripts', 'gen-image.py'), D, n, '--img', REF], capture_output=True, text=True, cwd=ROOT); print(n, r.returncode, (r.stdout + r.stderr)[-200:], flush=True)
