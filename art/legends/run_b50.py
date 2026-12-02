"""B50 Fracture Legends art (ImageGen): The Fractured Paths. Five chapter maps, node icons, story scenes, nine boss splashes, four origin cards and the entry key art.
python art/legends/run_b50.py   then python art/legends/process_b44.py."""
import concurrent.futures as cf, os

from run_b44 import D, run as b44_run, J as B44_JOBS, foe, P_KAI, P_REN

TAIL = " No text, no letters, no numbers, no symbols that look like writing, no UI, no watermark, no logo."
WIDE = (" Premium anime card-game illustration, landscape 16:9: crisp line art, cel shading with rich painterly detail, cinematic lighting, one clear focal subject. "
        "Holographic projections made of light; any person is a faceless silhouette of light.")
MAP = (" A painted fantasy route-map backdrop seen from above at a slight angle, landscape 16:9, with distinct open areas and winding clear paths where a game could place nodes, "
       "a calm dim middle so overlaid icons and lines read clearly, richly detailed edges, no people, no characters.")
ICON = (" A single bold game icon centred in a SQUARE frame on a dark plain background with generous margins: glowing gold-rimmed emblem, crisp line art, cel shading, "
        "strong simple silhouette that reads at 64 pixels.")
BOSS = (" Premium anime boss-encounter splash art, landscape 16:9: the boss is huge, centred and menacing in a dramatic arena with cinematic rim light, a strong readable silhouette. "
        "The creature must match the attached reference sprite exactly in shape, armour, colours and proportions, repainted as a detailed illustration.")
ORIGIN = (" Premium anime character key art, landscape 4:3, the hero centred in a confident ready pose with safe margins, a dynamic realm backdrop behind, cel shading and rich painterly detail.")

J = {
    # chapter maps
    'ad_map_1': ("The Gloam Circuit: a dusk-teal network of relay towers, glowing cable roads and broken bridges over a dim valley, a tall lit tower far in the distance." + MAP + TAIL, []),
    'ad_map_2': ("The Ashen Reliquary: ember-lit ruined cloisters, a long winding stair of cracked stone and drifting ash, red furnace glow in the cracks, a distant reliquary spire." + MAP + TAIL, []),
    'ad_map_3': ("The Aetherfall Citadel: floating white-gold sky islands joined by glowing bridges and waterfalls of light, a vast citadel above the clouds, soft blue air." + MAP + TAIL, []),
    'ad_map_4': ("The Paradox Expanse: a violet starfield of drifting clockwork rings, impossible stairs and mirrored islands, constellations forming loose paths." + MAP + TAIL, []),
    'ad_map_5': ("The Seam: a luminous crack running across a black void, ribbons of gold and violet light crossing it, floating fragments of every realm around a final throne gate." + MAP + TAIL, []),
    # node icons
    'ad_icon_duel': ("Two crossed glowing blades over a small round shield." + ICON + TAIL, []),
    'ad_icon_elite': ("A horned crowned skull helm wreathed in ember flame." + ICON + TAIL, []),
    'ad_icon_boss': ("A great jagged crown split by a bright crack of light, with a menacing eye above." + ICON + TAIL, []),
    'ad_icon_shrine': ("A small stone shrine with a floating luminous card and two opposing offerings of light." + ICON + TAIL, []),
    'ad_icon_merchant': ("A brass-bound satchel spilling glowing coins and a floating card." + ICON + TAIL, []),
    'ad_icon_rest': ("A calm campfire of blue-gold light under a crescent moon." + ICON + TAIL, []),
    'ad_icon_reward': ("An ornate open chest overflowing with cards and rays of gold light." + ICON + TAIL, []),
    'ad_icon_unknown': ("A glowing question-mark shaped swirl of violet light inside a ring." + ICON + TAIL, []),
    # story scenes
    'ad_story_prologue': ("A vast dark projection arena built by the Nexus, thousands of floating holographic echoes of old duels hanging like constellations, a single lit path of cards leading to a distant seam of light." + WIDE + TAIL, []),
    'ad_story_1': ("A crowd of identical shield-bearing echoes marching in lockstep along a lit relay-tower road at dusk, one tall guardian silhouette waiting at the end." + WIDE + TAIL, []),
    'ad_story_2': ("An ember-lit reliquary hall with long rows of empty armour stands, a single stone tablet glowing with a violet oath, drifting ash like snow." + WIDE + TAIL, []),
    'ad_story_3': ("A sky citadel above the clouds, enormous white wings of light unfolding from a silent throne, tiny hero silhouettes on a glowing bridge." + WIDE + TAIL, []),
    'ad_story_4': ("A mirrored court of floating clock hands and broken glass planes, a crowned regent silhouette of rotating geometry, stars wheeling backward." + WIDE + TAIL, []),
    'ad_story_5': ("The seam torn open across the void like a glowing wound, a colossal throne of pale fragments beyond it, four small hero crests of gold, crimson, blue and violet rising to meet it." + WIDE + TAIL, []),
    'ad_story_end': ("The seam closing into a thin line of warm light, four hero crests burning steady above a calm restored dueling table, drifting golden sparks, a hopeful dawn." + WIDE + TAIL, []),
    'ad_story_defeat': ("A fading holographic dueling table, cards dissolving into drifting light motes, a lone path of light waiting to be walked again, melancholy but hopeful." + WIDE + TAIL, []),
    'ad_key': ("A grand illustrated route-map unrolled across a dark celestial table, five glowing realms along a winding golden path ending at a crack of violet light, tiny holographic cards drifting above." + WIDE + TAIL, []),
    # boss splashes (each uses the shipped reference sprite)
    'ad_boss_warden': ("The Fracture Warden, a massive armoured guardian, braced behind a wall of its own cracked bulwark in an ember-lit gloam arena, shield-plates of light orbiting it." + BOSS + TAIL, [foe('warden')]),
    'ad_boss_choir': ("The Hollow Choir, a vast chorus of hollow robed figures of light, singing in a ruined starlit cathedral, sound-rings spreading." + BOSS + TAIL, [foe('hollow_choir')]),
    'ad_boss_oathkeeper': ("The Oathkeeper, a solemn armoured judge holding a glowing violet oath tablet, chains of light waiting like drawn bows, in a violet hall of stone." + BOSS + TAIL, [foe('oathkeeper')]),
    'ad_boss_castellan': ("The Crownless Castellan, a colossal armoured lord commanding a rising wall of golden fortifications in a throne hall, battlements of light growing around it." + BOSS + TAIL, [foe('castellan')]),
    'ad_boss_seraph': ("The Null Seraph, a many-winged silent angel descending, rings of silence dimming every light beneath it, in a radiant white-gold sky." + BOSS + TAIL, [foe('seraph')]),
    'ad_boss_tyrant': ("The Mirror Tyrant, surrounded by shattered reflective panes each showing a copy of the heroes, in a glass palace." + BOSS + TAIL, [foe('mirror_tyrant')]),
    'ad_boss_regent': ("The Paradox Regent with shifting clock-like geometry, hands of a giant clock spinning around it, presiding over a starlit court." + BOSS + TAIL, [foe('regent')]),
    'ad_boss_chrono': ("The Chronophage devouring floating clock fragments, its jaws trailing broken hours, a hall of distorted time." + BOSS + TAIL, [foe('chronophage')]),
    'ad_boss_sovereign': ("The Sovereign of the Void rising over a shattered cosmic throne, an enormous form of dark crystal and pale light with a gaping crown of fragments." + BOSS + TAIL, [foe('sovereign')]),
    # origin cards
    'ad_origin_kai': ("Kai, the young fighter in the attached portrait (match face, spiky black hair, black jacket with white and gold trim, bandaged hands exactly), golden dragon light behind him on a dusk relay tower." + ORIGIN + TAIL, [P_KAI]),
    'ad_origin_ren': ("Ren, the red-haired fighter in the attached portrait (match face, hair, red and black costume and facial scar exactly), crimson fox flames behind him in an ember reliquary." + ORIGIN + TAIL, [P_REN]),
    'ad_origin_sora': ("Sora, the archer in the attached portrait (match face, hair and costume exactly), a blue phoenix of light behind her over a sky citadel." + ORIGIN + TAIL, ['art/legends/source/ref_sora0_portrait.png']),
    'ad_origin_vex': ("Vex, the figure in the attached portrait (match face, hair and costume exactly), a violet guardian shield of light behind them in a paradox starfield." + ORIGIN + TAIL, ['art/legends/source/ref_vex0_portrait.png']),
}

if __name__ == '__main__':
    B44_JOBS.update(J)
    names = [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]):
            print(r.result()[:2], flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
