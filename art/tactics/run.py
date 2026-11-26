"""Fracture Tactics ImageGen: the Gloam Circuit battle stage, a drifting light overlay and the mode crest. Run: python art/tactics/run.py [name...]; process.py cuts them into public/art/tactics."""
import subprocess, os, concurrent.futures as cf
env = dict(os.environ); env['CODEX_BIN'] = r'C:\Program Files\WindowsApps\OpenAI.Codex_26.1111.2228.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
D = 'art/tactics'
J = {
 'gloam_bg': ("Painted 2D anime JRPG battle backdrop, 16:9 widescreen, SIDE VIEW with slight depth, for a premium turn-based game. An ancient dark-teal fracture-circuit hall: a wide empty stone-and-metal combat platform in the lower third with softly glowing teal and amber circuit lines inlaid in the floor, a few shallow steps and a worn ring sigil, behind it towering arched pillars and hanging banners fading into a misty deep-teal void with distant glowing circuit cities and faint fractured sky shards, volumetric warm amber light shafts from the upper left, cool teal rim light from the right, rich atmospheric depth in layers (dark foreground edge, lit mid platform, hazy far hall). The centre-left and centre-right of the platform must be clear and empty for characters to stand. NO characters, NO creatures, NO text, NO UI, NO watermark. Palette: deep teal, steel blue, warm amber and gold accents, near-black shadows.", ['public/art/menu/arena-gloam.webp']),
 'light_overlay': ("Soft atmospheric light overlay for a game scene on a PURE BLACK (#000000) background: several wide diagonal volumetric amber-gold light shafts from the upper left, a few drifting dust motes and tiny glowing teal embers, soft haze wisps, all additive-light style, smooth gradients, no hard shapes, no characters, no text, no watermark. Fills a 16:9 frame; the right half is mostly dark.", []),
 'icons': ("Eight HUD action icons for a turn-based game in a 4 by 2 grid, each a bold simple painted emblem inside a dark round medallion with a thin gold rim and a faint teal glow, reading clearly at 48 pixels, same style as the attached icon. 1 GUARD: a bold round shield with a light crack-free gold edge. 2 CHARGE: a glowing energy orb being gathered with small converging sparks. 3 TRANSFORM: a rising flame-wreathed figure silhouette in a burst of light. 4 REVERT: a circular arrow returning around a small figure. 5 CLAW: three diagonal claw slashes. 6 CRYSTAL BOLT: a single sharp crystal shard bolt flying right. 7 SHARD VOLLEY: three crystal shards fanning out. 8 QUAKE: a cracked ground ring with shards rising. Equal size, evenly spaced, dark violet-teal medallions with gold rims. PURE BLACK (#000000) background, no text, no letters, no watermark.", ['public/ui/icons/kai_surge.png']),
 'crest': ("Emblem for a game mode called FRACTURE TACTICS on a PURE BLACK (#000000) background, centred: a round heraldic crest made of a broken ring of gold and teal metal, with a bold sword and a stylised turn-order hourglass crossed behind a fractured crystal core at the centre, crisp thick shapes readable at 96 pixels, gold rim light, dark teal fills, no text, no letters, no watermark.", []),
}
def run(n):
    pr, rf = J[n]; open(f'{D}/{n}-prompt.txt', 'w', encoding='utf-8').write(pr)
    cmd = ['python', 'scripts/gen-image.py', D, n]
    for r in rf: cmd += ['--img', r]
    r = subprocess.run(cmd, capture_output=True, text=True, env=env); return n, r.returncode, (r.stdout + r.stderr)[-160:]
if __name__ == '__main__':
    import sys
    with cf.ThreadPoolExecutor(3) as ex:
        for r in ex.map(run, sys.argv[1:] or list(J)): print(r, flush=True)
