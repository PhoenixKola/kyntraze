"""Prompts for the 8-pose enemy death sheets (4x2 cells on magenta), one per enemy and view; the 16-pose motion sheet of the same view is the identity reference.
  python art/enemies/motion/make_death_prompts.py   -> art/enemies/motion/<kind>-<view>-death-prompt.txt"""
import os
from make_prompts import ACTION, OUT, VIEW, character

# how each body comes apart: (cells 2-4, cells 5-6, cells 7-8)
FALL = {
    "pursuer": ("crimson cracks race across the shell, knees buckling, claws dropping", "the core bursts with a crisp pink star flash and the shell splits into large crystal plates flying outward and down", "the plates lie in a low rubble pile"),
    "flanker": ("both blades fall from its hands, the body folds at the waist, crimson seams tearing open", "the slim body is cut into long sharp shards that spin apart, the ribbon torn loose", "thin shards and the ribbon lie flat on the ground"),
    "bruiser": ("the reactor core overloads, light leaking through every seam, the heavy body sinks to one knee", "the core ruptures, the chest blows open and massive armour slabs, fists and shoulders break away", "a wide heap of heavy armour slabs with a dead dark core"),
    "ranged": ("its floating shards lose their orbit and drop, the eye flickers, the body sags and tilts", "the body implodes toward the core and breaks into curved crystal petals", "crystal petals and dull shards lie scattered flat"),
    "aegis": ("the crystal shield shatters first, pieces falling, then cracks run over the body as it drops to a knee", "the armour bursts outward into thick plates and shield fragments", "a heap of broken shield crystal and armour plates"),
    "cantor": ("the halo snaps in two, prongs fall, the robe sags as the glow goes out", "the robe empties and tears into angular strips while the crystal head breaks apart", "torn robe strips and halo pieces lie flat on the ground"),
}


def prompt(kind, view):
    a, b, c = FALL[kind]
    return f"""Original 2D game character DEATH animation sprite sheet for the action-survival game KYNTRAZE: FRACTURE RUSH. The reference image is THIS SAME CHARACTER's motion sheet in the same facing: keep its exact design, proportions, colours, armour shapes, outline weight and pixel-art rendering. Clean dark 3-4 px outline, cel-shaded flat shading steps, crisp hard edges, no blur, no soft glow halos, no smoke clouds, no painterly noise. NO orange or gold anywhere.

CHARACTER: {character(kind)}

VIEW: {VIEW[view]}. Every cell keeps this same facing; never turn it to another direction.

Layout: EXACTLY 8 cells on flat magenta (#ff00ff) in 2 rows of 4, evenly spaced with wide magenta gutters, the same scale in every cell, everything standing or lying on one common ground line near the bottom of its row, nothing cropped, every piece fully inside its own cell with generous margin. No text, no labels, no numbers, no grid lines, no ground line, no ground shadows, no watermark. Landscape canvas.

The 8 cells are one continuous death, played once:
cell 1 = STRUCK: the whole body intact, recoiling off balance. cells 2, 3, 4: {a}; each cell clearly further gone than the last, the body still recognisable. cells 5, 6: {b}; cell 6 has the pieces lower and farther apart than cell 5. cells 7, 8: {c}; cell 8 is lower, smaller and darker than cell 7, with only two or three tiny crimson embers left. All debris is solid, outlined pieces of THIS character, not generic rocks.
"""


if __name__ == "__main__":
    for k in ACTION:
        for v in VIEW:
            open(os.path.join(OUT, f"{k}-{v}-death-prompt.txt"), "w", encoding="utf-8").write(prompt(k, v))
