"""Target C8 branch scenes: one original wide effect illustration per Ascension branch, depicting its real mechanic (see src/b22/branches.ts)."""
import os, subprocess, sys
PAL = {'kai': 'warm gold and pale teal ki light', 'ren': 'crimson red and ember orange', 'sora': 'electric azure blue and white', 'vex': 'violet and silver-black rift light', 'astra': 'teal and molten gold gravity light'}
D = {
 'seismic_impact': ('kai', 'a central gold ki burst on cracked stone followed by two compact concentric quake shock rings rippling outward through the ground, small dark enemy silhouettes stumbling at the ring edges'),
 'pressure_wave': ('kai', 'a forward cone of pressured gold-teal force fanning out from the left side to the right, pushing several small dark enemy silhouettes away, slowed motion streaks behind them'),
 'prism_conductor': ('kai', 'a straight piercing gold light lance across the scene that strikes one enemy silhouette, from which thin prismatic teal arcs chain to two more nearby enemy silhouettes'),
 'burning_wake': ('kai', 'a straight piercing gold light lance across the scene leaving behind a long smouldering line of golden afterburn flame along the ground where it passed'),
 'starfall_bloom': ('kai', 'a large gold nova sphere burst at centre, with several enemy silhouettes marked by small gold sigils, each receiving a delayed small falling star burst at its own location'),
 'twin_nova': ('kai', 'two concentric expanding gold nova rings in the same place, an inner bright ring and a later wider outer ring, clearly two separate rings'),
 'relentless_chain': ('ren', 'a rapid close-range combo of crimson fist impact flashes chaining from one enemy silhouette to the next in a short zigzag line, each contact a sharp red burst'),
 'crimson_guardbreak': ('ren', 'one heavy slow crimson fist impact shattering a glowing hexagonal enemy shield into red shards, a stagger shockwave around the target'),
 'bloodline_relay': ('ren', 'a crimson meteor rush streak hitting one enemy silhouette then relaying red energy bolts to several nearby enemy silhouettes'),
 'meteor_collision': ('ren', 'a crimson meteor rush ending in one heavy collision crater with a large red-orange splash shockwave throwing enemy silhouettes back'),
 'red_comet_rain': ('ren', 'a central crimson slam impact with several smaller guided red comets curving down onto separate enemy silhouettes around it'),
 'crimson_crater': ('ren', 'one massive crimson crater in the ground with a lingering ring of glowing red fissures around its rim'),
 'needle_spiral': ('sora', 'a volley of slim azure needles flying in curved spiral paths that bend and home toward separate enemy silhouettes, each needle choosing a different target'),
 'stormline_array': ('sora', 'a tight set of five perfectly straight parallel azure bolt lanes shooting left to right, each bolt piercing through a short line of enemy silhouettes'),
 'piercing_meridian': ('sora', 'one long narrow azure beam in a perfectly straight line piercing through every enemy silhouette on its line'),
 'celestial_prism': ('sora', 'an azure beam hitting a central enemy, from which three thinner beams fan out to three marked enemy silhouettes'),
 'starfield_array': ('sora', 'many small azure orbs scattered across the area, several leaving small persistent glowing control nodes on the ground'),
 'celestial_collapse': ('sora', 'many small azure orbs converging inward into one enormous concentrated blue singularity blast at a single aimed point'),
 'reversal_guard': ('vex', 'a wide forgiving violet half-dome guard arc in front of a dark figure, an enemy strike bouncing off it, the attacker dazed with small stun stars'),
 'mirror_counter': ('vex', 'a narrow precise silver-violet mirror pane reflecting an incoming strike back as one sharp precise riposte slash line'),
 'shadow_riposte': ('vex', 'a short violet blink trail ending behind a marked enemy silhouette with a sharp violet cut across it'),
 'eclipse_shift': ('vex', 'a long evasive violet shift trail across the ground leaving a jagged damaging fracture line in the floor behind it'),
 'marked_detonation': ('vex', 'several enemy silhouettes with violet seal marks detonating in a chain, violet explosion links jumping between them'),
 'severance_judgment': ('vex', 'two empowered large violet seal marks focused on one big priority enemy silhouette, a vulnerability crack glowing on it'),
 'gravity_lens': ('astra', 'a teal-gold gravity compression field drawing enemy silhouettes inward, leaving a translucent lens-shaped slowing field on the ground'),
 'crushing_pressure': ('astra', 'a small tight teal-gold gravity field snapping shut with a heavy crushing impact on enemy silhouettes, strong stagger shock'),
 'binary_orbit': ('astra', 'golden orbit blades circling in a wide ring plus a second inner ring of two blades rotating the opposite direction'),
 'tidal_flare': ('astra', 'orbiting golden blades striking an enemy silhouette, each contact splashing teal-gold energy onto two enemies beside it'),
 'deep_well': ('astra', 'a deep long-lasting teal-gold gravity well vortex in the ground pulling enemy silhouettes toward its centre with strong inward streaks'),
 'shattering_collapse': ('astra', 'a teal-gold gravity well collapsing in a powerful burst with a short aftershock ring spreading out'),
}
TPL = """Original KYNTRAZE game ability illustration, detailed pixel-art style with crisp clusters, anime action-RPG VFX, wide landscape composition about 2.2 to 1.
Depict exactly this mechanic, seen from a slightly elevated three-quarter top-down view on a dark cracked stone arena floor: {desc}.
Palette: {pal} on a very dark near-black blue-grey ground with lots of clear dark negative space around the effect; enemies are small dark simple silhouettes, no detailed characters, no hero.
Dramatic directional light, readable at small size. No text, no letters, no numbers, no UI, no frame, no border, no logos."""
only = sys.argv[1:]
for k, (hero, desc) in D.items():
    if only and k not in only: continue
    if not only and os.path.exists(f'{k}.png'): continue
    open(f'{k}-prompt.txt', 'w').write(TPL.format(desc=desc, pal=PAL[hero]))
    subprocess.run([sys.executable, '../../../../scripts/gen-image.py', '.', k, '--img', f'../../../../public/art/b22/ic_{k}.png'])
