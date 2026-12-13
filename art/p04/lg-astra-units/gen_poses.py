"""P04 M4: authored pose sheets for the nine Astra Legends units (one painted render each before).
Each unit gets idle / wind-up / strike / recoil drawn by ImageGen from its own shipped render (ref_<unit>.png, stray grid fragments removed).
python art/p04/lg-astra-units/gen_poses.py [unit ...]   writes poses_<unit>.png + PROVENANCE.md entries"""
import os, subprocess, sys

D = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(D)))
UNITS = {
    'astra_squire': ('a young observatory apprentice in ivory robes with a brass orrery staff and tiny orbiting moons',
                     'lifting the orrery staff back over the shoulder, the little moons swinging out', 'swinging the staff forward in a wide arc, body leaning in, moons flung out ahead'),
    'astra_sentinel': ('a squat graphite stone guardian weighted by floating gold rings',
                       'rearing its heavy torso back, both stone fists drawn up, the gold rings tightening around it', 'slamming both fists forward and down with all its weight, the rings flaring outward'),
    'astra_surveyor': ('a slim scholar-scout with a long gilded telescope and a floating star-chart halo',
                       'raising the telescope to the eye, back foot planted, the star-chart halo brightening', 'leaning forward with the telescope aimed straight ahead like a spear, the halo spinning wide'),
    'astra_keeper': ('an elder robed warden holding a great ring-clock lantern',
                     'lifting the ring-clock lantern high overhead, robes swirling', 'thrusting the lantern forward at arm\'s length, leaning into it'),
    'astra_duelist': ('a nimble fencer with two gold crescent blades',
                      'coiled low with both crescent blades drawn back behind her', 'a deep forward lunge with both crescent blades slashing across in front of her'),
    'astra_adept': ('a hooded mage with floating stones orbiting her raised hands, teal glow',
                    'drawing both hands back to her chest, the floating stones pulled in close', 'thrusting both palms forward, the stones hurled ahead of her'),
    'astra_knight': ('a tall armoured knight in graphite plate with a huge gold anchor-shaped shield',
                     'shield braced, shoulder lowered, weight gathering on the back foot', 'driving the anchor shield forward in a full-body shield bash'),
    'astra_harbinger': ('a winged celestial herald in ivory and gold with a broken halo, a long golden horn and trailing star dust',
                        'wings raised high, drawing breath with the horn lifted', 'wings swept forward, blowing the golden horn straight ahead, star dust streaming'),
    'astra_colossus': ('a towering ancient construct built from stone rings with a glowing teal singularity core in its chest, its whole body including the head',
                       'one huge ring-built arm drawn far back, the chest core flaring', 'a great forward punch with that arm fully extended, torso twisted into it'),
}
STYLE = ('premium hand-painted 2D card-game art, rich lighting, crisp readable silhouette, warm ivory, antique gold, graphite and thin teal palette')


def prompt(unit):
    who, wind, strike = UNITS[unit]
    return (f"Four poses of the SAME character as the attached reference image: {who}. Keep the exact same design, costume, colours, "
            f"proportions and {STYLE}; only the pose changes. A clean 2 columns x 2 rows grid on flat solid magenta #ff00ff, one full-body figure "
            f"per cell, each figure fully inside its cell with generous margin on every side, the SAME size in every cell, three-quarter view "
            f"facing right, no text, no ground, no shadow, no effects outside the body. Cell 1 (top left): calm ready idle stance. "
            f"Cell 2 (top right): wind-up, {wind}. Cell 3 (bottom left): the attack, {strike}. "
            f"Cell 4 (bottom right): hit recoil, flinching backwards away from the right, guard broken.")


def run(unit):
    open(os.path.join(D, f'poses_{unit}-prompt.txt'), 'w', encoding='utf-8').write(prompt(unit))
    if os.path.exists(os.path.join(D, f'poses_{unit}.png')):
        return unit, 0, 'exists'
    cmd = ['python', os.path.join(ROOT, 'scripts', 'gen-image.py'), D, f'poses_{unit}', '--img', os.path.join(D, f'ref_{unit}.png')]
    for _ in range(3):
        r = subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT)
        if r.returncode == 0:
            break
    return unit, r.returncode, (r.stdout + r.stderr)[-160:]


if __name__ == '__main__':
    for u in sys.argv[1:] or list(UNITS):
        print(run(u), flush=True)
