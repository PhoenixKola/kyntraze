/** Named creatures that show themselves only to a keeper who reads their tracks. One lives in each wild realm; the first time it is met and beaten or bound it leaves a charm that nobody sells. */
import type { ZoneId } from '../core/types';
import type { BossDef } from './bosses';

export interface Hunt {
  id: string;
  zone: ZoneId;
  species: string;
  level: number;
  name: string;
  /** what people say about it */ tale: string;
  /** how it answers when it sees you */ nature: 'bold' | 'shy';
  /** flag that starts the talk about it */ needs: string;
  charm: string;
  coins: number;
}
export const HUNTS: Hunt[] = [
  {
    id: 'hunt_haven',
    zone: 'haven',
    species: 'geodeback',
    level: 10,
    name: 'Old Mossback',
    tale: 'It sleeps under the terraces and only the oldest Keepers have seen it move.',
    nature: 'bold',
    needs: 'seal_canopy',
    charm: 'ch_leaf',
    coins: 150,
  },
  {
    id: 'hunt_canopy',
    zone: 'canopy',
    species: 'thornweaver',
    level: 12,
    name: 'Longshadow',
    tale: 'Something moves between the trunks at noon, when nothing should have a shadow.',
    nature: 'shy',
    needs: 'seal_canopy',
    charm: 'ch_ribbon',
    coins: 180,
  },
  {
    id: 'hunt_ashen',
    zone: 'ashen',
    species: 'pyreclaw',
    level: 16,
    name: 'Cinder Widow',
    tale: 'She walks the black glass alone and has never lost a fight on it.',
    nature: 'bold',
    needs: 'seal_ashen',
    charm: 'ch_eye',
    coins: 240,
  },
  {
    id: 'hunt_basin',
    zone: 'basin',
    species: 'veilray',
    level: 19,
    name: 'The Pale Sail',
    tale: 'Fishers have followed it across the mirror for years. It always turns first.',
    nature: 'shy',
    needs: 'seal_basin',
    charm: 'ch_ribbon',
    coins: 300,
  },
  {
    id: 'hunt_spire',
    zone: 'spire',
    species: 'voltwing',
    level: 22,
    name: 'Twice-Struck',
    tale: 'Lightning found it two times and it went back for a third.',
    nature: 'bold',
    needs: 'seal_spire',
    charm: 'ch_eye',
    coins: 360,
  },
  {
    id: 'hunt_quarry',
    zone: 'quarry',
    species: 'basaltusk',
    level: 25,
    name: 'Avalanche',
    tale: 'The miners named it after the sound it makes when it is still far away.',
    nature: 'bold',
    needs: 'beat_titan',
    charm: 'ch_hammer',
    coins: 420,
  },
  {
    id: 'hunt_rift',
    zone: 'rift',
    species: 'nullmantis',
    level: 28,
    name: 'The Quiet Blade',
    tale: 'You will not hear it. If you do, stand very still.',
    nature: 'shy',
    needs: 'beat_weaver',
    charm: 'ch_hunger',
    coins: 500,
  },
];
export const HUNT_BY_ID: Record<string, Hunt> = Object.fromEntries(HUNTS.map(h => [h.id, h]));
export const huntOf = (z: ZoneId) => HUNTS.find(h => h.zone === z);
const b = (
  id: string,
  rule: string,
  a: [string, string, string[]],
  c: [string, string, string[], 2?],
  o: Partial<BossDef> = {},
): BossDef => ({
  id,
  rule,
  hp: 2.1,
  poise: 5,
  phases: [
    { below: 1, name: a[0], say: a[1], perks: a[2] },
    { below: 0.45, name: c[0], say: c[1], perks: c[2], ...(c[3] ? { acts: c[3] } : {}) },
  ],
  ...o,
});
/** They fight by the same laws as the guardians, on their own. */
export const HUNT_BOSSES: BossDef[] = [
  b(
    'hunt_haven',
    'Its shell halves all damage until its stance is broken.',
    ['Half Asleep', 'It opens one eye.', ['b_plates']],
    ['Wide Awake', 'It gets up. The ground shakes.', ['b_plates', 'b_rage']],
  ),
  b(
    'hunt_canopy',
    'You cannot see what it plans, and it snares whoever strikes it.',
    ['Between the Trunks', 'It is hard to follow.', ['b_veil']],
    ['No Way Out', 'Threads hang everywhere.', ['b_veil', 'b_thorns']],
  ),
  b(
    'hunt_ashen',
    'She gets faster and stronger the less health she has.',
    ['Slow Circle', 'She takes your measure.', []],
    ['Black Glass Dance', 'She stops holding back.', ['b_rage', 'b_haste']],
  ),
  b(
    'hunt_basin',
    'It raises a ward every turn until its stance is broken.',
    ['Drifting', 'The water carries it.', ['b_halo']],
    ['Under Full Sail', 'It turns to face you.', ['b_halo', 'b_regrow']],
  ),
  b(
    'hunt_spire',
    'When it climbs, prepare to dodge.',
    ['Circling', 'Sparks run along its wings.', ['b_soar']],
    ['The Third Bolt', 'Lightning strikes it and it laughs.', ['b_soar', 'b_haste']],
    { great: { move: 'gr_dive', every: 3, from: 2 } },
  ),
  b(
    'hunt_quarry',
    'Break it while it gathers and nothing falls on you.',
    ['Far Away', 'Stones begin to roll.', []],
    ['Very Close', 'The whole slope is moving.', ['b_rage']],
    { great: { move: 'gr_collapse', every: 3, from: 2 } },
  ),
  b(
    'hunt_rift',
    'It acts twice when it is hurt.',
    ['Silence', 'It waits for you to move.', ['b_veil']],
    ['Two Cuts', 'It moves before the sound does.', ['b_mirror'], 2],
    { hp: 2 },
  ),
];
