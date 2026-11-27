/** Vex: base, Riftbound, Voidheart Exile. Names and behaviour follow content/heroKits.ts (VEX) and vexCombat.ts (sim: VexSystem.ts, VexCombat.ts); the numbers are turn-based and authored here. */
import type { AbilityDef, HeroDef } from '../core/types';
import { AH, H, S, baseForm, basic, form, sig, tech } from './lib';
const X = 'vex', v = { element: 'void' as const };

export const VEX_ABILITIES: AbilityDef[] = [
  /* base */
  basic(X, 'vex_attack0', 'Null Blade', 'vex_auto', 'A three-beat blade rhythm. Marked foes take 35% more.', H(0.28, 0.28, 0.44), { ...v, bonus: { when: 'marked', mul: 1.35 }, tags: ['melee'] }),
  tech(X, 'vex_q0', 'Parry Halo', 'vex_q', 'Raise a guard: 25% less damage from the next attack on Vex, answered by a riposte that is 50% stronger on a perfect parry. Restores Energy and Drive.', 14, 0.9, 'self', [], { cooldown: 2, status: [{ id: 'halo', to: 'self' }], gain: { energy: 8, drive: 14 } }),
  tech(X, 'vex_e0', 'Rift Reversal', 'vex_e', 'Shift behind the target and riposte (35% stronger if it is aiming at Vex). The next attack on Vex misses.', 24, 1.05, 'single', H(0.5, 1.2), { ...v, bonus: { when: 'aimedAtMe', mul: 1.35 }, status: [{ id: 'shift', to: 'self' }], cooldown: 2, breakPower: 20, tags: ['melee'] }),
  tech(X, 'vex_r0', 'Oathbreaker Seal', 'vex_r', 'Mark every enemy. The seals detonate at the end of their second turn, stronger the more damage they take first.', 36, 1.3, 'all', H(0.3), { ...v, cooldown: 2, status: [{ id: 'oath', to: 'all', stacks: 2 }], breakPower: 12, tags: ['aoe'] }),
  /* Riftbound */
  basic(X, 'vex_attack1', 'Phantom Edge', 'vex_cf_auto1', 'Near and far cuts, a paired cross and a wide curved finisher that reaches the neighbours.', AH([0.2, 0.2, 0.25, 0.35], [0.22]), { ...v, target: 'adjacent', breakPower: 8, tags: ['melee'] }),
  tech(X, 'vex_q1', 'Mirror Guard', 'vex_cf_mirror', '30% less damage from the next attack on Vex, answered by two spectral echoes (stronger on a perfect parry). Restores Energy and Drive.', 16, 0.9, 'self', [], { cooldown: 1, status: [{ id: 'mirror', to: 'self' }], gain: { energy: 8, drive: 12 } }),
  tech(X, 'vex_e1', 'Rift Execution', 'vex_cf_execution', 'Step through a portal and cut the target from behind, 35% harder if it is aiming at Vex. The cut catches its neighbours, and the next attack on Vex misses.', 28, 1.15, 'adjacent', AH([2.2], [0.7]), { ...v, bonus: { when: 'aimedAtMe', mul: 1.35 }, status: [{ id: 'shift', to: 'self' }], cooldown: 2, breakPower: 28, tags: ['melee'] }),
  tech(X, 'vex_r1', 'Oath of Ruin', 'vex_cf_oath', 'Violet seals break the ground one after another, the last the widest. Leaves an Oath Mark on every enemy.', 40, 1.45, 'all', H(0.3, 0.3, 0.3, 0.75), { ...v, cooldown: 2, status: [{ id: 'oath', to: 'all' }], breakPower: 26, tags: ['aoe'] }),
  sig(X, 'vex_v1', 'Abyssal Fang', 'vex_cf_fang', 'Forge a violet blade and pierce the target, then two fracture pulses.', 36, 1.35, 'adjacent', AH([2.2, 0.6, 0.6], [0.85]), { ...v, breakPower: 34, tags: ['melee'] }),
  /* Voidheart Exile */
  basic(X, 'vex_attack2', 'Invisible Judgment', 'vex_cf_judgment', 'Small gestures place precise cuts at committed points.', H(0.27, 0.27, 0.46), { ...v, tags: ['ranged'] }),
  tech(X, 'vex_q2', 'Phantom Legion', 'vex_cf_legion', 'Three spectral copies fight beside Vex for 3 turns, each adding a cut after his damaging actions.', 28, 0.9, 'self', [], { cooldown: 3, status: [{ id: 'legion', to: 'self' }] }),
  tech(X, 'vex_e2', 'Dimensional Severance', 'vex_cf_sever', 'Slice a line of space through every enemy; it reconnects with a second shock.', 32, 1.25, 'all', H(1.1, 0.55), { ...v, breakPower: 24, tags: ['aoe', 'ranged'] }),
  tech(X, 'vex_r2', 'Domain of the Exile', 'vex_cf_domain', 'A ring of exile opens: one cut to every enemy now, then another at the end of each of Vex’s next 2 turns.', 42, 1.35, 'all', H(0.8), { ...v, cooldown: 3, status: [{ id: 'domain', to: 'self' }], breakPower: 20, tags: ['aoe'] }),
  sig(X, 'vex_v2', 'Event Horizon', 'vex_cf_horizon', 'Throw a dark core: it drags the neighbours in, then erupts with a shock.', 42, 1.5, 'adjacent', AH([0.9, 2.2], [0.5, 1.2]), { ...v, breakPower: 34, tags: ['ranged'] }),
];

export const VEX_HERO: HeroDef = {
  id: X, name: 'Vex', title: 'The Fallen Vanguard', role: 'Counter specialist: read and answer', rank: 1, stats: S(50, 50, 34, 104, 0.09), maxHp: 490,
  forms: [
    baseForm(['vex_attack0', 'vex_q0', 'vex_e0', 'vex_r0']),
    form(1, 1, 'Riftbound', ['vex_attack1', 'vex_q1', 'vex_e1', 'vex_r1', 'vex_v1'], { dmg: 1.28, passive: 'riposte', edge: 'Perfect-parry counters hit 60% harder; two-echo guard', limit: 'A smaller damage boost than Flarebound or Azure Sovereign', unlock: 'Personal oath milestone' }),
    form(2, 2, 'Voidheart Exile', ['vex_attack2', 'vex_q2', 'vex_e2', 'vex_r2', 'vex_v2'], { dmg: 1.45, energyMul: 0.8, passive: 'hunter', edge: '+20% against foes aiming at Vex or marked; a perfect parry from a guard marks the attacker', limit: 'Gains 20% less Energy', unlock: 'Second personal oath milestone' }),
  ],
};
