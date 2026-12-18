"""Stillfire incarnation, dragon look: painted wing and dragon-hood sprites (the tail stays procedural). python art/fx/target-c/dragon/gen.py [name...]"""
import os, subprocess, sys, concurrent.futures as cf
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../../..'))
KAI = os.path.join(D, '../incarnation/ref-kai-f3-turn.webp')
MAT = ("Material: spectral dragon energy, translucent luminous silver-white and pale ice-blue light like a spirit flame cloak, soft inner glow, bright glowing edges, "
       "a few flowing wisps, subtle violet-blue refractions in the shadows; premium hand-painted 2D game VFX art, elegant and beautiful, readable when scaled down to 60 pixels. "
       "Perfectly flat solid MAGENTA (#FF00FF) background everywhere else, no magenta inside the art, no ground, no shadow, no other objects, no person, absolutely no text or watermark. ")
HOOD = ("a dragon-head hood worn over a young hero's own head like a spirit helmet (the attached sprite is the hero, for scale and style only; do NOT draw him): "
        "a sleek dragon skull crest with two LARGE elegant horns sweeping back, brow ridges, swept finned ear frills, a crest of small spines; ")
J = {
 'wing': ("A single spectral DRAGON WING sprite. " + MAT +
          "A majestic bat-like dragon wing: a strong curved arm bone from the shoulder joint to a wrist with a small hooked claw, then four long gracefully CURVED finger bones fanning out, "
          "the membrane between them translucent with a soft gradient (brighter near the bones, fading at the edges), delicate energy veins, a graceful deeply scalloped trailing edge, "
          "the tips of the fingers trailing small flame wisps. The SHOULDER JOINT (wing root) is at the BOTTOM-LEFT CORNER of the image and the wing spreads up and to the right, filling the frame.", []),
 'tail-band': ("A seamless HORIZONTAL texture band for a spectral dragon tail, in exactly the same material and colours as the attached dragon wing. " + MAT +
               "A perfectly straight horizontal strip of CONSTANT height filling the full width of the image edge to edge, centred vertically, about one quarter of the image tall: "
               "overlapping translucent silver dragon scales along the middle, a brighter glowing upper and lower edge, delicate pale-blue energy veins running lengthwise, soft inner glow. "
               "No root, no tip, no spikes, no taper: it tiles left to right.", [os.path.join(R, 'public/art/fx/kai-inc/dragon-wing.webp')]),
 'hood-front': ("FRONT VIEW of " + HOOD + "two glowing pale-gold slit eyes on the brow, a short snout ridge pointing down the middle of the forehead. Symmetric. "
                "The hood covers only the top and sides of the head: the LOWER CENTRE IS AN EMPTY OPENING (flat magenta) where the wearer's face is, the bottom edge is open. " + MAT, [KAI]),
 'hood-side': ("SIDE VIEW facing RIGHT of " + HOOD + "the upper jaw and long snout extend forward to the RIGHT with a glowing pale-gold eye on the brow, the horns sweep back to the LEFT, frills at the back of the skull. "
               "The hood covers only the top of the head: below the brow and snout it is OPEN (flat magenta) where the wearer's face and head are, no lower jaw. " + MAT, [KAI]),
 'hood-back': ("BACK VIEW of " + HOOD + "seen from behind: the back of the skull crest with a ridge of spines down the middle, the two horns sweeping up and out, frills on both sides, no eyes, no face. "
               "Symmetric. The bottom edge is open. " + MAT, [KAI]),
}
def run(n):
    pr, refs = J[n]; open(os.path.join(D, f'{n}-prompt.txt'), 'w', encoding='utf-8').write(pr)
    cmd = [sys.executable, os.path.join(R, 'scripts/gen-image.py'), D, n] + [x for r in refs for x in ('--img', r)]
    r = subprocess.run(cmd, capture_output=True, text=True); return n, r.returncode, (r.stdout + r.stderr)[-200:]
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(4) as ex:
        for n, rc, out in ex.map(run, sys.argv[1:] or list(J)): print(n, 'ok' if rc == 0 else 'FAILED ' + out, flush=True)
