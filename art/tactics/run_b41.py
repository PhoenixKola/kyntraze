"""B41 Fracture Tactics art (ImageGen): the Ashen, Aetherfall and Paradox side-view battlefields and the Halo Sigil states. python art/tactics/run_b41.py [name...]; then pack_foes.py."""
import subprocess, os, sys, concurrent.futures as cf
env = dict(os.environ); env['CODEX_BIN'] = r'C:\Program Files\WindowsApps\OpenAI.Codex_26.1111.2228.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
D = 'art/tactics'
STAGE = " Painted 2D anime JRPG battle backdrop, 16:9 widescreen, SIDE VIEW with slight depth, matching the attached reference battlefield's painting quality, camera height and composition: a wide empty combat platform across the lower third, the centre-left and centre-right of the platform clear and empty for characters to stand, rich layered depth (dark foreground edge, lit mid platform, hazy far distance). The platform is darker and calmer than the background accents so characters read clearly on it. NO characters, NO creatures, NO text, NO UI, NO watermark."
J = {
 'ashen_bg': ("The Ashen Expanse: a scorched volcanic fortress ruin, cracked basalt platform with faint ember seams, broken black pillars and chains, distant lava falls and a smoke-red sky with drifting ash. Palette: charcoal, ember orange, deep crimson, dim gold." + STAGE, ['art/tactics/gloam_bg.png', 'public/art/menu/arena-ashen.webp']),
 'aetherfall_bg': ("Aetherfall Citadel: a ruined celestial citadel above the clouds, pale marble and gold platform with sunken star inlays, shattered colonnades and floating masonry, a vast dawn sky with cloud sea and distant spires. Palette: ivory, muted gold, soft rose and sky blue, keeping the platform mid-dark." + STAGE, ['art/tactics/gloam_bg.png', 'public/art/menu/arena-aetherfall.webp']),
 'paradox_bg': ("The Paradox Dimension: an impossible folded hall, a dark glassy violet platform with cyan geometric lines, inverted staircases and fractured mirrored architecture curving into a starless violet void with floating clock-like rings. Palette: deep violet, indigo, cyan, magenta accents, near-black shadows." + STAGE, ['art/tactics/gloam_bg.png', 'public/art/menu/arena-paradox.webp']),
 'halo_sigil': ("A sprite sheet of one summoned battle object, a HALO SIGIL: a floating golden rune disc seen from the front with an inner star and a thin broken halo ring around it, crisp pixel-art-influenced anime style matching the attached golden enemy sprite. Exactly FOUR states in one horizontal row, evenly spaced, same size and centre height: 1 idle calm glow, 2 charging bright with the ring spinning open, 3 struck and cracked, 4 breaking apart into shards. Flat solid pure green (#00FF00) background everywhere, no green on the object, no text, no shadow, no watermark.", ['public/art/b22/halo_scribe.png']),
}
def run(n):
    pr, rf = J[n]; open(f'{D}/{n}-prompt.txt', 'w', encoding='utf-8').write(pr)
    cmd = [sys.executable, 'scripts/gen-image.py', D, n]
    for r in rf: cmd += ['--img', r]
    r = subprocess.run(cmd, capture_output=True, text=True, env=env); return n, r.returncode, (r.stdout + r.stderr)[-160:]
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(3) as ex:
        for r in ex.map(run, sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]): print(r, flush=True)
