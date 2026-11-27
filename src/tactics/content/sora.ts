/** Sora: base, Azure Sovereign, Eventide Seraph. Names and behaviour follow content/heroKits.ts (SORA), soraCombat.ts and soraSeraph.ts (sim: SoraCombat.ts, SoraSeraph.ts); the numbers are turn-based and authored here. */
import type { AbilityDef, HeroDef } from '../core/types';
import { AH, H, S, baseForm, basic, form, sig, spend, tech } from './lib';
const O = 'sora', astral = 'astral' as const, ki = { stat: 'pow' as const, element: astral };

export const SORA_ABILITIES: AbilityDef[] = [
  /* base */
  basic(O, 'sora_attack0', 'Azure Needle', 'sora_auto', 'Two homing needles of blue light.', H(0.5, 0.5), { ...ki, breakPower: 5, tags: ['ranged'] }),
  tech(O, 'sora_q0', 'Azure Volley', 'sora_q', 'Seven bolts fan across the lanes, spreading between foes. A lone foe takes all seven.', 16, 1.0, 'chain', H(0.21, 0.21, 0.21, 0.21, 0.21, 0.21, 0.21), { ...ki, breakPower: 12, tags: ['ranged'] }),
  tech(O, 'sora_e0', 'Celestial Lance', 'sora_e', 'A long-charged beam through the target that also scorches its neighbours.', 28, 1.35, 'adjacent', AH([0.7, 1.4], [0.35, 0.7]), { ...ki, breakPower: 24, tags: ['ranged'] }),
  tech(O, 'sora_r0', 'Zero Horizon', 'sora_r', 'Summon orbiting spheres, then converge them on every enemy and detonate.', 40, 1.5, 'all', H(0.25, 0.25, 0.25, 1.0), { ...ki, cooldown: 2, breakPower: 24, tags: ['aoe', 'ranged'] }),
  /* Azure Sovereign */
  basic(O, 'sora_attack1', 'Astral Blades', 'sora_cf_blades', 'Floating blades fly left, right, then as a crossing fan that grazes the neighbours.', AH([0.26, 0.26, 0.48], [0.15]), { ...ki, target: 'adjacent', breakPower: 6, tags: ['ranged'] }),
  tech(O, 'sora_q1', 'Azure Prison', 'sora_cf_prison', 'Raise a crystal prison around the target and its neighbours: 30% slower, then it shatters at the end of their second turn.', 24, 1.05, 'adjacent', AH([0.2, 0.2, 0.2], [0.2, 0.2, 0.2]), { ...ki, status: [{ id: 'prison', to: 'all' }], breakPower: 10, tags: ['ranged', 'aoe'] }),
  tech(O, 'sora_e1', 'Heaven’s Spear', 'sora_cf_spear', 'Mark the ground. Three giant spears land at the start of the target’s next turn, before it acts, and strike its neighbours.', 28, 0.9, 'single', [], { ...ki, status: [{ id: 'spearfall', to: 'primary' }], tags: ['ranged'] }),
  tech(O, 'sora_r1', 'Celestial Collapse', 'sora_cf_collapse', 'A blue singularity draws every enemy in, then bursts.', 42, 1.5, 'all', H(0.22, 0.22, 0.22, 1.35), { ...ki, cooldown: 2, breakPower: 28, tags: ['aoe', 'ranged'] }),
  sig(O, 'sora_v1', 'Astral Devastation', 'sora_cf_devastation', 'Gather a sphere between both hands and launch it: a detonation, a ring over the neighbours and an afterburst.', 38, 1.45, 'adjacent', AH([1.5, 1.0, 0.6], [0.9, 0.5]), { ...ki, breakPower: 34, tags: ['ranged'] }),
  /* Eventide Seraph */
  basic(O, 'sora_attack2', 'Prism Feathers', 'sora2_auto', 'Two pearl feathers and a piercing lance. Leaves a Star Trace.', H(0.24, 0.24, 0.52), { ...ki, breakPower: 6, status: [{ id: 'trace', to: 'primary' }], tags: ['ranged'] }),
  tech(O, 'sora_q2', 'Constellation Pierce', 'sora2_q', 'Five star-lances fan across the foes (at most two each) and burst every Star Trace they strike.', 18, 0.95, 'chain', H(0.3, 0.3, 0.3, 0.3, 0.3), { ...ki, cap: 2, consume: spend('trace', 0.55), breakPower: 14, tags: ['ranged'] }),
  tech(O, 'sora_e2', 'Seraph’s Descent', 'sora2_e', 'Four celestial nodes rain feather-lances on every enemy; the convergence bursts their Star Traces.', 30, 1.2, 'all', H(0.3, 0.3, 0.3, 0.3), { ...ki, consume: spend('trace', 0.6), breakPower: 20, tags: ['aoe', 'ranged'] }),
  tech(O, 'sora_r2', 'Eventide Judgment', 'sora2_r', 'Seven stars ignite, a phoenix sweeps down and a prismatic nova closes. Bursts Star Traces and slows every enemy for 2 turns.', 44, 1.6, 'all', H(0.95, 1.2), { ...ki, cooldown: 2, consume: spend('trace', 0.7), status: [{ id: 'prism', to: 'all' }], breakPower: 30, tags: ['aoe', 'ranged'] }),
  sig(O, 'sora_v2', 'Astral Rebirth', 'sora2_v', 'Loose a winged star that unfolds into a phoenix burst with an aftershock. Bursts Star Traces.', 40, 1.45, 'adjacent', AH([1.6, 0.8, 0.6], [0.8, 0.5]), { ...ki, consume: spend('trace', 0.7), breakPower: 34, tags: ['ranged'] }),
];

export const SORA_HERO: HeroDef = {
  id: O, name: 'Sora', title: 'Distant Grace', role: 'Ranged controller: spacing and setup', rank: 2, stats: S(38, 62, 25, 112, 0.1), maxHp: 440,
  forms: [
    baseForm(['sora_attack0', 'sora_q0', 'sora_e0', 'sora_r0']),
    form(1, 1, 'Azure Sovereign', ['sora_attack1', 'sora_q1', 'sora_e1', 'sora_r1', 'sora_v1'], { taken: 1.15, edge: 'Control: prisons slow foes and spears land before they act', limit: 'Takes 15% more damage', unlock: 'Warden-tier milestone' }),
    form(2, 2, 'Eventide Seraph', ['sora_attack2', 'sora_q2', 'sora_e2', 'sora_r2', 'sora_v2'], { dmg: 1.55, taken: 1.1, crit: 0.05, edge: 'Star Traces: seed with feathers, burst with constellations; +5% critical chance', limit: 'Takes 10% more damage; needs traces for its peak', unlock: 'Late personal story trial' }),
  ],
};
