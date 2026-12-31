/** What happens when both partners strike the same foe in one turn: their elements meet. The same table names the joint attack a full resonance bar allows. */
import type { Affinity, MoveAffinity, StatusId } from '../core/types';

export interface ComboDef {
  id: string;
  pair: [Affinity, Affinity];
  name: string;
  text: string;
  /** added to the second strike */ mul: number;
  inflict?: [StatusId, number];
  /** energy taken from the foe */ sap?: number;
  /** percent of max health both partners recover */ mend?: number;
  /** part of the second strike that also reaches the other foe */ splash?: number;
  /** extra stance damage */ poise?: number;
}
const C = (pair: [Affinity, Affinity], name: string, text: string, mul: number, more: Partial<ComboDef> = {}): ComboDef => ({
  id: [...pair].sort().join('_'),
  pair,
  name,
  text,
  mul,
  ...more,
});
export const COMBOS: ComboDef[] = [
  C(['flame', 'storm'], 'Wildfire', 'Wind carries the fire: part of the blow also reaches the other foe.', 0.1, { splash: 0.45 }),
  C(['tide', 'storm'], 'Conduction', 'Water carries the lightning: the foe is Snared.', 0.15, { inflict: ['snare', 3] }),
  C(['flame', 'tide'], 'Scalding Mist', 'Steam bursts out: the foe is Scorched.', 0.15, { inflict: ['scorch', 3] }),
  C(['flame', 'verdant'], 'Brushfire', 'Dry leaves catch: the foe is Scorched.', 0.2, { inflict: ['scorch', 3] }),
  C(['flame', 'stone'], 'Magma Burst', 'Molten rock cracks the stance twice as hard.', 0.1, { poise: 2 }),
  C(['flame', 'umbral'], 'Black Sun', 'A dark blaze leaves the foe Exposed.', 0.15, { inflict: ['exposed', 3] }),
  C(['verdant', 'tide'], 'Overgrowth', 'Roots drink deep: both partners recover health.', 0.1, { mend: 10 }),
  C(['verdant', 'stone'], 'Rootquake', 'Roots split the ground and crack the stance.', 0.1, { poise: 2 }),
  C(['verdant', 'storm'], 'Razor Leaves', 'Leaves on the gale also cut the other foe.', 0.1, { splash: 0.45 }),
  C(['verdant', 'umbral'], 'Creeping Rot', 'Dark spores drain 25 energy.', 0.15, { sap: 25 }),
  C(['stone', 'tide'], 'Mire', 'The ground turns to mud: the foe is Snared.', 0.15, { inflict: ['snare', 3] }),
  C(['stone', 'storm'], 'Sandblast', 'Flying grit leaves the foe Exposed.', 0.15, { inflict: ['exposed', 3] }),
  C(['stone', 'umbral'], 'Gravity Well', 'The dark pulls down: 25 energy is lost.', 0.15, { sap: 25 }),
  C(['tide', 'umbral'], 'Moonwell', 'The dark tide returns: both partners recover health.', 0.1, { mend: 10 }),
  C(['storm', 'umbral'], 'Null Thunder', 'The thunder swallows sound: the foe is Silenced.', 0.15, { inflict: ['silence', 2] }),
  ...(['flame', 'tide', 'verdant', 'stone', 'storm', 'umbral'] as const).map(a =>
    C(
      [a, a],
      { flame: 'Twin Blaze', tide: 'Twin Tide', verdant: 'Twin Bloom', stone: 'Twin Crag', storm: 'Twin Bolt', umbral: 'Twin Dusk' }[a],
      'The same element twice: the second strike hits much harder.',
      0.3,
    ),
  ),
];
export const FOLLOW_UP: ComboDef = {
  id: 'follow',
  pair: ['stone', 'stone'],
  name: 'Follow-up',
  text: 'Both partners struck the same foe. Two elements would do more.',
  mul: 0.08,
};
export const COMBO: Record<string, ComboDef> = Object.fromEntries([...COMBOS, FOLLOW_UP].map(c => [c.id, c]));
export const comboOf = (a: MoveAffinity, b: MoveAffinity): ComboDef =>
  a === 'neutral' || b === 'neutral' ? FOLLOW_UP : COMBO[[a, b].sort().join('_')];
