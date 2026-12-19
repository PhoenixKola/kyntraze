"""Prompts for the 16-pose enemy motion sheets (4x4 cells on magenta), one per enemy and view (east / south / north).
  python art/enemies/motion/make_prompts.py            -> art/enemies/motion/<kind>-<view>-prompt.txt
The character text is lifted from the original B07/B08 sheet prompts so the design stays the same; the old 8-cell sheet is passed as the identity reference."""
import os, re

R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
OUT = os.path.dirname(os.path.abspath(__file__))
SRC = {"pursuer": "art/enemies/source", "flanker": "art/enemies/source", "bruiser": "art/enemies/source", "ranged": "art/enemies/source",
       "aegis": "art/bosses/source", "cantor": "art/bosses/source"}
HOVER = {"ranged", "cantor"}

ACTION = {
    "pursuer": ("one clawed arm drawn back, body sinking into a crouch, core starting to glow", "fully coiled: claw raised high behind the head, back arched, core flaring bright, visor wide",
                "the claw-swipe at full extension, body lunged far forward", "follow-through: claw swept past the body, weight over the front foot, off balance"),
    "flanker": ("dropping onto the back foot, blades starting to draw back", "coiled low, both blades drawn far back, ribbon pulled tight, crimson seams flaring",
                "horizontal dash-slash at full stretch, both blades forward", "follow-through: blades crossed past the body, sliding to a stop, ribbon whipping forward"),
    "bruiser": ("fists lifting from the hips, torso leaning back, reactor core brightening", "both fists raised high overhead, body leaning far back, reactor core blazing with light leaking through every seam",
                "both fists slammed into the ground, impact dust and crimson cracks at the fists", "follow-through: fists still on the ground, shoulders heaving, hunched low"),
    "ranged": ("arms drawing together, the three shards starting to converge", "the three shards gathered into one bright crimson crystal between the hands, eye wide",
               "arms thrust forward, the crystal launched with a glow flash", "recoil: body tilted back, arms still extended, shards re-forming"),
    "aegis": ("lowering behind the plate, shoulder turning in", "braced low behind the plate, shoulder dug in, leaning back to charge, seams bright",
              "ramming forward at full stretch, plate thrust ahead like a battering ram", "follow-through: skidding, plate still forward, body low and heavy"),
    "cantor": ("arms rising, prongs starting to fan out, halo brightening", "arms raised and spread, prongs fanned out in front, halo flaring bright, eyes wide",
               "arms thrust forward, three glowing orbs flying out from the prongs", "recoil: leaning back, robe swirling, prongs drifting back to orbit"),
}

VIEW = {
    "east": "body FACING RIGHT (east), seen from the side at a slightly raised three-quarter top-down angle",
    "south": "FRONT VIEW: body FACING STRAIGHT TOWARD THE VIEWER, walking directly at the camera (down the screen), seen from the front and slightly above. Both shoulders equally visible and the body roughly symmetrical left-to-right; we see its face/visor and chest head-on, NOT turned to the side and NOT a three-quarter side view",
    "north": "REAR VIEW: body FACING AWAY from the viewer, walking straight away from the camera (up the screen), seen from behind and slightly above. We see ONLY its BACK: the back armour plates, the spine ridge, the back of the shoulders and the back of the helmet/hood. The face, visor/eyes and the glowing chest core are on the FAR side and must NOT be visible at all (at most a faint crimson glow leaking around the edges). Like a third-person game camera following behind the creature",
}


def character(kind):
    t = open(os.path.join(R, SRC[kind], f"{kind}-prompt.txt"), encoding="utf-8").read()
    m = re.search(r"CHARACTER: (.*?)\n", t)
    if m: return m.group(1).strip()
    line = next(l for l in t.splitlines() if l.startswith("ELITE"))
    return line.strip()


def prompt(kind, view):
    wa, wb, ra, rb = ACTION[kind]
    loco = ("a looping 8-frame hover-drift cycle: a smooth bob up and down over the 8 frames, sleeves/arms swaying, orbiting shards at a different position in every frame, hovering just above the ground line"
            if kind in HOVER else
            "a looping 8-frame walk cycle: contact (right foot forward), down, passing, up, contact (left foot forward), down, passing, up; arms and body swinging opposite the legs, the head bobbing")
    return f"""Original 2D game character sprite sheet for the action-survival game KYNTRAZE: FRACTURE RUSH. The FIRST reference image is THIS SAME CHARACTER's existing sprite sheet: keep its exact design, proportions, colours, armour shapes and pixel-art rendering; only the poses and the facing change. The SECOND reference image shows the hero's rendering style for outline weight. Clean dark 3-4 px outline, cel-shaded flat shading steps, crisp hard edges, no blur, no soft gradients, no painterly noise. NO orange or gold anywhere.

CHARACTER: {character(kind)}

VIEW: {VIEW[view]}. EVERY cell shows the character in this same facing; never turn it to another direction.

Layout: EXACTLY 16 cells on flat magenta (#ff00ff) in 4 rows of 4, evenly spaced with wide magenta gutters, one pose per cell, the same scale in every cell, feet (or hover point) on one common ground line near the bottom of each cell, nothing cropped, character fully inside its cell with generous margin. No text, no labels, no numbers, no grid lines, no ground shadows, no watermark. Square canvas.

ROWS 1 and 2 (cells 1-8): {loco}. Consecutive cells must differ only slightly, so they play as smooth animation.
ROW 3: cell 9 = ATTACK ANTICIPATION: {wa}. cell 10 = ATTACK WIND-UP PEAK: {wb}. cell 11 = ATTACK RELEASE: {ra}. cell 12 = FOLLOW-THROUGH: {rb}.
ROW 4: cell 13 = RECOVER: returning from the attack toward its normal stance. cell 14 = HURT (hit): recoiling hard, head snapped back, bright white-pink flash edge on the shell. cell 15 = STAGGER: still off balance from the hit, twisted, about to recover (no flash). cell 16 = READY IDLE: standing in its neutral ready stance, breathing, glow steady.
"""


if __name__ == "__main__":
    for k in ACTION:
        for v in VIEW:
            open(os.path.join(OUT, f"{k}-{v}-prompt.txt"), "w", encoding="utf-8").write(prompt(k, v))
    print("prompts", len(ACTION) * len(VIEW))
