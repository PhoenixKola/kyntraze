/** Quests, secrets and milestones of the journey. */
import type { ZoneId, Talent } from '../core/types';

export interface Quest {
  id: string;
  name: string;
  zone: ZoneId;
  giver: string;
  blurb: string;
  goal: string;
  reward: { coins: number; item?: [string, number]; xp?: number };
  needs?: string;
  sets: string;
}
export const QUESTS: Quest[] = [
  {
    id: 'q_lost_bell',
    name: 'The Lost Dusk Bell',
    zone: 'haven',
    giver: 'Elder Maro',
    blurb: 'A shy Duskbell wandered off from the Academy garden.',
    goal: 'Find a Duskbell along the Haven’s edges and show it to Maro.',
    reward: { coins: 80, item: ['berry', 3] },
    sets: 'q_lost_bell_done',
  },
  {
    id: 'q_first_bond',
    name: 'A Bond Worth Keeping',
    zone: 'haven',
    giver: 'Healer Ysolde',
    blurb: 'The sanctuary healer wants proof that care outlasts the Seal.',
    goal: 'Raise any creature’s Bond to 20 and share a Bond Berry.',
    reward: { coins: 100, item: ['seal_great', 1] },
    sets: 'q_first_bond_done',
  },
  {
    id: 'q_berry_patch',
    name: 'Berries for the Sanctuary',
    zone: 'canopy',
    giver: 'Wren',
    blurb: 'The sanctuary is short of Bond Berries.',
    goal: 'Collect three Bond Berries from hidden patches in the Canopy.',
    reward: { coins: 120, item: ['berry', 4] },
    needs: 'starter_chosen',
    sets: 'q_berry_patch_done',
  },
  {
    id: 'q_glass_lantern',
    name: 'Lanterns of Ash Glass',
    zone: 'ashen',
    giver: 'Pell',
    blurb: 'Three beacon lanterns have gone dark across the reach.',
    goal: 'Relight the three beacons.',
    reward: { coins: 160, item: ['draught', 2] },
    needs: 'seal_canopy',
    sets: 'q_glass_lantern_done',
  },
  {
    id: 'q_ember_trail',
    name: 'The Ember Trail',
    zone: 'ashen',
    giver: 'Cole',
    blurb: 'A runaway Ashsprite leaves soot handprints across the reach.',
    goal: 'Follow the trail and bind the Ashsprite.',
    reward: { coins: 150, item: ['seal', 5] },
    needs: 'seal_canopy',
    sets: 'q_ember_trail_done',
  },
  {
    id: 'q_mirror_pages',
    name: 'Pages from the Mirror',
    zone: 'basin',
    giver: 'Sera',
    blurb: 'Pages of a Keeper’s journal float on the basin.',
    goal: 'Gather four pages from the shallows.',
    reward: { coins: 200, item: ['seed', 2] },
    needs: 'seal_ashen',
    sets: 'q_mirror_pages_done',
  },
  {
    id: 'q_still_water',
    name: 'Stillwater Healing',
    zone: 'basin',
    giver: 'Lio',
    blurb: 'A hurt Mistdrop floats alone near the pier.',
    goal: 'Heal it with a Tonic, then bring a Mistdrop to Lio.',
    reward: { coins: 180, item: ['nectar', 3] },
    needs: 'seal_ashen',
    sets: 'q_still_water_done',
  },
  {
    id: 'q_roc_feather',
    name: 'A Feather of the Roc',
    zone: 'spire',
    giver: 'Dara',
    blurb: 'Dara collects storm-struck feathers.',
    goal: 'Climb to three feather perches on the terraces.',
    reward: { coins: 220, item: ['seal_aff', 1] },
    needs: 'seal_basin',
    sets: 'q_roc_feather_done',
  },
  {
    id: 'q_sky_post',
    name: 'Mail at Altitude',
    zone: 'spire',
    giver: 'Kes',
    blurb: 'Kes has three parcels to deliver before the storm.',
    goal: 'Deliver the parcels to the three terrace posts.',
    reward: { coins: 200, item: ['tonic', 5] },
    needs: 'seal_basin',
    sets: 'q_sky_post_done',
  },
  {
    id: 'q_quarry_hum',
    name: 'The Quarry Hums',
    zone: 'quarry',
    giver: 'Hob',
    blurb: 'The crystal walls have started singing a single note.',
    goal: 'Strike four resonance crystals in order.',
    reward: { coins: 260, item: ['draught', 3] },
    needs: 'seal_spire',
    sets: 'q_quarry_hum_done',
  },
  {
    id: 'q_seam_thread',
    name: 'Threads for the Seam',
    zone: 'rift',
    giver: 'Lyre',
    blurb: 'Lyre needs three strands of dusk-silk to mend the seam.',
    goal: 'Collect dusk-silk in the Rift.',
    reward: { coins: 300, item: ['seed', 3] },
    needs: 'beat_titan',
    sets: 'q_seam_thread_done',
  },
  {
    id: 'q_keepers_oath',
    name: 'The Keeper’s Oath',
    zone: 'heart',
    giver: 'Elder Maro',
    blurb: 'After the finale, Maro asks what a Keeper protects.',
    goal: 'Return to Maro with a creature at Bond 75.',
    reward: { coins: 500, item: ['seal_great', 3] },
    needs: 'game_complete',
    sets: 'q_keepers_oath_done',
  },
];
export interface Secret {
  id: string;
  name: string;
  zone: ZoneId;
  hint: string;
  reward: { coins?: number; item?: [string, number]; text: string };
  needs?: Talent | 'lens';
}
export const SECRETS: Secret[] = [
  {
    id: 's_haven_well',
    name: 'The Whispering Well',
    zone: 'haven',
    hint: 'A stone well hums on moonless nights.',
    reward: { coins: 50, text: 'A coin pouch glints at the bottom.' },
  },
  {
    id: 's_haven_roof',
    name: 'Rooftop Garden',
    zone: 'haven',
    hint: 'Stairs behind the Academy end in nothing.',
    reward: { item: ['berry', 2], text: 'A tended garden: berries still ripe.' },
  },
  {
    id: 's_canopy_hollow',
    name: 'The Hollow Trunk',
    zone: 'canopy',
    hint: 'A breeze whistles through a closed trunk.',
    reward: { item: ['tonic', 3], text: 'A hollow stocked by a forgotten Keeper.' },
    needs: 'trailsight',
  },
  {
    id: 's_canopy_sky',
    name: 'Skylit Perch',
    zone: 'canopy',
    hint: 'A branch too high to reach on foot.',
    reward: { coins: 90, text: 'A nest of golden leaves.' },
    needs: 'glide',
  },
  {
    id: 's_ashen_vent',
    name: 'Cinder Vent',
    zone: 'ashen',
    hint: 'Heat shimmers over a cracked slab.',
    reward: { item: ['nectar', 3], text: 'Crystallised ember-honey.' },
    needs: 'fracture',
  },
  {
    id: 's_ashen_glass',
    name: 'Glass Gallery',
    zone: 'ashen',
    hint: 'Lens-shaped shards focus light on one spot.',
    reward: { coins: 140, text: 'Old tribute coins under the focus.' },
    needs: 'lens',
  },
  {
    id: 's_basin_sunk',
    name: 'Sunken Steps',
    zone: 'basin',
    hint: 'Stairs descend into the lake.',
    reward: { item: ['seal_great', 2], text: 'A drowned Keeper’s stash.' },
    needs: 'wade',
  },
  {
    id: 's_basin_fog',
    name: 'Fogged Islet',
    zone: 'basin',
    hint: 'An island hides in thick mist.',
    reward: { item: ['draught', 2], text: 'A shrine at the islet’s heart.' },
    needs: 'mistguide',
  },
  {
    id: 's_spire_gust',
    name: 'Gust Gallery',
    zone: 'spire',
    hint: 'A ledge past a roaring gap.',
    reward: { coins: 180, text: 'Messenger parcels long undelivered.' },
    needs: 'glide',
  },
  {
    id: 's_quarry_seam',
    name: 'Hidden Seam',
    zone: 'quarry',
    hint: 'A wall rings hollow.',
    reward: { item: ['seed', 2], text: 'A cache behind the stone.' },
    needs: 'fracture',
  },
  {
    id: 's_rift_lumen',
    name: 'Unlit Alcove',
    zone: 'rift',
    hint: 'Shadows pool in a perfectly circular alcove.',
    reward: { item: ['seal_aff', 2], text: 'A sealed offering catches the light.' },
    needs: 'lumen',
  },
  {
    id: 's_heart_echo',
    name: 'The First Echo',
    zone: 'heart',
    hint: 'A stair that appears only after dawn.',
    reward: { coins: 400, text: 'The first sigil, left by the Keepers who stitched the Fold.' },
    needs: 'lens',
  },
];
export interface Milestone {
  id: string;
  name: string;
  text: string;
  flag: string;
}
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
