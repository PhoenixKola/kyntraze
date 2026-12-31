/** Everything that makes one creature different from another in battle: a passive for each family, a trait for each creature, the charm it holds, its bond, and the rules of bosses.
 *  A fighter only stores ids; the engine asks these records at fixed moments. */
import type { Fighter } from '../core/battleTypes';
import type { Affinity, MoveDef, StatusId } from '../core/types';

export interface HitView {
  me: Fighter;
  foe: Fighter;
  mv: MoveDef;
  mul: 'advantage' | 'resisted' | 'even';
  /** the attacker's partner still stands */ paired: boolean;
  /** the target's partner still stands */ covered: boolean;
}
export type Act =
  | { k: 'energy'; n: number; to?: 'self' | 'ally' | 'team' | 'foe' }
  | { k: 'heal'; pct: number; to?: 'self' | 'ally' | 'team' }
  | { k: 'ward'; pct: number; to?: 'self' | 'ally' | 'team' }
  | { k: 'inflict'; status: StatusId; dur: number; to: 'foe' | 'foes' | 'self'; chance?: number }
  | { k: 'cleanse' }
  | { k: 'res'; n: number };
export interface PerkDef {
  id: string;
  kind: 'family' | 'trait' | 'charm' | 'bond' | 'boss';
  name: string;
  text: string;
  /** on damage dealt and taken */ dealt?: (h: HitView) => number;
  taken?: (h: HitView) => number;
  /** on damage its partner takes */ shelter?: number;
  speed?: number;
  /** added to the chance of a critical hit */ crit?: number;
  /** added to energy each turn */ regen?: number;
  /** added to the cost of a technique */ cost?: number;
  poise?: number;
  /** added to stance damage dealt */ breaks?: number;
  /** on resonance gained */ res?: number;
  /** on health it restores */ care?: number;
  /** extra turns for states it causes */ linger?: number;
  /** states that never take hold */ immune?: StatusId[];
  enter?: Act[];
  turn?: Act[];
  /** after felling a foe */ felled?: Act[];
  /** after being struck */ struck?: Act[];
  /** after landing a strike */ landed?: Act[];
  /** once a battle, when it falls below a third of its health */ rally?: Act[];
  /** boss: hides what it is about to do */ veil?: true;
}
const P = (kind: PerkDef['kind'], id: string, name: string, text: string, o: Partial<PerkDef>): PerkDef => ({ id, kind, name, text, ...o });
const has = (f: Fighter, s: StatusId) => (f.st[s] ?? 0) > 0;
const low = (f: Fighter, part: number) => f.hp / f.max.hp < part;

const FAMILY: PerkDef[] = [
  P('family', 'cinderling', 'Kindling', 'Its strikes are 20% stronger on the turn it comes in and the one after.', {
    dealt: h => (h.me.since <= 1 ? 1.2 : 1),
  }),
  P('family', 'dewfin', 'Broad Shore', 'Its partner takes 12% less damage while it stands.', { shelter: 0.88 }),
  P('family', 'mossprig', 'Green Heart', 'Restores 4% health to its partner every turn.', { turn: [{ k: 'heal', pct: 4, to: 'ally' }] }),
  P('family', 'shardmole', 'Shard Hide', 'Takes 15% less damage from strikes.', { taken: h => (h.mv.cat === 'phys' ? 0.85 : 1) }),
  P('family', 'flintusk', 'Momentum', 'Hits 7% harder for every turn it stays in, up to 28%.', {
    dealt: h => 1 + Math.min(4, h.me.since) * 0.07,
  }),
  P('family', 'zephyrlet', 'Tailwind Wings', '8% faster, and its partner gains 15 energy when it comes in.', {
    speed: 1.08,
    enter: [{ k: 'energy', n: 15, to: 'ally' }],
  }),
  P('family', 'coilwing', 'Live Coil', 'Whoever strikes it may be Snared (25%).', {
    struck: [{ k: 'inflict', status: 'snare', dur: 2, to: 'foe', chance: 25 }],
  }),
  P('family', 'mistdrop', 'Gentle Rain', 'Everything it heals is healed by 30% more.', { care: 1.3 }),
  P('family', 'reedling', 'Patient Hunter', 'Hits Snared or Dazed foes 20% harder.', {
    dealt: h => (has(h.foe, 'snare') || has(h.foe, 'daze') ? 1.2 : 1),
  }),
  P('family', 'ashsprite', 'Ember Feast', 'Hits Scorched foes 20% harder.', { dealt: h => (has(h.foe, 'scorch') ? 1.2 : 1) }),
  P('family', 'riftmite', 'Hollow Hunger', 'Every technique that lands takes 6 energy from the foe.', {
    landed: [{ k: 'energy', n: -6, to: 'foe' }],
  }),
  P('family', 'duskbell', 'Long Night', 'States it causes last one turn longer.', { linger: 1 }),
  P('family', 'shardbrood', 'Many Small Feet', 'Hits 12% harder while its partner stands, and gains 8 energy when struck.', {
    dealt: h => (h.paired ? 1.12 : 1),
    struck: [{ k: 'energy', n: 8 }],
  }),
  P('family', 'pulsemender', 'Steady Pulse', 'Restores 3% health to the whole team every turn.', {
    turn: [{ k: 'heal', pct: 3, to: 'team' }],
  }),
  P('family', 'cindermortar', 'Long Range', 'Hits 18% harder when the foe’s partner stands behind it.', {
    dealt: h => (h.covered ? 1.18 : 1),
  }),
  P('family', 'riftburrow', 'Under the Floor', 'Two more stance damage with every strike that lands.', { breaks: 2 }),
  P('family', 'chainwarden', 'Gatekeeper', 'Whoever strikes it loses 6 energy.', { struck: [{ k: 'energy', n: -6, to: 'foe' }] }),
  P('family', 'nullherald', 'Hush', 'Never Silenced, and takes 12 energy from a foe when it comes in.', {
    immune: ['silence'],
    enter: [{ k: 'energy', n: -12, to: 'foe' }],
  }),
  P('family', 'solar_wyrmling_echo', 'Solar Crown', 'Super effective techniques hit 12% harder.', {
    dealt: h => (h.mul === 'advantage' ? 1.12 : 1),
  }),
  P('family', 'ember_kit_echo', 'Nine Lights', 'Critical hits are three times as likely.', { crit: 0.1 }),
  P('family', 'dawn_fledgling_echo', 'Morning Choir', 'The whole team gains 4 more energy every turn.', {
    turn: [{ k: 'energy', n: 4, to: 'team' }],
  }),
  P('family', 'abyssal_warden_echo', 'Warden’s Oath', 'Its partner takes 18% less damage while it stands.', { shelter: 0.82 }),
  P('family', 'orvath_echo', 'Event Horizon', 'Both foes are Snared when it comes in.', {
    enter: [{ k: 'inflict', status: 'snare', dur: 2, to: 'foes' }],
  }),
];
export const TRAITS: PerkDef[] = [
  P('trait', 'bold', 'Bold', 'Hits 12% harder below half health.', { dealt: h => (low(h.me, 0.5) ? 1.12 : 1) }),
  P('trait', 'calm', 'Calm', 'Regains 3 more energy every turn.', { regen: 3 }),
  P('trait', 'stubborn', 'Stubborn', 'One more point of stance.', { poise: 1 }),
  P('trait', 'swift', 'Light-footed', '7% faster.', { speed: 1.07 }),
  P('trait', 'fierce', 'Fierce', 'Deals and takes 7% more damage.', { dealt: () => 1.07, taken: () => 1.07 }),
  P('trait', 'wary', 'Wary', 'Takes 7% less damage and deals 4% less.', { taken: () => 0.93, dealt: () => 0.96 }),
  P('trait', 'keen', 'Keen-eyed', 'Critical hits are twice as likely.', { crit: 0.05 }),
  P('trait', 'loyal', 'Loyal', 'Hits 6% harder while its partner stands.', { dealt: h => (h.paired ? 1.06 : 1) }),
  P('trait', 'lone', 'Lone Wolf', 'Hits 14% harder while it fights alone.', { dealt: h => (h.paired ? 1 : 1.14) }),
  P('trait', 'kind', 'Kind', 'Everything it heals is healed by 15% more.', { care: 1.15 }),
  P('trait', 'spirited', 'Spirited', 'Fills the resonance bar 15% faster.', { res: 1.15 }),
  P('trait', 'hardy', 'Hardy', 'Scorch never takes hold.', { immune: ['scorch'] }),
  P('trait', 'surefoot', 'Sure-footed', 'Snare never takes hold.', { immune: ['snare'] }),
  P('trait', 'vengeful', 'Vengeful', 'Gains 8 energy whenever it is struck.', { struck: [{ k: 'energy', n: 8 }] }),
];
export interface CharmDef extends PerkDef {
  price: number;
  /** only found, never sold */ found?: string;
}
const K = (id: string, name: string, text: string, price: number, o: Partial<PerkDef>, found?: string): CharmDef => ({
  ...P('charm', id, name, text, o),
  price,
  ...(found ? { found } : {}),
});
export const CHARMS: CharmDef[] = [
  K('ch_ember', 'Ember Bead', 'Flame techniques hit 12% harder.', 260, { dealt: h => (h.mv.aff === 'flame' ? 1.12 : 1) }),
  K('ch_shell', 'Tide Shell', 'Tide techniques hit 12% harder.', 260, { dealt: h => (h.mv.aff === 'tide' ? 1.12 : 1) }),
  K('ch_seedling', 'Green Knot', 'Verdant techniques hit 12% harder.', 260, { dealt: h => (h.mv.aff === 'verdant' ? 1.12 : 1) }),
  K('ch_flint', 'Flint Tooth', 'Stone techniques hit 12% harder.', 260, { dealt: h => (h.mv.aff === 'stone' ? 1.12 : 1) }),
  K('ch_feather', 'Storm Feather', 'Storm techniques hit 12% harder.', 260, { dealt: h => (h.mv.aff === 'storm' ? 1.12 : 1) }),
  K('ch_bell', 'Dusk Bell', 'Umbral techniques hit 12% harder.', 260, { dealt: h => (h.mv.aff === 'umbral' ? 1.12 : 1) }),
  K('ch_leaf', 'Resting Leaf', 'Restores 4% health every turn.', 320, { turn: [{ k: 'heal', pct: 4 }] }),
  K('ch_anchor', 'Iron Collar', 'Two more points of stance.', 320, { poise: 2 }),
  K('ch_hammer', 'Breaker’s Ring', 'Techniques that land damage the stance by one more.', 420, { breaks: 1 }),
  K('ch_guard', 'First Light', 'Raises a ward of 15% whenever it comes in.', 380, { enter: [{ k: 'ward', pct: 15 }] }),
  K('ch_spring', 'Coiled Spring', '10% faster.', 380, { speed: 1.1 }),
  K('ch_tuning', 'Tuning Fork', 'Fills the resonance bar 25% faster.', 420, { res: 1.25 }),
  K('ch_ribbon', 'Last Ribbon', 'Once a battle, below a third of its health: heals 25%.', 0, { rally: [{ k: 'heal', pct: 25 }] }, 'hunt'),
  K('ch_eye', 'Hunter’s Eye', 'Critical hits are three times as likely.', 0, { crit: 0.1 }, 'hunt'),
  K(
    'ch_crown',
    'Guardian’s Crest',
    'Super effective techniques hit 12% harder.',
    0,
    { dealt: h => (h.mul === 'advantage' ? 1.12 : 1) },
    'boss',
  ),
  K(
    'ch_hunger',
    'Hungry Fang',
    'Recovers 12% health and 20 energy after felling a foe.',
    0,
    {
      felled: [
        { k: 'heal', pct: 12 },
        { k: 'energy', n: 20 },
      ],
    },
    'boss',
  ),
];
const BOND: PerkDef[] = [
  P('bond', 'bond1', 'In Step', 'Begins every battle with 15 more energy.', {}),
  P('bond', 'bond2', 'One Breath', 'Fills the resonance bar 20% faster and has one more point of stance.', { res: 1.2, poise: 1 }),
  P('bond', 'bond3', 'Holds On', 'Outlasts one felling blow in every battle.', {}),
];
const BOSS: PerkDef[] = [
  P('boss', 'b_regrow', 'Deep Roots', 'Regrows 5% health every turn until its stance is broken.', { turn: [{ k: 'heal', pct: 5 }] }),
  P('boss', 'b_plates', 'Black Plates', 'Takes half damage until its stance is broken.', { taken: h => (h.foe.broken ? 1 : 0.5) }),
  P('boss', 'b_soar', 'High Above', 'While it gathers for a dive it takes 60% less damage.', { taken: h => (h.foe.charging ? 0.4 : 1) }),
  P('boss', 'b_veil', 'Veiled', 'You cannot see what it is about to do.', { veil: true }),
  P('boss', 'b_halo', 'Halo', 'Raises a ward of 6% every turn until its stance is broken.', { turn: [{ k: 'ward', pct: 6 }] }),
  P('boss', 'b_rage', 'Burning Fury', 'Hits 15% harder.', { dealt: () => 1.15 }),
  P('boss', 'b_haste', 'Eye of the Storm', '30% faster.', { speed: 1.3 }),
  P('boss', 'b_drain', 'Tightening Threads', 'Every technique that lands takes 12 energy.', {
    landed: [{ k: 'energy', n: -12, to: 'foe' }],
  }),
  P('boss', 'b_thorns', 'Bramble Wall', 'Whoever strikes it may be Snared (40%).', {
    struck: [{ k: 'inflict', status: 'snare', dur: 2, to: 'foe', chance: 40 }],
  }),
  P('boss', 'b_scale', 'Shifting Scales', 'Changes its element every other turn.', {}),
  P('boss', 'b_mirror', 'Second Self', 'Acts twice each turn.', {}),
];
export const PERKS: PerkDef[] = [...FAMILY, ...TRAITS, ...CHARMS, ...BOND, ...BOSS];
export const PERK: Record<string, PerkDef> = Object.fromEntries(PERKS.map(p => [p.id, p]));
export const CHARM: Record<string, CharmDef> = Object.fromEntries(CHARMS.map(c => [c.id, c]));
export const TRAIT: Record<string, PerkDef> = Object.fromEntries(TRAITS.map(t => [t.id, t]));
export const FAMILY_PERKS = FAMILY;
export const SHOP_CHARMS = CHARMS.filter(c => !c.found);
export const AFF_CHARM: Record<Affinity, string> = {
  flame: 'ch_ember',
  tide: 'ch_shell',
  verdant: 'ch_seedling',
  stone: 'ch_flint',
  storm: 'ch_feather',
  umbral: 'ch_bell',
};
/** The trait a creature was born with. It follows from the creature itself, so one that was bound long ago has always had it. */
export function traitOf(c: { uid: string; species: string; caught: string; trait?: string }, seed = 0): PerkDef {
  if (c.trait && TRAIT[c.trait]) return TRAIT[c.trait];
  let h = 2166136261 ^ seed;
  for (const ch of `${c.uid}|${c.caught}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return TRAITS[((h ^ (h >>> 13)) >>> 0) % TRAITS.length];
}
