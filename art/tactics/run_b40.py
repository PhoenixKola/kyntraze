"""B40 Fracture Tactics effect art (ImageGen). All on pure black so it plays as additive light. python art/tactics/run_b40.py [name...]; then process_b40.py."""
import subprocess, os, sys, concurrent.futures as cf
env = dict(os.environ); env['CODEX_BIN'] = r'C:\Program Files\WindowsApps\OpenAI.Codex_26.1111.2228.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
D = 'art/tactics'
BASE = " Premium anime JRPG visual effect, painted with crisp bright core and soft falloff, one single centred element filling about 85% of a square frame, PURE BLACK (#000000) background everywhere else, no characters, no text, no letters, no watermark, no frame, no border."
J = {
 'fx_cue_ring': "A thin circular timing ring seen straight on: one clean bright white ring with fine tapered blade-like ticks pointing inward at twelve positions and a faint outer shimmer; the middle is completely empty black. Neutral white and pale silver only (it will be tinted).",
 'fx_cue_target': "A circular target reticle ring seen straight on: an ornate gold double ring with four bold pointed notches at top, bottom, left and right, engraved look, glowing gold-white; the middle is completely empty black.",
 'fx_parry': "A violent sword-parry clash burst: a blinding white-gold impact point with sharp long cross-shaped glints, a thin broken shock ring and a spray of hot orange sparks flying outward.",
 'fx_barrier': "A defensive energy shield seen in three-quarter side view, curved and tall (taller than wide), made of interlocking hexagonal cyan-white crystal plates with a bright rim and a few light motes, semi-transparent feel with dark gaps between plates.",
 'fx_perfect': "A triumphant radiant starburst flare: eight tapered rays of unequal length, brilliant white centre fading to warm gold, tiny diamond sparkles around it.",
 'fx_warn': "A menacing danger warning sigil seen straight on from above: a circular red and crimson rune ring with jagged inward spikes and a broken inner triangle, glowing hot red; mostly open black in the middle.",
 'fx_shock': "A circular shockwave ring seen straight on: one turbulent white energy ring, thick and bright on its inner edge, feathered wisps trailing outward; empty black centre. Neutral white only (it will be tinted).",
 'fx_column': "A tall vertical pillar of rising energy, narrow (about one third of the width), bright white core with twisting ribbons and rising sparks, brightest at the base, fading out at the top. Neutral white and pale grey only (it will be tinted).",
 'fx_streak': "A horizontal energy beam streak spanning the full width: a razor bright white core line with layered flowing plasma ribbons around it, tapering at both ends, wide and short (about one quarter of the frame height). Neutral white only (it will be tinted).",
 'fx_speed': "Anime speed lines: many thin sharp white rays converging toward the centre from all edges, leaving a large empty black oval in the middle. Neutral white only. For this one element the rays reach the frame edges.",
 'hit_kai': "A precise martial-art impact burst in solar orange-gold with a thin silver-white crescent slicing through it: tight bright core, short clean angular shards, a few comet sparks.",
 'hit_ren': "A heavy crushing impact burst of crimson and ember orange pressure: thick jagged blast tongues, cracked glowing fragments, drifting hot ash flakes.",
 'hit_sora': "A crystalline impact: azure and ice-white faceted crystal shards exploding from a bright centre, with small four-point constellation stars joined by hairline light threads.",
 'hit_vex': "A dimensional rift tear impact: a diagonal jagged violet slash splitting space, black-violet void inside, magenta-white glowing edges, small mirror-like shards.",
 'fx_dust': "A ground impact dust and debris burst seen from the side: a low wide cloud of pale grey-teal dust spreading left and right with small stone fragments flying up, flat bottom edge.",
}
def run(n):
    pr = J[n] + BASE; open(f'{D}/{n}-prompt.txt', 'w', encoding='utf-8').write(pr)
    r = subprocess.run([sys.executable, 'scripts/gen-image.py', D, n], capture_output=True, text=True, env=env); return n, r.returncode, (r.stdout + r.stderr)[-160:]
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(3) as ex:
        for r in ex.map(run, sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]): print(r, flush=True)
