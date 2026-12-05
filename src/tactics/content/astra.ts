/** Astra: base, Astral Dominion, Singularity Empress. Names follow content/astraKit.ts (Rush); the numbers are turn-based and authored here. Her identity is Gravity Weight: strikes leave stacks, her finishers spend them, and each form changes how. */
import type { AbilityDef, HeroDef } from '../core/types';
import { AH, H, S, baseForm, basic, form, sig, spend, tech } from './lib';
const A = 'astra', g = { element: 'void' as const }, o = { element: 'astral' as const };

export const ASTRA_ABILITIES: AbilityDef[] = [
  /* Gravity Sovereign: place the weight, then drop it */
  basic(A, 'astra_attack0', 'Orbital Shards', 'astra_auto', 'Three orbital shards in a rhythm. Each volley leaves 1 Gravity Weight on the target.', H(0.27, 0.27, 0.46), { ...o, status: [{ id: 'weight', to: 'primary' }], tags: ['ranged'] }),
  tech(A, 'astra_q0', 'Gravity Crush', 'astra_q', 'Crush the target flat: two heavy pulses, the second spending every Gravity Weight on it.', 18, 1.05, 'single', H(0.45, 0.8), { ...g, consume: spend('weight', 0.5, { splash: 0.3 }), breakPower: 24, tags: ['ranged'] }),
  tech(A, 'astra_e0', 'Orbit Blades', 'astra_e', 'Crescent blades circle Astra for 3 turns, adding two cuts after each of her damaging actions.', 22, 0.9, 'self', [], { ...o, cooldown: 2, status: [{ id: 'orbit', to: 'self' }], gain: { energy: 6, drive: 10 } }),
  tech(A, 'astra_r0', 'Event Horizon', 'astra_r', 'A small horizon opens over the field: it drags every foe inward and leaves 1 Gravity Weight on each.', 38, 1.4, 'all', H(0.45, 0.55), { ...g, cooldown: 2, status: [{ id: 'weight', to: 'all' }], breakPower: 22, tags: ['aoe'] }),
  /* Astral Dominion: blades that echo, weight that spreads */
  basic(A, 'astra_attack1', 'Dominion Blades', 'astra1_auto', 'Four orbiting blades cut the target and its neighbours; the target gains 1 Gravity Weight.', AH([0.25, 0.3, 0.45], [0.16]), { ...o, status: [{ id: 'weight', to: 'primary' }], breakPower: 9, tags: ['ranged'] }),
  tech(A, 'astra_q1', 'Gravitic Collapse', 'astra1_q', 'The target and its neighbours fall inward: a heavy blow that spends the target’s Gravity Weight and throws it across the neighbours.', 26, 1.2, 'adjacent', AH([0.7], [0.45]), { ...g, consume: spend('weight', 0.6, { splash: 0.5 }), breakPower: 30, tags: ['aoe'] }),
  tech(A, 'astra_e1', 'Crown of Blades', 'astra1_e', 'A crown of blades forms: for 3 turns three blades add a cut after every damaging action, and Astra restores Energy.', 24, 0.95, 'self', [], { ...o, cooldown: 2, status: [{ id: 'crown', to: 'self' }], gain: { energy: 14, drive: 12 } }),
  tech(A, 'astra_r1', 'Astral Horizon', 'astra1_r', 'A ring of stars closes on every foe. Each is slowed and the collapse that follows lands at the end of its next turn.', 40, 1.45, 'all', H(0.5, 0.5, 0.65), { ...g, cooldown: 2, status: [{ id: 'well', to: 'all' }], breakPower: 26, tags: ['aoe'] }),
  sig(A, 'astra_v1', 'Dominion Verdict', 'astra1_v', 'Draw the target in and condemn it: a verdict that spends every Gravity Weight, splashing the neighbours.', 36, 1.4, 'adjacent', AH([1.6, 0.8], [0.7]), { ...g, consume: spend('weight', 0.7, { splash: 0.45 }), breakPower: 34, tags: ['ranged'] }),
  /* Singularity Empress: a throne that never stops pulling */
  basic(A, 'astra_attack2', 'Sovereign Orbit', 'astra2_auto', 'Three crescents and a falling shard. On a foe already holding 3 Gravity Weight the shard bursts them.', H(0.2, 0.2, 0.2, 0.4), { ...o, status: [{ id: 'weight', to: 'primary' }], consume: spend('weight', 0.4, { at: 3, splash: 0.35 }), breakPower: 9, tags: ['ranged'] }),
  tech(A, 'astra_q2', 'Imperial Crush', 'astra2_q', 'A crushing sentence on one foe, spending its Gravity Weight. Ordinary foes left under a fifth of their HP are finished.', 28, 1.2, 'single', H(0.6, 1.1), { ...g, consume: spend('weight', 0.8, { splash: 0.4 }), execute: 0.2, breakPower: 32, tags: ['ranged'] }),
  tech(A, 'astra_e2', 'Celestial Arsenal', 'astra2_e', 'An arsenal of blades hangs over the field for 3 turns: it cuts every foe at the end of each of Astra’s turns.', 30, 1.0, 'self', [], { ...o, cooldown: 3, status: [{ id: 'arsenal', to: 'self' }], gain: { energy: 10, drive: 14 } }),
  tech(A, 'astra_r2', 'Singularity Throne', 'astra2_r', 'The throne opens: three surges across the field, and 2 Gravity Weight is left on every foe.', 44, 1.6, 'all', H(0.7, 0.7, 0.9), { ...g, cooldown: 3, status: [{ id: 'weight', to: 'all', stacks: 2 }], breakPower: 32, tags: ['aoe'] }),
  sig(A, 'astra_v2', 'Empress’s Decree', 'astra2_v', 'The decree: one foe takes the whole weight of the sky, spending every Gravity Weight; its neighbours take the aftershock.', 44, 1.55, 'adjacent', AH([1.3, 2.1], [1.1]), { ...g, consume: spend('weight', 0.9, { splash: 0.5 }), breakPower: 40, tags: ['ranged'] }),
];

export const ASTRA_HERO: HeroDef = {
  id: A, name: 'Astra', title: 'Gravity Sovereign', role: 'Controller: place the weight, then drop it', rank: 1, stats: S(46, 56, 36, 88, 0.07), maxHp: 500,
  forms: [
    baseForm(['astra_attack0', 'astra_q0', 'astra_e0', 'astra_r0']),
    form(1, 1, 'Astral Dominion', ['astra_attack1', 'astra_q1', 'astra_e1', 'astra_r1', 'astra_v1'], { dmg: 1.27, passive: 'hunter', edge: 'Hunter: +20% against marked foes; Weight spreads across the neighbours', limit: 'A smaller damage boost than Flarebound or Azure Sovereign', unlock: 'Personal trial milestone' }),
    form(2, 2, 'Singularity Empress', ['astra_attack2', 'astra_q2', 'astra_e2', 'astra_r2', 'astra_v2'], { dmg: 1.5, energyMul: 0.85, edge: 'The Throne pulls every foe in: the highest ceiling on a Weight-stacked target', limit: 'Gains 15% less Energy', unlock: 'Late personal trial' }),
  ],
};
