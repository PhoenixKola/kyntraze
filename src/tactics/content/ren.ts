/** Ren: base, Crimson Ascendant, Ashen Eclipse. Names and behaviour follow content/heroKits.ts (REN), renCombat.ts and renEclipse.ts (sim: RenCombat.ts, RenEclipse.ts); the numbers are turn-based and authored here. */
import type { AbilityDef, HeroDef } from '../core/types';
import { AH, H, S, baseForm, basic, form, sig, spend, tech } from './lib';
const R = 'ren';

export const REN_ABILITIES: AbilityDef[] = [
  /* base */
  basic(R, 'ren_attack0', 'Hammer Chain', 'ren_auto', 'Two heavy chained punches and a harder third blow.', H(0.27, 0.27, 0.46), { tags: ['melee'] }),
  tech(R, 'ren_q0', 'Crimson Break', 'ren_q', 'A five-beat punch combination that steps into the target, ending in a heavy blow.', 18, 1.05, 'single', H(0.22, 0.22, 0.22, 0.22, 0.22, 0.6), { breakPower: 24, tags: ['melee'] }),
  tech(R, 'ren_e0', 'Meteor Rush', 'ren_e', 'Rush through up to three foes, exploding on each. Alone, a foe takes all three.', 26, 1.15, 'chain', H(0.65, 0.65, 0.65), { cap: 3, breakPower: 16, tags: ['melee'] }),
  tech(R, 'ren_r0', 'Bloodstar Impact', 'ren_r', 'Leap and slam: a crimson impact followed by a shockwave ring across every enemy.', 40, 1.5, 'all', H(1.1, 0.55), { cooldown: 2, breakPower: 26, tags: ['aoe'] }),
  /* Crimson Ascendant */
  basic(R, 'ren_attack1', 'Crimson Fury', 'ren_cf_fury', 'Jab, crossing kick, body hook and a rising uppercut.', H(0.18, 0.2, 0.23, 0.39), { breakPower: 9, tags: ['melee'] }),
  tech(R, 'ren_q1', 'Infernal Cyclone', 'ren_cf_cyclone', 'Spin and pull every enemy in, then a crimson blast throws them out.', 26, 1.2, 'all', H(0.2, 0.2, 0.2, 0.2, 0.75), { breakPower: 16, tags: ['aoe', 'melee'] }),
  tech(R, 'ren_e1', 'Scarlet Rampage', 'ren_cf_rampage', 'Seize the target and drive it into the ground; the slam catches its neighbours. Bosses take a weaker shoulder strike.', 30, 1.3, 'adjacent', AH([0.55, 2.1], [0.8]), { bossMul: 0.85, breakPower: 32, tags: ['melee'] }),
  tech(R, 'ren_r1', 'Crimson Catastrophe', 'ren_cf_catastrophe', 'Two spectral fists hammer the target in turn, then converge. The neighbours are caught by each blow.', 42, 1.55, 'adjacent', AH([0.8, 0.8, 1.7], [0.45, 0.45, 1.0]), { cooldown: 2, breakPower: 32, tags: ['aoe'] }),
  sig(R, 'ren_v1', 'Crimson Nova Fist', 'ren_cf_nova_fist', 'Compress a red sphere in the fist, lunge, and let it erupt and spiral over the neighbours.', 38, 1.4, 'adjacent', AH([2.0, 0.55, 0.65], [0.75]), { breakPower: 36, tags: ['melee'] }),
  /* Ashen Eclipse */
  basic(R, 'ren_attack2', 'Cinderfang Chain', 'ren2_auto', 'Hook, low kick, cross-claw and uppercut. Leaves an Ash Brand; on a foe already holding 3 the uppercut bursts them and splashes the neighbours.', H(0.2, 0.22, 0.23, 0.35), { breakPower: 9, status: [{ id: 'brand', to: 'primary' }], consume: spend('brand', 0.45, { at: 3, splash: 0.35 }), tags: ['melee'] }),
  tech(R, 'ren_q2', 'Eclipse Maul', 'ren2_q', 'A rush of three strikes ending in a maul that bursts every Ash Brand on the target.', 18, 1.0, 'single', H(0.42, 0.46, 0.75), { consume: spend('brand', 0.55, { splash: 0.35 }), breakPower: 22, tags: ['melee'] }),
  tech(R, 'ren_e2', 'Ninefold Rupture', 'ren2_e', 'Nine tail shadows coil, Ren pounces, and the ground ruptures. Branded foes caught in it erupt.', 30, 1.25, 'adjacent', AH([1.8], [1.15]), { consume: spend('brand', 0.55, { splash: 0.35 }), breakPower: 28, tags: ['aoe', 'melee'] }),
  tech(R, 'ren_r2', 'Ashen Cataclysm', 'ren2_r', 'Crush an eclipse core, loose a spectral fox through every enemy, then rupture. Leaves an Ash Brand on all of them.', 44, 1.6, 'all', H(1.05, 1.0), { cooldown: 2, status: [{ id: 'brand', to: 'all' }], breakPower: 30, tags: ['aoe'] }),
  sig(R, 'ren_v2', 'Eclipse Fang', 'ren2_v', 'An ember claw drives through the target, ending in a fox-jaw maul. Bursts its Ash Brands.', 40, 1.45, 'adjacent', AH([1.9, 0.7, 0.8], [0.7]), { consume: spend('brand', 0.65, { splash: 0.35 }), breakPower: 36, tags: ['melee'] }),
];

export const REN_HERO: HeroDef = {
  id: R, name: 'Ren', title: 'Pressure Brawler', role: 'Brawler: risk and momentum', rank: 0, stats: S(58, 40, 38, 92, 0.07), maxHp: 560,
  forms: [
    baseForm(['ren_attack0', 'ren_q0', 'ren_e0', 'ren_r0']),
    form(1, 1, 'Crimson Ascendant', ['ren_attack1', 'ren_q1', 'ren_e1', 'ren_r1', 'ren_v1'], { dmg: 1.25, taken: 1.1, passive: 'fury', edge: 'Fury: up to 20% more damage the lower Ren’s HP is', limit: 'Takes 10% more damage', unlock: 'Warden-tier milestone' }),
    form(2, 2, 'Ashen Eclipse', ['ren_attack2', 'ren_q2', 'ren_e2', 'ren_r2', 'ren_v2'], { dmg: 1.55, energyMul: 0.85, edge: 'Ash Brands: set up with strikes, burst with finishers', limit: 'Needs setup for its peak; gains 15% less Energy', unlock: 'Late personal story trial' }),
  ],
};
