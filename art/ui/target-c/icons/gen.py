"""Target C5: Kai's transformed HUD icons, one ImageGen sheet per form (4x2 medallions, black ground). python art/ui/target-c/icons/gen.py [f1 f2 f3]; cut.py makes public/ui/icons/kai{1,2,3}_*.png."""
import os, subprocess, sys, concurrent.futures as cf
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(D, '../../../..'))
BLK = ("NO human figures, NO faces, NO heads, NO hair, NO characters anywhere: pure symbolic emblems only (a hand or fist may appear only as a small simple shape). Equal size, evenly spaced, each medallion fully inside its grid cell. PURE BLACK (#000000) background, every medallion separated by generous pure-black margin, no ground, no scenery, "
       "no cast shadow, absolutely no text, letters, numbers, logo, watermark, keycaps or UI frame. Original design. Bold, simple, one clear focal shape per icon with a dark / mid / light value hierarchy so it reads at 40 pixels.")
STYLE = "Eight HUD ability icons in a 4 by 2 grid for an anime action-RPG, each a bold simple painted emblem inside a dark round medallion with a thin metallic rim, in the same family as the attached reference icons (painted, not flat clip-art). "
J = {
 'f1': (STYLE + "Form: FLAREBOUND, a martial artist wreathed in warm solar fire. Palette: deep ember-brown medallion ground, molten orange and amber flame, small white-gold hot cores, thin bronze rim; NOT blue, NOT purple. "
        "1 SCATTER BURST: a clenched fist punching forward releasing a fan of five small fireballs. 2 RISING FLARE: four tall fire pillars erupting in a row receding into depth. 3 SUNFALL CRUCIBLE: a small sun hovering over a glowing ring on the ground about to erupt. "
        "4 FLAREBOUND FORM: a swept upward flame crest shaped like a stylised fiery hairline crown. 5 SOLAR VORTEX: a rotating spiral solar sphere with a fist silhouette at its heart. 6 FLAME DRAGON OVERDRIVE: a coiled fire dragon head in profile wrapped around a fist. "
        "7 FLARE STEP: a single boot print of fire with speed streaks. 8 EMBER MARK: a small flame-shaped sigil. " + BLK, ['public/ui/kai-portrait-f1.png', 'public/ui/icons/ren2_q.png', 'public/ui/icons/sora2_e.png']),
 'f2': (STYLE + "Form: COMETHEART, a martial artist charged with golden comet lightning. Palette: deep navy-indigo medallion ground, electric gold and lemon-yellow lightning, white-hot comet cores, small cyan spark accents, thin gold rim; NOT orange fire, NOT purple. "
        "1 METEOR DRIVE: a fist driving diagonally down as a blazing golden meteor with a long tail. 2 DRAGONFANG RUSH: a lightning dragon's open-jawed head charging forward with a streak behind it. 3 COMETBREAKER CANNON: a huge round golden comet blast with a broad straight beam tail fired horizontally, shock rings around it. "
        "4 COMETHEART FORM: a jagged upswept lightning crest above a small four-point star. 5 THUNDERSTAR BREAKER: a star wrapped in crackling lightning bands. 6 THUNDER DRAGON OVERDRIVE: a lightning dragon head in profile with a golden mane of bolts. "
        "7 COMET STEP: a short golden streak with a small star head. 8 STAR MARK: a small four-point lightning star. " + BLK, ['public/ui/kai-portrait-f2.png', 'public/ui/icons/ren2_q.png', 'public/ui/icons/sora2_e.png']),
 'f3': (STYLE + "Form: STILLFIRE APEX, a calm transcendent martial artist of platinum silver and void-indigo. Palette: very dark blue-black ink medallion ground, the emblems mostly PLATINUM SILVER and cool steel-white with pale blue-lavender reflections, violet used ONLY as a thin dark accent, a few tiny white specular points, thin cool silver rim; NOT saturated purple, NOT gold, NOT orange. "
        "1 SILVER ECHO: two offset overlapping silver chevron-blade shapes, the rear one a hollow translucent afterimage, joined by one thin bright vertical seam. 2 SILVER RIFT: an original platinum cleft: a straight diagonal dark split in space with a wide bright silver energy stream pouring along it, crisp edges, two thin rolling filaments inside. "
        "3 INSTINCT REVERSAL: a sharp curved reversal arc with three thin afterimage incision slashes crossing behind it. 4 STILLFIRE APEX FORM: a calm swept-back silver flame crest with a small bright diamond at its base, serene and regal, symmetric. "
        "5 SINGULARITY PALM: an open palm holding a compressed silver-black void sphere with a thin bright accretion ring. 6 DRAGON MANTLE OVERDRIVE: a heraldic insignia of two swept-back silver dragon horn crests and paired curved dorsal ridge plates forming a mantle shape around an empty dark centre, no animal head, no creature. "
        "7 PERFECT EVASION: a thin silver crescent sidestep arc with three fading afterimage ticks and a small deflected spark. 8 PHANTOM STRIKES: two paired parallel silver incision cuts crossing diagonally. " + BLK, ['public/ui/kai-portrait-f3.png', 'public/ui/icons/ren2_q.png', 'public/ui/icons/sora2_e.png']),
}
def run(n):
    pr, refs = J[n]; open(os.path.join(D, f'{n}-prompt.txt'), 'w', encoding='utf-8').write(pr)
    cmd = [sys.executable, os.path.join(R, 'scripts/gen-image.py'), D, n]
    for r in refs: cmd += ['--img', os.path.join(R, r)]
    p = subprocess.run(cmd, capture_output=True, text=True); return n, p.returncode, (p.stdout + p.stderr)[-200:]
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(3) as ex:
        for r in ex.map(run, sys.argv[1:] or list(J)): print(r, flush=True)
