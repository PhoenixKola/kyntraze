"""Target C6 Stillfire Dragon Incarnation: original concept sheets (two approaches) and the runtime component sheet. python art/fx/target-c/incarnation/gen.py [name...]"""
import os, subprocess, sys, concurrent.futures as cf
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../../..'))
REFS = [os.path.join(D, 'ref-kai-f3-turn.webp'), os.path.join(R, 'public/ui/kai-portrait-f3.png')]
BASE = ("Original KYNTRAZE action-RPG energy incarnation concept for the supplied hero KAI in his STILLFIRE APEX form (attached: his in-game pixel sprite turnaround south / east / north and his portrait). "
        "Keep Kai unchanged: face, silver swept hair, dark outfit, gloves, trousers, boots, proportions. The power is fused inside his own body: a living dragon force forming a close-fitting translucent SECOND SKIN that follows the contours of his limbs and torso, "
        "ink-blue translucent veil with a soft platinum inner edge and thin violet-blue refractions, his face, hands, chest and outfit stay readable. Small swept-back draconic crest ridges rooted at his temples and hair (no animal head, no mask, no antlers, no fox ears). "
        "Paired curved energy ridge plates grow from his shoulder blades into a tapered dorsal flow along the upper spine, and ONE short tapered energy streamer from the lower back. Narrow transparent talon edges follow his own fingertips. "
        "NO separate dragon, NO dragon head above him, NO coiled serpent, NO wings, NO extra creature or limbs, no fox features, no copied anime costume or marks. Strong dark face and clothes, controlled silhouette, beautiful at small top-down RPG scale. ")
COMP = ("Separate game VFX component sprites for the attached Approach B concept (Kai's Stillfire Apex dragon incarnation: glassy living blade-ridges), hand-painted 2D, crisp clean edges, readable at 40 to 120 pixels. "
        "Material: crystalline energy glass, deep ink-blue and indigo body with a bright platinum-white inner edge line along one side and thin violet-blue refractions, a few tiny white specular points; FULLY OPAQUE painted shapes (transparency is added in the engine), no glow haze. "
        "EIGHT items in a 4 by 2 grid, each centred in its cell, every item separated by generous FLAT PURE MAGENTA (#ff00ff) background, no magenta inside the items, no shadows, no ground, no text, no characters, no body parts: "
        "1 CREST BLADE: one swept-back curved horn-like crest blade, its thick ROOT at the bottom-left corner, sweeping up and back to a sharp tip at the top-right, slight S-curve. "
        "2 SHOULDER RIDGE: one long curved sickle-like ridge plate, thick ROOT at the LEFT end, curving up then back to a sharp tip at the right, with two small secondary spurs along its outer edge. "
        "3 SHORT RIDGE: a shorter, broader version of item 2 for the far shoulder, ROOT at the LEFT. "
        "4 BACK RIDGE PAIR: seen from behind, two mirrored curved blade ridges rising from a narrow central spine root at the bottom centre, sweeping up and outward like a V of blades, no wings. "
        "5 STREAMER: a long straight horizontal ribbon of glass light, thick ROOT at the LEFT tapering smoothly to a fine point at the right, two thin inner refraction lines along its length. "
        "6 TALON: three narrow curved translucent claw blades fanned together, ROOT at the LEFT, tips curving to the right. "
        "7 DORSAL FLOW: a short tapered vertical flame-like crystal flow, ROOT at the bottom, tip at the top. "
        "8 SCALE GLINT: a small diamond-shaped glass scale with a bright edge. ")
J = {
 'concept-a': (BASE + "APPROACH A - TIGHT LUMINOUS SCALE MANTLE: the second skin is a continuous fitted shell with a few flowing etched scale patches on the shoulders, back and forearms, crest and shoulder ridges are short and close to the body. "
               "Show a concept sheet: Kai standing in neutral pose seen from SOUTH (front), EAST (side, facing right) and NORTH (back), plus one striking pose and one flying pose, full body, consistent scale, on a plain dark slate background. Concept only, no text, no UI.", REFS),
 'concept-b': (BASE + "APPROACH B - GLASSY LIVING BLADE-RIDGES: the second skin is a thinner glass-like veil, the crest and shoulder ridges are longer crystalline blade ridges with refracted edges, the spine streamer is a long ribbon of glass light. "
               "Show a concept sheet: Kai standing in neutral pose seen from SOUTH (front), EAST (side, facing right) and NORTH (back), plus one striking pose and one flying pose, full body, consistent scale, on a plain dark slate background. Concept only, no text, no UI.", REFS),
 'parts': (COMP, [os.path.join(D, 'concept-b.webp')]),
}
def run(n):
    pr, refs = J[n]; open(os.path.join(D, f'{n}-prompt.txt'), 'w', encoding='utf-8').write(pr)
    cmd = [sys.executable, os.path.join(R, 'scripts/gen-image.py'), D, n] + [x for r in refs for x in ('--img', r)]
    p = subprocess.run(cmd, capture_output=True, text=True); return n, p.returncode, (p.stdout + p.stderr)[-160:]
if __name__ == '__main__':
    names = sys.argv[1:] or list(J)
    with cf.ThreadPoolExecutor(3) as ex:
        for r in ex.map(lambda n: run(n) if isinstance(J[n], tuple) else None, names): print(r, flush=True)
