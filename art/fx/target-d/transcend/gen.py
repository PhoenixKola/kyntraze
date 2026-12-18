"""Stillfire Transcendence: painted material plates (stream band, filament band, space seam, two strike lenses, emblem). python art/fx/target-d/transcend/gen.py [name...]"""
import os, subprocess, sys, concurrent.futures as cf
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../../..'))
WING = os.path.join(R, 'public/art/fx/kai-inc/dragon-wing.webp')
MAT = ("Material: 'quiet supremacy' spatial energy, platinum silver light and deep ink-black void, crisp etched edges, translucent layered interior, subtle cold ice-blue refractions; "
       "premium hand-painted 2D game VFX art, original design, elegant, readable when scaled down. "
       "Perfectly flat solid MAGENTA (#FF00FF) background everywhere else, no magenta inside the art, no ground, no shadow, no characters, no animals, absolutely no text, letters or watermark. ")
J = {
 'stream': ("A seamless HORIZONTAL texture band for a beam of torn space. " + MAT +
            "A straight horizontal strip of CONSTANT height filling the full width edge to edge, centred vertically, about one third of the image tall: a dense platinum-black core of flowing void "
            "with long internal silver flow lines running lengthwise, two split BRAIDED silver edges along the top and bottom (twisted strands of light), thin cold-blue atmosphere just outside the edges. "
            "No ends, no taper: it tiles left to right.", [WING]),
 'filament': ("A seamless HORIZONTAL texture band of BRAIDED SILVER FILAMENTS. " + MAT +
              "Three or four thin glowing silver-white strands twisting around each other like a braided cord of light, with tiny sparks, in a straight horizontal strip about one eighth of the image tall, "
              "filling the full width edge to edge, centred vertically. No ends: it tiles left to right.", [WING]),
 'seam': ("A single TAPERED CRYSTALLINE SPACE SPLIT. " + MAT +
          "A long thin horizontal crack in reality, lying left to right across the full width, sharply tapered to needle points at both ends and widest in the middle: inside it a black void with a few faint stars, "
          "its rims faceted like broken glass catching platinum light, small crystalline shards flaking off the edges.", []),
 'lens1': ("TOP-DOWN VIEW of a circular PRESSURE LENS on the ground, a single centred disc filling the frame. " + MAT +
           "A ring of compressed space: a thick dark ink-black annulus with a translucent silver interior visible through it like layered glass, a crisp bright platinum outer boundary, "
           "fine radial etched light seams, the centre slightly darker and calm.", []),
 'lens2': ("TOP-DOWN VIEW of a circular SHATTERED PRESSURE STAR on the ground, a single centred shape filling the frame. " + MAT +
           "Different from a plain ring: twelve sharp crystalline spokes of platinum light radiating from a dark void centre, broken into angular facets, with a jagged outer boundary of black glass shards "
           "and thin silver cracks between the spokes; asymmetric and dramatic.", []),
 'emblem': ("A small ICON EMBLEM for a hidden ultimate technique called Transcendence. " + MAT +
            "Centred symmetric emblem on the magenta background: a single vertical crystalline incision of platinum light splitting a dark circular void, framed by two stylised silver dragon-wing arcs "
            "curving around it, crisp clean shapes readable at 24 pixels.", [WING]),
}
def run(n):
    pr, refs = J[n]; open(os.path.join(D, f'{n}-prompt.txt'), 'w', encoding='utf-8').write(pr)
    cmd = [sys.executable, os.path.join(R, 'scripts/gen-image.py'), D, n] + [x for r in refs for x in ('--img', r)]
    r = subprocess.run(cmd, capture_output=True, text=True); return n, r.returncode, (r.stdout + r.stderr)[-200:]
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(6) as ex:
        for n, rc, out in ex.map(run, sys.argv[1:] or list(J)): print(n, 'ok' if rc == 0 else 'FAILED ' + out, flush=True)
