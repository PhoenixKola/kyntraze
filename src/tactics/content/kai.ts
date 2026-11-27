/** Kai: base, Flarebound, Cometheart, Stillfire Apex. Names and behaviour follow the live Rush kit (content/kaiCombat.ts, kaiKit.ts, cometheart in kaiKit COMET/DRAGON/CANNON, stillfire.ts); the numbers are turn-based and authored here. */
import type { AbilityDef, HeroDef } from '../core/types';
import { AH, H, S, baseForm, basic, form, sig, tech } from './lib';
const K = 'kai', solar = 'solar' as const;

export const KAI_ABILITIES: AbilityDef[] = [
  /* base */
  basic(K, 'kai_attack0', 'Comet Fists', 'impact', 'A three-strike fist combo.', H(0.3, 0.3, 0.4), { tags: ['melee'] }),
  tech(K, 'kai_q0', 'Surge Step', 'kai_surge', 'Channel energy into your stance: 20% faster for 3 turns, and basic attacks hit 25% harder.', 14, 0.9, 'self', [], { cooldown: 2, status: [{ id: 'surge', to: 'self' }] }),
  tech(K, 'kai_e0', 'Fracture Lance', 'lance', 'A piercing blade of light that pulses three times through the target and wounds its neighbours.', 22, 1.15, 'adjacent', AH([0.7, 0.7, 0.7], [0.3, 0.3, 0.3]), { stat: 'pow', breakPower: 14 }),
  tech(K, 'kai_r0', 'Nova Bloom', 'nova', 'Throw a golden sphere that bursts across every enemy.', 38, 1.45, 'all', H(1.15, 0.85), { stat: 'pow', element: solar, cooldown: 2, breakPower: 22 }),
  /* Flarebound */
  basic(K, 'kai_attack1', 'Solar Barrage', 'impact', 'Four blazing strikes ending in an uppercut.', H(0.2, 0.2, 0.2, 0.4), { element: solar, breakPower: 8, tags: ['melee'] }),
  tech(K, 'kai_q1', 'Scatter Burst', 'kai_scatter', 'Volleys of small ki blasts across every enemy.', 26, 1.2, 'all', H(0.28, 0.28, 0.28, 0.28), { stat: 'pow', element: solar, breakPower: 12 }),
  tech(K, 'kai_e1', 'Rising Flare', 'kai_rise', 'Fire pillars erupt under the target and scorch its neighbours. Leaves the target burning for 3 turns.', 28, 1.25, 'adjacent', AH([0.45, 0.45, 0.45, 0.45], [0.45, 0.45]), { stat: 'pow', element: solar, breakPower: 16, status: [{ id: 'burn', to: 'primary' }] }),
  tech(K, 'kai_r1', 'Sunfall Crucible', 'kai_crucible', 'Plant a solar crucible that draws every enemy in, pulses, then erupts.', 42, 1.55, 'all', H(0.35, 0.35, 0.35, 0.75), { stat: 'pow', element: solar, cooldown: 2, breakPower: 28 }),
  sig(K, 'kai_v1', 'Solar Vortex', 'sig_1', 'Charge a rotating solar sphere, rush the target and detonate it.', 35, 1.4, 'single', H(0.8, 2.2), { element: solar, breakPower: 34, tags: ['melee'] }),
  /* Cometheart */
  basic(K, 'kai_attack2', 'Thunder Fangs', 'impact', 'Three fang strikes and a dragon fist.', H(0.2, 0.2, 0.22, 0.38), { element: solar, breakPower: 10, tags: ['melee'] }),
  tech(K, 'kai_q2', 'Meteor Drive', 'kai_meteor', 'Three fast advancing strikes; the last hits hardest.', 20, 1.05, 'single', H(0.45, 0.45, 0.95), { element: solar, breakPower: 22, tags: ['melee'] }),
  tech(K, 'kai_e2', 'Dragonfang Rush', 'dragon', 'A dragon of gold energy runs through the target and its neighbours. Ordinary foes left at 22% HP or less are finished outright.', 30, 1.3, 'adjacent', AH([2.1], [1.1]), { element: solar, breakPower: 30, execute: 0.22, tags: ['melee'] }),
  tech(K, 'kai_r2', 'Cometbreaker Cannon', 'comet', 'A huge gather, then a cannon blast that engulfs every enemy.', 45, 1.6, 'all', H(0.35, 0.35, 0.35, 1.15), { stat: 'pow', element: solar, cooldown: 3, breakPower: 32 }),
  sig(K, 'kai_v2', 'Thunderstar Breaker', 'sig_2', 'Lunge with a lightning-wrapped star: contact, two pulses, then a thunderclap that catches the neighbours.', 40, 1.45, 'adjacent', AH([1.1, 0.35, 0.35, 1.4], [0.9]), { element: solar, breakPower: 40, tags: ['melee'] }),
  /* Stillfire Apex */
  basic(K, 'kai_attack3', 'Phantom Strikes', 'impact', 'Precise palm strikes with a phantom finisher.', H(0.23, 0.23, 0.24, 0.3), { element: solar, breakPower: 6, tags: ['melee'] }),
  tech(K, 'kai_q3', 'Silver Echo', 'kai_echo', 'Send a silver echo to guard a chosen hero: it draws attacks and takes the next one. For 3 turns it also strikes after Kai’s damaging actions.', 18, 0.9, 'ally', [], { cooldown: 3, status: [{ id: 'decoy', to: 'primary' }, { id: 'echo', to: 'self' }] }),
  tech(K, 'kai_e3', 'Silver Rift', 'rift', 'A piercing silver beam, then up to five blink-and-fire follow-ups that move between foes (at most three hits on one foe).', 30, 1.2, 'chain', H(0.85, 0.4, 0.4, 0.4, 0.4, 0.4), { stat: 'pow', element: solar, cap: 4, breakPower: 14 }),
  tech(K, 'kai_r3', 'Instinct Reversal', 'reversal', 'Near-instant strikes that hop between enemies, up to six on one foe.', 40, 1.35, 'chain', H(0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42), { element: solar, cap: 6, cooldown: 2, breakPower: 18, tags: ['melee'] }),
  sig(K, 'kai_v3', 'Singularity Palm', 'sig_3', 'Blink in, gather a silver singularity that pulls on the neighbours, then release it.', 40, 1.35, 'adjacent', AH([1.1, 2.1], [0.4, 1.0]), { element: solar, breakPower: 28, tags: ['melee'] }),
];

export const KAI: HeroDef = {
  id: K, name: 'Kai', title: 'Kinetic Vanguard', role: 'Vanguard: all-round striker', rank: 0, stats: S(52, 48, 32, 100, 0.08), maxHp: 500,
  forms: [
    baseForm(['kai_attack0', 'kai_q0', 'kai_e0', 'kai_r0']),
    form(1, 1, 'Flarebound', ['kai_attack1', 'kai_q1', 'kai_e1', 'kai_r1', 'kai_v1'], { entry: 65, taken: 1.1, edge: 'Solar strikes that sweep and burn; the earliest form to reach', limit: 'Takes 10% more damage', unlock: 'Early training milestone' }),
    form(2, 2, 'Cometheart', ['kai_attack2', 'kai_q2', 'kai_e2', 'kai_r2', 'kai_v2'], { breakMul: 1.4, energyMul: 0.7, edge: 'Breaks guards 40% faster and finishes weakened foes', limit: 'Gains 30% less Energy', unlock: 'Defeat the Fracture Warden in the campaign' }),
    form(3, 3, 'Stillfire Apex', ['kai_attack3', 'kai_q3', 'kai_e3', 'kai_r3', 'kai_v3'], { dmg: 1.65, crit: 0.15, breakMul: 0.7, passive: 'evasion', edge: 'Evades one attack every 3 turns and answers it; +15% critical chance', limit: 'Breaks guards 30% slower; heavy Drive drain', unlock: 'Defeat the Null Seraph in the campaign' }),
  ],
};
