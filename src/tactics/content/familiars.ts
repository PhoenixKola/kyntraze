/** The Celestial Familiars in turns, and the Overdrive each transformed form unlocks. One assist after a damaging command, then one command of rest; Overdrive merges the beast for two commands. */
import type { Element } from '../core/types';
import { activeRegistry } from '../../characters/resolve';

export interface FamiliarRule {
  /** the Rush familiar whose art it wears */ art: 'dragon' | 'fox' | 'phoenix' | 'guardian' | 'orvath';
  name: string;
  hits: number /** total, in basic-attack coefficient */;
  coef: number;
  element: Element;
  breakPower: number;
  pick: 'primary' | 'weakest' | 'threat';
  text: string;
}
export const FAMILIARS: Record<string, FamiliarRule> = {
  kai: {
    art: 'dragon',
    name: 'Solar Wyrmling',
    hits: 1,
    coef: 0.45,
    element: 'solar',
    breakPower: 4,
    pick: 'primary',
    text: 'A burst of dragon breath on your target.',
  },
  ren: {
    art: 'fox',
    name: 'Ember Kit',
    hits: 3,
    coef: 0.36,
    element: 'physical',
    breakPower: 3,
    pick: 'weakest',
    text: 'Three darting cuts at the most wounded foe.',
  },
  sora: {
    art: 'phoenix',
    name: 'Dawn Fledgling',
    hits: 2,
    coef: 0.34,
    element: 'astral',
    breakPower: 6,
    pick: 'primary',
    text: 'Two precise feathers at your target.',
  },
  astra: {
    art: 'orvath',
    name: 'Leviathan Coil',
    hits: 2,
    coef: 0.32,
    element: 'void',
    breakPower: 8,
    pick: 'primary',
    text: 'Orvath coils over your target twice, leaving 1 Gravity Weight.',
  },
  vex: {
    art: 'guardian',
    name: 'Abyssal Warden',
    hits: 1,
    coef: 0.3,
    element: 'void',
    breakPower: 14,
    pick: 'threat',
    text: 'A void pulse that shakes the guard of a foe aiming at Vex.',
  },
};
/** the companion a recruit is bonded to: its Tactics familiar, else the companion the active registry declares */
export const familiarName = (id: string) => FAMILIARS[id]?.name ?? activeRegistry().get(id)?.companion?.name ?? '';
export interface OverdriveRule {
  name: string;
  text: string /** status laid on each foe an action hurts */;
  onHit?: string /** status the hero gains on activating */;
  onStart?: string;
  breakMul?: number;
  crit?: number /** share of damage dealt returned as HP */;
  leech?: number;
}
/** [hero][form id]; base (0) has none */
export const OVERDRIVE: Record<string, (OverdriveRule | null)[]> = {
  kai: [
    null,
    { name: 'Solar Overdrive', text: 'Your hits set foes Burning.', onHit: 'burn' },
    { name: 'Comet Overdrive', text: 'Your blows crack guards 60% harder.', breakMul: 1.6 },
    { name: 'Stillfire Overdrive', text: '+25% critical chance, and the next attack on Kai misses.', crit: 0.25, onStart: 'still_guard' },
  ],
  ren: [
    null,
    { name: 'Crimson Overdrive', text: 'Ren recovers 12% of the damage dealt.', leech: 0.12 },
    { name: 'Eclipse Overdrive', text: 'Every hit lays an Ash Brand.', onHit: 'brand' },
  ],
  sora: [
    null,
    { name: 'Azure Overdrive', text: 'Your hits leave foes Starbound and slowed.', onHit: 'prism' },
    { name: 'Eventide Overdrive', text: 'Every hit leaves a Star Trace.', onHit: 'trace' },
  ],
  vex: [
    null,
    { name: 'Rift Overdrive', text: 'Vex takes a Parry Halo: less damage and a riposte.', onStart: 'halo' },
    { name: 'Void Overdrive', text: 'Every hit leaves an Oath Mark.', onHit: 'oath' },
  ],
  astra: [
    null,
    { name: 'Horizon Overdrive', text: 'Your hits leave Gravity Weight.', onHit: 'weight' },
    {
      name: 'Infinite Horizon',
      text: 'Every hit leaves Gravity Weight, and Astra takes an Orbit of blades.',
      onHit: 'weight',
      onStart: 'orbit',
    },
  ],
};
