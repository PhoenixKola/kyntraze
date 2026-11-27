/** Shared commands, the foes and the practice encounters (scaled per party size). */
import type { AbilityDef, EncounterDef, EnemyDef } from '../core/types';
import { A, H, S } from './lib';

export const SHARED_ABILITIES: AbilityDef[] = [
  A({ id: 'guard', name: 'Guard', kind: 'guard', owner: 'common', delay: 0.85, target: 'self', gain: { energy: 10, drive: 10 }, icon: 'tx_guard', text: 'Brace: the next hostile action against you deals 45% less. Restores Energy and Drive.' }),
  A({ id: 'charge', name: 'Charge', kind: 'charge', owner: 'common', delay: 1, target: 'self', gain: { energy: 35, drive: 25 }, icon: 'tx_charge', text: 'Gather yourself: a big gain of Energy and Drive. No Drive while transformed.' }),
  A({ id: 'transform', name: 'Transform', kind: 'transform', owner: 'common', delay: 0.9, target: 'self', icon: 'tx_form', text: 'Awaken a form. Needs its Drive threshold and spends 20. Drive then drains with every action you take.' }),
  A({ id: 'revert', name: 'Revert', kind: 'revert', owner: 'common', delay: 0.9, target: 'self', icon: 'tx_revert', text: 'Return to your base form (takes your turn). Needed before entering a different form.' }),
];

export const ENEMY_ABILITIES: AbilityDef[] = [
  A({ id: 'claw_rake', name: 'Claw Rake', kind: 'enemy', owner: 'hollow_pursuer', element: 'void', hits: H(1), delay: 1, reaction: ['dodge', 'parry'], weight: 3, pick: 'random', tags: ['melee'], icon: 'tx_claw', text: 'A quick slash at one hero.' }),
  A({ id: 'rending_lunge', name: 'Rending Lunge', kind: 'enemy', owner: 'hollow_pursuer', element: 'void', hits: H(1.6), delay: 1.25, cooldown: 2, reaction: ['dodge', 'parry'], weight: 2, pick: 'lowestHp', tags: ['melee', 'heavy'], icon: 'dash', text: 'A heavy lunge at the weakest hero.' }),
  A({ id: 'crystal_bolt', name: 'Crystal Bolt', kind: 'enemy', owner: 'hollow_caster', stat: 'pow', element: 'void', hits: H(1), delay: 1, reaction: ['dodge', 'parry'], weight: 3, pick: 'random', tags: ['ranged'], icon: 'tx_bolt', text: 'A bolt of crystal at one hero.' }),
  A({ id: 'shard_volley', name: 'Shard Volley', kind: 'enemy', owner: 'hollow_caster', stat: 'pow', element: 'void', target: 'all', hits: H(0.55, 0.55), delay: 1.2, cooldown: 2, reaction: ['dodge'], weight: 2, pick: 'random', tags: ['ranged', 'aoe'], icon: 'tx_volley', text: 'Two waves of shards across the whole party. Dodge only.' }),
  A({ id: 'guard_smash', name: 'Guard Smash', kind: 'enemy', owner: 'fracture_warden', element: 'void', hits: H(1.8), delay: 1.4, cooldown: 1, reaction: ['dodge', 'parry'], weight: 3, pick: 'focus', tags: ['melee', 'heavy'], icon: 'impact', text: 'A crushing overhead blow. Dodge or parry.' }),
  A({ id: 'shard_spear', name: 'Shard Spear', kind: 'enemy', owner: 'fracture_warden', element: 'void', hits: H(0.65, 0.65), delay: 1.15, reaction: ['dodge'], weight: 3, pick: 'random', tags: ['melee'], icon: 'lance', text: 'Two fast spear thrusts. One dodge answers both.' }),
  A({ id: 'fracture_quake', name: 'Fracture Quake', kind: 'enemy', owner: 'fracture_warden', stat: 'pow', element: 'void', target: 'all', hits: H(1.2), delay: 1.5, cooldown: 2, reaction: ['dodge'], phases: [1], weight: 2, pick: 'random', tags: ['aoe'], icon: 'tx_quake', text: 'The floor fractures across the whole party. Dodge only.' }),
  A({ id: 'crushing_charge', name: 'Crushing Charge', kind: 'enemy', owner: 'fracture_warden', element: 'void', hits: H(2.1), delay: 1.55, cooldown: 3, reaction: ['parry'], phases: [1], weight: 1, pick: 'lowestHp', tags: ['melee', 'heavy'], icon: 'dash', text: 'A full-body charge that cannot be dodged. Only a parry blunts it.' }),
];

export const ENEMIES: Record<string, EnemyDef> = {
  hollow_pursuer: { id: 'hollow_pursuer', name: 'Hollow Pursuer', role: 'Melee skirmisher', stats: S(36, 20, 30, 98, 0.05), maxHp: 150, breakMax: 40, weak: ['solar', 'astral'], resist: [], abilities: ['claw_rake', 'rending_lunge'], boss: false, art: 'pursuer', source: 'Rush: pursuer' },
  hollow_caster: { id: 'hollow_caster', name: 'Hollow Caster', role: 'Ranged caster', stats: S(20, 40, 22, 90, 0.05), maxHp: 120, breakMax: 35, weak: ['solar', 'physical'], resist: [], abilities: ['crystal_bolt', 'shard_volley'], boss: false, art: 'ranged', source: 'Rush: ranged' },
  fracture_warden: {
    id: 'fracture_warden', name: 'Fracture Warden', role: 'Mini-boss', stats: S(38, 38, 36, 78, 0.06), maxHp: 1100, breakMax: 100, weak: ['solar'], resist: [], abilities: ['guard_smash', 'shard_spear', 'fracture_quake', 'crushing_charge'], boss: true, art: 'warden', source: 'Rush: Fracture Warden',
    phases: [{ at: 0.5, id: 'shatter', text: 'THE WARDEN SHATTERS ITS GUARD', spdMul: 1.1, resetBreak: true }],
  },
};

const P = 'hollow_pursuer', C = 'hollow_caster', W = 'fracture_warden';
export const ENCOUNTERS: Record<string, EncounterDef> = {
  patrol: { id: 'patrol', name: 'Hollow Patrol', text: 'Pursuers and Casters block the circuit. Read their intents, guard the heavy hits and learn the rhythm.', boss: false, arena: 'gloam', sizes: [{ enemies: [P, C, P], hp: 1, atk: 1, spd: 1 }, { enemies: [P, C, P, C], hp: 1.15, atk: 1.1, spd: 1 }, { enemies: [P, C, P, C], hp: 1.7, atk: 1.25, spd: 1.15 }] },
  warden: { id: 'warden', name: 'The Fracture Warden', text: 'The Gloam Circuit’s keeper. Break its guard, answer every telegraph, and survive its second phase.', boss: true, arena: 'gloam', sizes: [{ enemies: [W], hp: 1.15, atk: 1.2, spd: 1 }, { enemies: [W], hp: 2.3, atk: 1.4, spd: 1.55 }, { enemies: [W], hp: 3.3, atk: 1.55, spd: 1.95 }] },
};
export const ENCOUNTER_IDS = Object.keys(ENCOUNTERS);
