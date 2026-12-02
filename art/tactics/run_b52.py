"""B52 Fracture Tactics menu crests (ImageGen): codex page emblems and camp counter emblems, same medallion style as the B43 menu crests. python art/tactics/run_b52.py; then process_b52.py."""
import subprocess, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from run_b43 import ICON, env, D

J = {
    'b52_crests': ("8 menu emblems in a 4 by 2 grid, in this order left to right, top to bottom: 1 two crossed training swords over a glowing open scroll (combat lessons); "
                   "2 a golden crown above four small coloured gems in a row (the keepers); 3 a horned monster skull with glowing violet eyes (bestiary); "
                   "4 a story book with a ribbon bookmark and a small star above it (story scenes); 5 a game controller crossed with a keyboard key (controls); "
                   "6 a steel chestplate in front of a small anvil (equipment shop); 7 a brass merchant's balance scale with crystal shards on one pan (sell); "
                   "8 a small camp fire with crossed logs and warm sparks (rest)." + ICON, [f'{D}/ui_crests.png', f'{D}/icons.png']),
}


def run(n):
    pr, rf = J[n]; open(f'{D}/{n}-prompt.txt', 'w', encoding='utf-8').write(pr)
    cmd = [sys.executable, 'scripts/gen-image.py', D, n]
    for r in rf: cmd += ['--img', r]
    r = subprocess.run(cmd, capture_output=True, text=True, env=env); return n, r.returncode, (r.stdout + r.stderr)[-300:]


if __name__ == '__main__':
    for n in sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]: print(run(n), flush=True)
