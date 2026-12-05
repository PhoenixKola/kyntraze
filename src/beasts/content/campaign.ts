/** Zones, wild encounter tables, authored opponents, quests, secrets and milestones for the Fracture Beasts story. Positions on the maps are attached by the world layer (world/areas). */
import type { Creature, Talent, ZoneId } from '../core/types';
import { SPECIES, SPECIES_BY_ID, learnset } from './species';
import { GUARDIAN_IDS } from './guardians';
import { hpAt } from '../core/stats';

export interface ZoneInfo { id: ZoneId; name: string; chapter: number; blurb: string; levels: [number, number]; mood: string; needs?: { flag: string; talent?: Talent; why: string } }
export const ZONE_INFO: ZoneInfo[] = [
  { id: 'haven', name: 'Keeper’s Haven', chapter: 1, blurb: 'A terraced village of lantern-lit stone where Keepers learn the old resonance craft.', levels: [2, 6], mood: 'warm' },
  { id: 'canopy', name: 'Verdant Canopy', chapter: 1, blurb: 'A cathedral of living branches. Light arrives in coins.', levels: [4, 9], mood: 'green' },
  { id: 'ashen', name: 'Ashen Reach', chapter: 2, blurb: 'Black glass plains and a hundred slow chimneys of old fire.', levels: [8, 13], mood: 'ember' },
  { id: 'basin', name: 'Tidemirror Basin', chapter: 3, blurb: 'A still lake that shows the sky more truthfully than the sky does.', levels: [11, 16], mood: 'blue' },
  { id: 'spire', name: 'Stormspire Terraces', chapter: 3, blurb: 'Stairways of cloud-cut stone, always a heartbeat from lightning.', levels: [14, 19], mood: 'storm' },
  { id: 'quarry', name: 'Gloam Quarry', chapter: 4, blurb: 'A crystal-veined pit where the Fracture first cracked the ground.', levels: [17, 22], mood: 'dim' },
  { id: 'rift', name: 'Umbral Rift', chapter: 4, blurb: 'A torn seam of night. Distance is a suggestion here.', levels: [20, 25], mood: 'violet' },
  { id: 'heart', name: 'Heart of the Fold', chapter: 5, blurb: 'Where every realm is stitched together, and where the stitching is failing.', levels: [24, 28], mood: 'dawn' },
];
export const ZONE_BY_ID: Record<ZoneId, ZoneInfo> = Object.fromEntries(ZONE_INFO.map(z => [z.id, z])) as Record<ZoneId, ZoneInfo>;
export interface WildEntry { species: string; weight: number; lmin: number; lmax: number }
const RW = { starter: 6, common: 10, uncommon: 3, rare: 2, legend: 0 } as const;
/** Wild tables come straight from each species' habitat so the dex hints, the encounters and the tests can never disagree. */
export function wildTable(zone: ZoneId): WildEntry[] {
  const [lo, hi] = ZONE_BY_ID[zone].levels;
  return SPECIES.filter(s => s.habitat.includes(zone)).map(s => { const late = s.rarity === 'uncommon'; return { species: s.id, weight: RW[s.rarity], lmin: late ? Math.min(hi, lo + 2) : lo, lmax: hi }; });
}

export interface OpponentTeam { species: string; level: number }
export interface Opponent {
  id: string; name: string; title: string; zone: ZoneId; kind: 'trainer' | 'guardian' | 'rival' | 'trial' | 'rematch' | 'duelist';
  team: OpponentTeam[]; skill: 1 | 2 | 3; coins: number; item?: [string, number]; requires?: string; sets: string; seal?: string; portrait: string; intro: string; win: string; lose: string;
}
const O = (id: string, name: string, title: string, zone: ZoneId, kind: Opponent['kind'], team: [string, number][], skill: 1 | 2 | 3, coins: number, sets: string, portrait: string, intro: string, win: string, extra: Partial<Opponent> = {}): Opponent =>
  ({ id, name, title, zone, kind, team: team.map(([species, level]) => ({ species, level })), skill, coins, sets, portrait, intro, win, lose: 'Rest, regroup, and try again. Every Keeper is beaten before they are good.', ...extra });
export const OPPONENTS: Opponent[] = [
  // Chapter 1: Haven and Canopy
  O('academy_moss', 'Moss Golem', 'Academy practice partner', 'haven', 'guardian', [['moss_golem', 4]], 1, 30, 'academy_done', 'moss_golem', 'The golem stands patient. "Show me how you choose."', 'The golem bows, shedding a few leaves. Lesson complete.'),
  O('haven_tamsin', 'Tamsin', 'Haven apprentice', 'haven', 'trainer', [['reedling', 4], ['shardmole', 4]], 1, 40, 'beat_tamsin', 'tamsin', 'First week at the Academy? Mine too! Let’s compare.', 'You read the wheel better than I do. I’ll study tonight.'),
  O('haven_oren', 'Oren', 'Gate keeper', 'haven', 'trainer', [['zephyrlet', 5], ['duskbell', 5]], 1, 50, 'beat_oren', 'oren', 'Nobody leaves the Haven without showing me they can come back.', 'Go on, then. Mind the Canopy light.'),
  O('rival_1', 'Mara Vell', 'Rival, first meeting', 'haven', 'rival', [['rival_starter_1', 5]], 1, 80, 'beat_rival_1', 'mara', 'Same teacher, same Haven, same road. Let’s see who is faster.', 'Hm. Lucky. I won’t be, next time.', { requires: 'starter_chosen' }),
  O('canopy_wren', 'Wren', 'Canopy forager', 'canopy', 'trainer', [['mossprig', 6], ['reedling', 6]], 1, 60, 'beat_wren', 'wren', 'You’re standing on my berry patch.', 'Fair. Take a few; they’re good for bonds.'),
  O('canopy_juno', 'Juno', 'Canopy climber', 'canopy', 'trainer', [['zephyrlet', 7], ['coilwing', 7]], 1, 70, 'beat_juno', 'juno', 'Wind and wire. Try keeping up.', 'You’re quick on the ground too.'),
  O('canopy_bede', 'Bede', 'Seal pilgrim', 'canopy', 'trainer', [['mossprig', 8], ['briarhart', 8]], 2, 90, 'beat_bede', 'bede', 'The Sentinel tests everyone. I came to see you do it.', 'It will test you harder than that. Go well.'),
  O('guardian_canopy', 'Briar Sentinel', 'Guardian of the Canopy Seal', 'canopy', 'guardian', [['reedling', 8], ['briar_sentinel', 10]], 2, 150, 'seal_canopy', 'briar_sentinel', 'Thorns remember. Prove you will not forget the forest.', 'The Canopy Seal glows in your hands. One realm answers you.', { seal: 'canopy' }),
  // Chapter 2: Ashen Reach
  O('ashen_cole', 'Cole', 'Ember-glass hauler', 'ashen', 'trainer', [['cinderling', 10], ['ashsprite', 10]], 1, 90, 'beat_cole', 'cole', 'Hot ground, short tempers.', 'You keep your cool. I could use that.'),
  O('ashen_ivi', 'Ivi', 'Chimney sweep', 'ashen', 'trainer', [['flintusk', 11], ['hearthmaw', 11]], 2, 110, 'beat_ivi', 'ivi', 'Soot and stone, that’s my team.', 'Bit of both on you now.'),
  O('ashen_pell', 'Pell', 'Beacon tender', 'ashen', 'trainer', [['ashsprite', 12], ['ember_warden', 12]], 2, 120, 'beat_pell', 'pell', 'The warden watches the beacons. I just keep it company.', 'The beacons are lit. Thank you.'),
  O('rival_2', 'Mara Vell', 'Rival, the road meets again', 'ashen', 'rival', [['rival_starter_1', 12], ['shardmole', 11]], 2, 160, 'beat_rival_2', 'mara', 'I trained. A lot. Don’t hold back.', 'Fine. But I’m learning faster than you.', { requires: 'seal_canopy' }),
  O('guardian_ashen', 'Cinder Colossus', 'Guardian of the Ashen Seal', 'ashen', 'guardian', [['ashsprite', 12], ['ember_warden', 13], ['cinder_colossus', 14]], 2, 220, 'seal_ashen', 'cinder_colossus', 'Fire does not forgive, but it does listen.', 'The Ashen Seal is warm against your palm. Two realms answer.', { seal: 'ashen' }),
  // Chapter 3: Basin and Spire
  O('basin_lio', 'Lio', 'Lake fisher', 'basin', 'trainer', [['dewfin', 14], ['mistdrop', 14]], 2, 140, 'beat_lio', 'lio', 'The water’s too still today. Something’s watching.', 'You swim well, Keeper.'),
  O('basin_sera', 'Sera', 'Mirror reader', 'basin', 'trainer', [['reedling', 15], ['rillguard', 15]], 2, 150, 'beat_sera', 'sera', 'Everything in the basin is true twice.', 'Both reflections agree: you’re good.'),
  O('basin_naru', 'Naru', 'Stilt walker', 'basin', 'trainer', [['mistdrop', 16], ['brine_leviathan', 15]], 2, 170, 'beat_naru', 'naru', 'The Leviathan lets me walk its back. Try it.', 'It likes you. That doesn’t happen.'),
  O('guardian_basin', 'Tide Oracle', 'Guardian of the Tide Seal', 'basin', 'guardian', [['rillguard', 15], ['veilray', 16], ['tide_oracle', 17]], 2, 260, 'seal_basin', 'tide_oracle', 'Ask your question, and I will answer in water.', 'The Tide Seal ripples. Three realms answer.', { seal: 'basin' }),
  O('spire_kes', 'Kes', 'Terrace messenger', 'spire', 'trainer', [['zephyrlet', 16], ['coilwing', 16]], 2, 150, 'beat_kes', 'kes', 'Fast news, faster feet.', 'Slowed me down. Rare.'),
  O('spire_dara', 'Dara', 'Lightning rod keeper', 'spire', 'trainer', [['voltwing', 17], ['nimbus_hawk', 17]], 2, 180, 'beat_dara', 'dara', 'Stand where I stand and you’ll learn to love static.', 'You learned it quicker than I did.'),
  O('rival_3', 'Mara Vell', 'Rival, atop the terraces', 'spire', 'rival', [['rival_starter_2', 18], ['aegis_hound', 18], ['stormsail', 17]], 3, 240, 'beat_rival_3', 'mara', 'This is where I stop losing.', 'No. No, that’s right. That’s how it should look.', { requires: 'seal_basin' }),
  O('guardian_spire', 'Tempest Roc', 'Guardian of the Storm Seal', 'spire', 'guardian', [['stormsail', 17], ['nimbus_hawk', 18], ['tempest_roc', 19]], 3, 300, 'seal_spire', 'tempest_roc', 'Meet the sky’s temper.', 'The Storm Seal crackles. All four realms answer.', { seal: 'spire' }),
  // Chapter 4: Quarry and Rift
  O('quarry_hob', 'Hob', 'Crystal cutter', 'quarry', 'trainer', [['flintusk', 18], ['geodeback', 19]], 2, 200, 'beat_hob', 'hob', 'Careful, the walls hum when you shout.', 'Steady hands. Good.'),
  O('quarry_ima', 'Ima', 'Lamp bearer', 'quarry', 'trainer', [['riftmite', 19], ['ashsprite', 19], ['shardmole', 19]], 2, 220, 'beat_ima', 'ima', 'Light first, courage after.', 'You keep your lamp lit. Respect.'),
  O('quarry_vesh', 'Vesh', 'Quarry warden', 'quarry', 'trainer', [['basaltusk', 20], ['nullmantis', 20]], 3, 250, 'beat_vesh', 'vesh', 'The Titan wants a word. First, me.', 'Go on down. Mind the crystal.'),
  O('guardian_quarry', 'Obsidian Titan', 'Guardian of the Gloam Quarry', 'quarry', 'guardian', [['geodeback', 20], ['basaltusk', 21], ['obsidian_titan', 22]], 3, 340, 'beat_titan', 'obsidian_titan', 'I remember when the stone cracked.', 'It lowers its great head. It remembers, and it shows you.'),
  O('rift_nox', 'Nox', 'Rift scout', 'rift', 'trainer', [['coilwing', 21], ['duskbell', 21]], 2, 230, 'beat_nox', 'nox', 'Don’t trust what stands still.', 'Moved when I blinked, huh.'),
  O('rift_lyre', 'Lyre', 'Seam mender', 'rift', 'trainer', [['nocturne_bloom', 22], ['nullmantis', 22]], 3, 270, 'beat_lyre', 'lyre', 'I keep it stitched. Barely.', 'You steady it. It likes that.'),
  O('rival_4', 'Mara Vell', 'Rival, at the Rift mouth', 'rift', 'rival', [['rival_starter_3', 23], ['aegis_hound', 22], ['stormsail', 22], ['shardmole', 21]], 3, 360, 'beat_rival_4', 'mara', 'I’m not racing you any more. I’m asking you to win.', 'Then go. I’ll be right behind you.', { requires: 'beat_titan' }),
  O('guardian_rift', 'Gloom Weaver', 'Guardian of the Umbral Rift', 'rift', 'guardian', [['nullmantis', 23], ['nocturne_bloom', 23], ['gloom_weaver', 25]], 3, 420, 'beat_weaver', 'gloom_weaver', 'The seam is thin. Do not pull.', 'The Weaver ties off a thread. The way to the Heart is open.'),
  // Chapter 5
  O('heart_avatar', 'Fracture Avatar', 'The unfinished', 'heart', 'guardian', [['fracture_avatar', 27]], 3, 600, 'beat_avatar', 'fracture_avatar', 'I was only ever a crack that wanted to be a door.', 'It stills, and its edges soften.', { requires: 'beat_weaver' }),
  O('heart_seraph', 'Fold Seraph', 'The mended seam', 'heart', 'guardian', [['fold_seraph', 29]], 3, 800, 'game_complete', 'fold_seraph', 'Now the stitch will hold. Show me it will hold.', 'The Fold settles. Dawn arrives in every realm at once.', { requires: 'beat_avatar' }),
  // Legendary trials (echoes)
  O('trial_solar', 'Solar Trial', 'Echo of the golden dragon', 'heart', 'trial', [['solar_wyrmling_echo', 26]], 3, 300, 'trial_solar', 'solar_wyrmling_echo', 'Strike once, precisely.', 'The echo settles beside you.', { requires: 'seal_spire' }),
  O('trial_mirage', 'Mirage Trial', 'Echo of the nine-tailed fox', 'ashen', 'trial', [['ember_kit_echo', 26]], 3, 300, 'trial_mirage', 'ember_kit_echo', 'Find me.', 'The echo laughs and joins you.', { requires: 'seal_ashen' }),
  O('trial_dawn', 'Dawn Trial', 'Echo of the dawn plume', 'spire', 'trial', [['dawn_fledgling_echo', 26]], 3, 300, 'trial_dawn', 'dawn_fledgling_echo', 'Sing it calm.', 'The echo’s song steadies the sky.', { requires: 'seal_spire' }),
  O('trial_warden', 'Warden Trial', 'Echo of the abyssal warden', 'rift', 'trial', [['abyssal_warden_echo', 26]], 3, 300, 'trial_warden', 'abyssal_warden_echo', 'Hold still. Hold the line.', 'The echo takes its place at your side.', { requires: 'beat_weaver' }),
  O('trial_weight', 'The Weight of the Heavens', 'Astra’s trial: Orvath, Celestial Leviathan Echo', 'quarry', 'trial', [['orvath_echo', 26]], 3, 300, 'trial_weight', 'astra', 'Everything has weight, Keeper. Show me you can bear it, and Orvath will bear with you.', 'The serpent settles beside you, and the air grows still.', { requires: 'seal_spire' }),
  // Rematches (postgame)
  O('rematch_tamsin', 'Tamsin', 'Rematch: Haven scholar', 'haven', 'rematch', [['thornweaver', 26], ['geodeback', 26], ['veilray', 25]], 3, 500, 'rematch_tamsin', 'tamsin', 'I studied. Let’s see if it shows.', 'Notes updated. Again soon.', { requires: 'game_complete' }),
  O('rematch_oren', 'Oren', 'Rematch: gate keeper', 'haven', 'rematch', [['voltwing', 26], ['nocturne_bloom', 26], ['solcrest', 27]], 3, 500, 'rematch_oren', 'oren', 'I trained my wind team. You’re my test.', 'Wind and dusk. Humbled.', { requires: 'game_complete' }),
  O('rematch_kes', 'Kes', 'Rematch: terrace messenger', 'spire', 'rematch', [['stormsail', 27], ['voltwing', 27], ['coilwing', 26]], 3, 520, 'rematch_kes', 'kes', 'Bet you can’t outrun me twice.', 'You did. Again.', { requires: 'game_complete' }),
  O('rematch_ima', 'Ima', 'Rematch: lamp bearer', 'quarry', 'rematch', [['nullmantis', 27], ['basaltusk', 27], ['pyreclaw', 26]], 3, 520, 'rematch_ima', 'ima', 'The lamp has grown brighter.', 'Brighter and braver. Thank you.', { requires: 'game_complete' }),
  O('rematch_naru', 'Naru', 'Rematch: stilt walker', 'basin', 'rematch', [['tidemantle', 27], ['veilray', 27], ['rillguard', 26]], 3, 520, 'rematch_naru', 'naru', 'The Leviathan sent me to ask.', 'It says well fought.', { requires: 'game_complete' }),
  O('rematch_mara', 'Mara Vell', 'Rematch: the rival, mended', 'heart', 'rematch', [['solcrest', 29], ['aegis_hound', 28], ['stormsail', 28], ['tidemantle', 28]], 3, 800, 'rematch_mara', 'mara', 'No holding back. We both asked for this.', 'Best fight of my life. Thank you.', { requires: 'game_complete' }),
];
export const OPPONENT_BY_ID: Record<string, Opponent> = Object.fromEntries(OPPONENTS.map(o => [o.id, o]));
/** The rival fields the three starters the player did NOT pick, in a fixed order, so the roster stays fair. */
export function resolveRivalSpecies(id: string, chosen: string): string {
  const m = /^rival_starter_(\d)$/.exec(id); if (!m) return id; const others = (['cinderling', 'dewfin', 'mossprig'] as const).filter(s => s !== chosen);
  const idx = Number(m[1]) - 1; const base = others[idx % others.length]; const stage = idx === 0 ? 1 : idx === 1 ? 2 : 2; const sp = SPECIES_BY_ID[base]; return stage === 2 && sp.to ? sp.to : base;
}
/** Build a battle-ready creature for an authored opponent. Guardian kits use their kit order; everyone else their natural top four. */
export function opponentCreature(o: Opponent, i: number, chosenStarter: string): Creature {
  const t = o.team[i]; const id = resolveRivalSpecies(t.species, chosenStarter); const sp = SPECIES_BY_ID[id];
  const all = [...new Set(learnset(id).filter(l => l.level <= t.level).map(l => l.move))]; const moves = GUARDIAN_IDS.has(id) ? all.slice(0, 4) : all.slice(-4);
  return { uid: `${o.id}:${i}`, species: id, nick: '', level: t.level, xp: 0, bond: 0, hp: hpAt(sp.base.hp, t.level), moves, known: all, fav: false, lock: false, caught: o.zone, evoReady: false, deferred: false };
}
export const OPPONENT_COUNT = OPPONENTS.length;

export interface Quest { id: string; name: string; zone: ZoneId; giver: string; blurb: string; goal: string; reward: { coins: number; item?: [string, number]; xp?: number }; needs?: string; sets: string }
export const QUESTS: Quest[] = [
  { id: 'q_lost_bell', name: 'The Lost Dusk Bell', zone: 'haven', giver: 'Elder Maro', blurb: 'A shy Duskbell wandered off from the Academy garden.', goal: 'Find a Duskbell along the Haven’s edges and show it to Maro.', reward: { coins: 80, item: ['berry', 3] }, sets: 'q_lost_bell_done' },
  { id: 'q_first_bond', name: 'A Bond Worth Keeping', zone: 'haven', giver: 'Healer Ysolde', blurb: 'The sanctuary healer wants proof that care outlasts the Seal.', goal: 'Raise any creature’s Bond to 20 and share a Bond Berry.', reward: { coins: 100, item: ['seal_great', 1] }, sets: 'q_first_bond_done' },
  { id: 'q_berry_patch', name: 'Berries for the Sanctuary', zone: 'canopy', giver: 'Wren', blurb: 'The sanctuary is short of Bond Berries.', goal: 'Collect three Bond Berries from hidden patches in the Canopy.', reward: { coins: 120, item: ['berry', 4] }, needs: 'starter_chosen', sets: 'q_berry_patch_done' },
  { id: 'q_glass_lantern', name: 'Lanterns of Ash Glass', zone: 'ashen', giver: 'Pell', blurb: 'Three beacon lanterns have gone dark across the reach.', goal: 'Relight the three beacons.', reward: { coins: 160, item: ['draught', 2] }, needs: 'seal_canopy', sets: 'q_glass_lantern_done' },
  { id: 'q_ember_trail', name: 'The Ember Trail', zone: 'ashen', giver: 'Cole', blurb: 'A runaway Ashsprite leaves soot handprints across the reach.', goal: 'Follow the trail and bind the Ashsprite.', reward: { coins: 150, item: ['seal', 5] }, needs: 'seal_canopy', sets: 'q_ember_trail_done' },
  { id: 'q_mirror_pages', name: 'Pages from the Mirror', zone: 'basin', giver: 'Sera', blurb: 'Pages of a Keeper’s journal float on the basin.', goal: 'Gather four pages from the shallows.', reward: { coins: 200, item: ['seed', 2] }, needs: 'seal_ashen', sets: 'q_mirror_pages_done' },
  { id: 'q_still_water', name: 'Stillwater Healing', zone: 'basin', giver: 'Lio', blurb: 'A hurt Mistdrop floats alone near the pier.', goal: 'Heal it with a Tonic, then bring a Mistdrop to Lio.', reward: { coins: 180, item: ['nectar', 3] }, needs: 'seal_ashen', sets: 'q_still_water_done' },
  { id: 'q_roc_feather', name: 'A Feather of the Roc', zone: 'spire', giver: 'Dara', blurb: 'Dara collects storm-struck feathers.', goal: 'Climb to three feather perches on the terraces.', reward: { coins: 220, item: ['seal_aff', 1] }, needs: 'seal_basin', sets: 'q_roc_feather_done' },
  { id: 'q_sky_post', name: 'Mail at Altitude', zone: 'spire', giver: 'Kes', blurb: 'Kes has three parcels to deliver before the storm.', goal: 'Deliver the parcels to the three terrace posts.', reward: { coins: 200, item: ['tonic', 5] }, needs: 'seal_basin', sets: 'q_sky_post_done' },
  { id: 'q_quarry_hum', name: 'The Quarry Hums', zone: 'quarry', giver: 'Hob', blurb: 'The crystal walls have started singing a single note.', goal: 'Strike four resonance crystals in order.', reward: { coins: 260, item: ['draught', 3] }, needs: 'seal_spire', sets: 'q_quarry_hum_done' },
  { id: 'q_seam_thread', name: 'Threads for the Seam', zone: 'rift', giver: 'Lyre', blurb: 'Lyre needs three strands of dusk-silk to mend the seam.', goal: 'Collect dusk-silk in the Rift.', reward: { coins: 300, item: ['seed', 3] }, needs: 'beat_titan', sets: 'q_seam_thread_done' },
  { id: 'q_keepers_oath', name: 'The Keeper’s Oath', zone: 'heart', giver: 'Elder Maro', blurb: 'After the finale, Maro asks what a Keeper protects.', goal: 'Return to Maro with a creature at Bond 75.', reward: { coins: 500, item: ['seal_great', 3] }, needs: 'game_complete', sets: 'q_keepers_oath_done' },
];
export interface Secret { id: string; name: string; zone: ZoneId; hint: string; reward: { coins?: number; item?: [string, number]; text: string }; needs?: Talent | 'lens' }
export const SECRETS: Secret[] = [
  { id: 's_haven_well', name: 'The Whispering Well', zone: 'haven', hint: 'A stone well hums on moonless nights.', reward: { coins: 50, text: 'A coin pouch glints at the bottom.' } },
  { id: 's_haven_roof', name: 'Rooftop Garden', zone: 'haven', hint: 'Stairs behind the Academy end in nothing.', reward: { item: ['berry', 2], text: 'A tended garden: berries still ripe.' } },
  { id: 's_canopy_hollow', name: 'The Hollow Trunk', zone: 'canopy', hint: 'A breeze whistles through a closed trunk.', reward: { item: ['tonic', 3], text: 'A hollow stocked by a forgotten Keeper.' }, needs: 'trailsight' },
  { id: 's_canopy_sky', name: 'Skylit Perch', zone: 'canopy', hint: 'A branch too high to reach on foot.', reward: { coins: 90, text: 'A nest of golden leaves.' }, needs: 'glide' },
  { id: 's_ashen_vent', name: 'Cinder Vent', zone: 'ashen', hint: 'Heat shimmers over a cracked slab.', reward: { item: ['nectar', 3], text: 'Crystallised ember-honey.' }, needs: 'fracture' },
  { id: 's_ashen_glass', name: 'Glass Gallery', zone: 'ashen', hint: 'Lens-shaped shards focus light on one spot.', reward: { coins: 140, text: 'Old tribute coins under the focus.' }, needs: 'lens' },
  { id: 's_basin_sunk', name: 'Sunken Steps', zone: 'basin', hint: 'Stairs descend into the lake.', reward: { item: ['seal_great', 2], text: 'A drowned Keeper’s stash.' }, needs: 'wade' },
  { id: 's_basin_fog', name: 'Fogged Islet', zone: 'basin', hint: 'An island hides in thick mist.', reward: { item: ['draught', 2], text: 'A shrine at the islet’s heart.' }, needs: 'mistguide' },
  { id: 's_spire_gust', name: 'Gust Gallery', zone: 'spire', hint: 'A ledge past a roaring gap.', reward: { coins: 180, text: 'Messenger parcels long undelivered.' }, needs: 'glide' },
  { id: 's_quarry_seam', name: 'Hidden Seam', zone: 'quarry', hint: 'A wall rings hollow.', reward: { item: ['seed', 2], text: 'A cache behind the stone.' }, needs: 'fracture' },
  { id: 's_rift_lumen', name: 'Unlit Alcove', zone: 'rift', hint: 'Shadows pool in a perfectly circular alcove.', reward: { item: ['seal_aff', 2], text: 'A sealed offering catches the light.' }, needs: 'lumen' },
  { id: 's_heart_echo', name: 'The First Echo', zone: 'heart', hint: 'A stair that appears only after dawn.', reward: { coins: 400, text: 'The first sigil, left by the Keepers who stitched the Fold.' }, needs: 'lens' },
];
export interface Milestone { id: string; name: string; text: string; flag: string }
export const MILESTONES: Milestone[] = [
  { id: 'm_start', name: 'Choose a Partner', text: 'Receive your first creature.', flag: 'starter_chosen' },
  { id: 'm_academy', name: 'Academy Graduate', text: 'Finish the Academy lesson.', flag: 'academy_done' },
  { id: 'm_first_bind', name: 'First Binding', text: 'Bind a wild creature.', flag: 'first_bind' },
  { id: 'm_seal1', name: 'Canopy Seal', text: 'Earn the first Realm Seal.', flag: 'seal_canopy' },
  { id: 'm_seal2', name: 'Ashen Seal', text: 'Earn the second Realm Seal.', flag: 'seal_ashen' },
  { id: 'm_seal3', name: 'Tide Seal', text: 'Earn the third Realm Seal.', flag: 'seal_basin' },
  { id: 'm_seal4', name: 'Storm Seal', text: 'Earn the fourth Realm Seal.', flag: 'seal_spire' },
  { id: 'm_titan', name: 'Remembered Stone', text: 'Learn the quarry’s memory.', flag: 'beat_titan' },
  { id: 'm_weaver', name: 'Seam Mended', text: 'Pass the Umbral Rift.', flag: 'beat_weaver' },
  { id: 'm_avatar', name: 'The Unfinished', text: 'Face the Fracture Avatar.', flag: 'beat_avatar' },
  { id: 'm_credits', name: 'Dawn in Every Realm', text: 'Complete the story.', flag: 'game_complete' },
  { id: 'm_evolve', name: 'Evolution', text: 'Evolve a creature.', flag: 'first_evolution' },
  { id: 'm_final_form', name: 'Final Form', text: 'Raise a creature to its third stage.', flag: 'first_stage3' },
  { id: 'm_echo', name: 'Echo Keeper', text: 'Win any legendary trial.', flag: 'first_echo' },
  { id: 'm_dex', name: 'Field Atlas', text: 'Record twenty species.', flag: 'dex_20' },
  { id: 'm_bond', name: 'Unbroken Bond', text: 'Reach Bond 100 with a creature.', flag: 'bond_max' },
];
export const STORY = {
  title: 'Fracture Beasts',
  chapters: [
    { n: 1, name: 'The Keeper’s Lantern', zones: ['haven', 'canopy'], text: 'You graduate into a world where realms are beginning to bleed into each other.' },
    { n: 2, name: 'Ash and Memory', zones: ['ashen'], text: 'The Ashen Reach burns with echoes of places that do not exist.' },
    { n: 3, name: 'Mirror and Storm', zones: ['basin', 'spire'], text: 'Two guardians, two seals, and the first hint of why the Fold is failing.' },
    { n: 4, name: 'Where the Stone Cracked', zones: ['quarry', 'rift'], text: 'The Fracture started here, and so did the reason.' },
    { n: 5, name: 'Heart of the Fold', zones: ['heart'], text: 'Four seals open the way. What waits is not an enemy but a wound.' },
  ],
};
