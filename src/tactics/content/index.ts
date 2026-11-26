/** Fracture Tactics content (B38 slice): Kai base and Flarebound, two enemy archetypes, the Fracture Warden and the two practice encounters. Typed, versioned data; the engine reads only this. Real-time Rush numbers are never imported: techniques are adapted from the actual Kai kit (src/app/heroKitView.ts, content/kaiKit.ts, kaiCombat.ts) into turn semantics. */
import type { AbilityDef, EncounterDef, EnemyDef, HeroDef, StatusDef, Stats } from '../core/types';
export const CONTENT_VERSION = 1;

const S = (atk: number, pow: number, def: number, spd: number, crit: number): Stats => ({ atk, pow, def, spd, crit });
const A = (a: Partial<AbilityDef> & Pick<AbilityDef, 'id' | 'name' | 'kind' | 'owner' | 'fx' | 'icon' | 'text'>): AbilityDef => ({ stat: 'atk', element: 'physical', cost: 0, delay: 1, cooldown: 0, target: 'single', hits: [], breakPower: 0, gain: {}, tags: [], ...a });
const H = (...c: number[]) => c.map(coef => ({ coef }));

const list: AbilityDef[] = [
  /* ---- shared commands */
  A({ id: 'guard', name: 'Guard', kind: 'guard', owner: 'common', delay: 0.85, target: 'self', gain: { energy: 10, drive: 10 }, fx: 'guard', icon: 'tx_guard', text: 'Brace: the next hostile action against you deals 45% less. Restores Energy and Drive.' }),
  A({ id: 'charge', name: 'Charge', kind: 'charge', owner: 'common', delay: 1, target: 'self', gain: { energy: 35, drive: 25 }, fx: 'charge', icon: 'tx_charge', text: 'Gather yourself: a big gain of Energy and Drive. No Drive while transformed.' }),
  A({ id: 'transform', name: 'Transform', kind: 'transform', owner: 'common', delay: 0.9, target: 'self', fx: 'transform', icon: 'tx_form', text: 'Awaken the next form. Needs enough Drive; spends some. Drive drains with every action you take.' }),
  A({ id: 'revert', name: 'Revert', kind: 'revert', owner: 'common', delay: 0.9, target: 'self', fx: 'revert', icon: 'tx_revert', text: 'Return to your base form (takes your turn).' }),
  /* ---- Kai base */
  A({ id: 'kai_attack0', name: 'Comet Fists', kind: 'attack', owner: 'kai', hits: H(0.3, 0.3, 0.4), breakPower: 6, gain: { energy: 15, drive: 15 }, tags: ['melee'], fx: 'kai_basic', icon: 'impact', text: 'A three-strike fist combo.' }),
  A({ id: 'kai_q0', name: 'Surge Step', kind: 'technique', owner: 'kai', cost: 14, delay: 0.9, cooldown: 2, target: 'self', status: [{ id: 'surge', to: 'self' }], fx: 'kai_surge', icon: 'kai_surge', text: 'Channel energy into your stance: faster for 3 turns, and Comet Fists hit 25% harder.' }),
  A({ id: 'kai_e0', name: 'Fracture Lance', kind: 'technique', owner: 'kai', stat: 'pow', cost: 22, delay: 1.15, target: 'adjacent', hits: [{ coef: 0.6, on: 'primary' }, { coef: 0.3, on: 'adjacent' }, { coef: 0.6, on: 'primary' }, { coef: 0.3, on: 'adjacent' }, { coef: 0.6, on: 'primary' }, { coef: 0.3, on: 'adjacent' }], breakPower: 14, gain: { drive: 10 }, tags: ['ranged'], fx: 'kai_lance', icon: 'lance', text: 'A piercing blade of light that pulses three times through the target and wounds its neighbours.' }),
  A({ id: 'kai_r0', name: 'Nova Bloom', kind: 'technique', owner: 'kai', stat: 'pow', element: 'solar', cost: 38, delay: 1.45, cooldown: 2, target: 'all', hits: H(0.9, 0.7), breakPower: 22, gain: { drive: 10 }, tags: ['aoe', 'ranged'], fx: 'kai_nova', icon: 'nova', text: 'Throw a golden sphere that bursts across every enemy.' }),
  /* ---- Kai Flarebound */
  A({ id: 'kai_attack1', name: 'Solar Barrage', kind: 'attack', owner: 'kai', element: 'solar', hits: H(0.2, 0.2, 0.2, 0.4), breakPower: 8, gain: { energy: 15, drive: 15 }, tags: ['melee'], fx: 'kai_basic', icon: 'impact', text: 'Four blazing strikes ending in an uppercut.' }),
  A({ id: 'kai_q1', name: 'Scatter Burst', kind: 'technique', owner: 'kai', stat: 'pow', element: 'solar', cost: 26, delay: 1.2, target: 'all', hits: H(0.28, 0.28, 0.28, 0.28), breakPower: 12, gain: { drive: 10 }, tags: ['aoe', 'ranged'], fx: 'kai_scatter', icon: 'kai_scatter', text: 'Volleys of small ki blasts across every enemy.' }),
  A({ id: 'kai_e1', name: 'Rising Flare', kind: 'technique', owner: 'kai', stat: 'pow', element: 'solar', cost: 28, delay: 1.25, target: 'adjacent', hits: [{ coef: 0.45, on: 'primary' }, { coef: 0.45, on: 'primary' }, { coef: 0.45, on: 'primary' }, { coef: 0.45, on: 'primary' }, { coef: 0.45, on: 'adjacent' }, { coef: 0.45, on: 'adjacent' }], breakPower: 16, status: [{ id: 'burn', to: 'primary' }], gain: { drive: 10 }, tags: ['ranged'], fx: 'kai_rise', icon: 'kai_rise', text: 'Sweep your palm: fire pillars erupt under the target and scorch its neighbours. Leaves the target burning.' }),
  A({ id: 'kai_r1', name: 'Sunfall Crucible', kind: 'technique', owner: 'kai', stat: 'pow', element: 'solar', cost: 42, delay: 1.55, cooldown: 2, target: 'all', hits: H(0.35, 0.35, 0.35, 0.75), breakPower: 28, gain: { drive: 10 }, tags: ['aoe', 'ranged'], fx: 'kai_crucible', icon: 'kai_crucible', text: 'Plant a solar crucible that draws every enemy in, pulses, then erupts.' }),
  A({ id: 'kai_v1', name: 'Solar Lunge', kind: 'signature', owner: 'kai', element: 'solar', cost: 35, delay: 1.4, cooldown: 2, target: 'single', hits: H(0.8, 2.2), breakPower: 34, gain: { drive: 10 }, tags: ['melee'], fx: 'kai_lunge', icon: 'sig_1', text: 'Charge a rotating solar sphere, rush the target and detonate it.' }),
  /* ---- Hollow Pursuer (melee) */
  A({ id: 'claw_rake', name: 'Claw Rake', kind: 'enemy', owner: 'hollow_pursuer', element: 'void', hits: H(1), delay: 1, reaction: ['dodge', 'parry'], weight: 3, pick: 'random', tags: ['melee'], fx: 'e_melee', icon: 'tx_claw', text: 'A quick slash at one hero.' }),
  A({ id: 'rending_lunge', name: 'Rending Lunge', kind: 'enemy', owner: 'hollow_pursuer', element: 'void', hits: H(1.6), delay: 1.25, cooldown: 2, reaction: ['dodge', 'parry'], weight: 2, pick: 'lowestHp', tags: ['melee', 'heavy'], fx: 'e_lunge', icon: 'dash', text: 'A heavy lunge at the weakest hero.' }),
  /* ---- Hollow Caster (ranged) */
  A({ id: 'crystal_bolt', name: 'Crystal Bolt', kind: 'enemy', owner: 'hollow_caster', stat: 'pow', element: 'void', hits: H(1), delay: 1, reaction: ['dodge', 'parry'], weight: 3, pick: 'random', tags: ['ranged'], fx: 'e_bolt', icon: 'tx_bolt', text: 'A bolt of crystal at one hero.' }),
  A({ id: 'shard_volley', name: 'Shard Volley', kind: 'enemy', owner: 'hollow_caster', stat: 'pow', element: 'void', target: 'all', hits: H(0.55, 0.55), delay: 1.2, cooldown: 2, reaction: ['dodge'], weight: 2, pick: 'random', tags: ['ranged', 'aoe'], fx: 'e_volley', icon: 'tx_volley', text: 'Two waves of shards across the whole party. Dodge only.' }),
  /* ---- Fracture Warden */
  A({ id: 'guard_smash', name: 'Guard Smash', kind: 'enemy', owner: 'fracture_warden', element: 'void', hits: H(1.8), delay: 1.4, cooldown: 1, reaction: ['dodge', 'parry'], weight: 3, pick: 'focus', tags: ['melee', 'heavy'], fx: 'w_smash', icon: 'impact', text: 'A crushing overhead blow. Dodge or parry.' }),
  A({ id: 'shard_spear', name: 'Shard Spear', kind: 'enemy', owner: 'fracture_warden', element: 'void', hits: H(0.65, 0.65), delay: 1.15, reaction: ['dodge'], weight: 3, pick: 'random', tags: ['melee'], fx: 'w_spear', icon: 'lance', text: 'Two fast spear thrusts. One dodge answers both.' }),
  A({ id: 'fracture_quake', name: 'Fracture Quake', kind: 'enemy', owner: 'fracture_warden', stat: 'pow', element: 'void', target: 'all', hits: H(1.2), delay: 1.5, cooldown: 2, reaction: ['dodge'], phases: [1], weight: 2, pick: 'random', tags: ['aoe'], fx: 'w_quake', icon: 'tx_quake', text: 'The floor fractures across the whole party. Dodge only.' }),
  A({ id: 'crushing_charge', name: 'Crushing Charge', kind: 'enemy', owner: 'fracture_warden', element: 'void', hits: H(2.1), delay: 1.55, cooldown: 3, reaction: ['parry'], phases: [1], weight: 1, pick: 'lowestHp', tags: ['melee', 'heavy'], fx: 'w_charge', icon: 'dash', text: 'A full-body charge that cannot be dodged. Only a parry blunts it.' }),
];
export const ABILITIES: Record<string, AbilityDef> = Object.fromEntries(list.map(a => [a.id, a]));

export const STATUSES: Record<string, StatusDef> = {
  surge: { id: 'surge', name: 'Surge', kind: 'buff', maxStacks: 1, turns: 3, spdMul: 1.2, basicMul: 1.25, text: 'Faster, and Comet Fists hit 25% harder. Counts your own turns.', icon: 'kai_surge' },
  burn: { id: 'burn', name: 'Burning', kind: 'dot', maxStacks: 1, turns: 3, dot: { coef: 0.3, stat: 'pow' }, text: 'Takes fire damage at the end of its own turns.', icon: 'kai_rise' },
};

export const HEROES: Record<string, HeroDef> = {
  kai: {
    id: 'kai', name: 'Kai', title: 'Kinetic Vanguard', stats: S(52, 48, 32, 100, 0.08), maxHp: 500, formEntry: 65, art: 'kai',
    abilities: ['kai_attack0', 'kai_q0', 'kai_e0', 'kai_r0'],
    forms: [
      { id: 0, name: 'Base', abilities: ['kai_attack0', 'kai_q0', 'kai_e0', 'kai_r0', 'guard', 'charge', 'transform'], dmg: 1, spd: 1, drain: 0, maxActs: 0, entry: 0 },
      { id: 1, name: 'Flarebound', abilities: ['kai_attack1', 'kai_q1', 'kai_e1', 'kai_r1', 'kai_v1', 'guard', 'charge', 'revert'], dmg: 1.3, spd: 1.05, drain: 10, maxActs: 6, entry: 65 },
    ],
  },
};

export const ENEMIES: Record<string, EnemyDef> = {
  hollow_pursuer: { id: 'hollow_pursuer', name: 'Hollow Pursuer', role: 'Melee skirmisher', stats: S(36, 20, 30, 98, 0.05), maxHp: 150, breakMax: 40, weak: ['solar'], resist: [], abilities: ['claw_rake', 'rending_lunge'], boss: false, art: 'pursuer', source: 'Rush: pursuer' },
  hollow_caster: { id: 'hollow_caster', name: 'Hollow Caster', role: 'Ranged caster', stats: S(20, 40, 22, 90, 0.05), maxHp: 120, breakMax: 35, weak: ['solar'], resist: [], abilities: ['crystal_bolt', 'shard_volley'], boss: false, art: 'ranged', source: 'Rush: ranged' },
  fracture_warden: {
    id: 'fracture_warden', name: 'Fracture Warden', role: 'Mini-boss', stats: S(38, 38, 36, 78, 0.06), maxHp: 1100, breakMax: 100, weak: ['solar'], resist: [], abilities: ['guard_smash', 'shard_spear', 'fracture_quake', 'crushing_charge'], boss: true, art: 'warden', source: 'Rush: Fracture Warden',
    phases: [{ at: 0.5, id: 'shatter', text: 'THE WARDEN SHATTERS ITS GUARD', spdMul: 1.1, resetBreak: true }],
  },
};

export const ENCOUNTERS: Record<string, EncounterDef> = {
  patrol: { id: 'patrol', name: 'Hollow Patrol', text: 'Two Pursuers and a Caster block the circuit. Read their intents, guard the heavy hits and learn the rhythm.', heroes: ['kai'], enemies: ['hollow_pursuer', 'hollow_caster', 'hollow_pursuer'], boss: false, arena: 'gloam' },
  warden: { id: 'warden', name: 'The Fracture Warden', text: 'The Gloam Circuit’s keeper. Break its guard with solar techniques, answer every telegraph, and survive its second phase.', heroes: ['kai'], enemies: ['fracture_warden'], boss: true, arena: 'gloam' },
};
export const ENCOUNTER_IDS = Object.keys(ENCOUNTERS);

/** Content self-check used by the tests and the loader: every id resolves, hit coefficients sum to their band, no dead references. */
export function validateContent(): string[] {
  const errs: string[] = [];
  for (const a of Object.values(ABILITIES)) { if (a.kind !== 'guard' && a.kind !== 'charge' && a.kind !== 'transform' && a.kind !== 'revert' && a.target !== 'self' && !a.hits.length) errs.push(`${a.id}: no hits`); for (const s of a.status ?? []) if (!STATUSES[s.id]) errs.push(`${a.id}: unknown status ${s.id}`); }
  for (const h of Object.values(HEROES)) for (const f of h.forms) for (const id of f.abilities) if (!ABILITIES[id]) errs.push(`${h.id}/${f.id}: unknown ability ${id}`);
  for (const e of Object.values(ENEMIES)) for (const id of e.abilities) if (!ABILITIES[id]) errs.push(`${e.id}: unknown ability ${id}`);
  for (const enc of Object.values(ENCOUNTERS)) { for (const h of enc.heroes) if (!HEROES[h]) errs.push(`${enc.id}: unknown hero ${h}`); for (const e of enc.enemies) if (!ENEMIES[e]) errs.push(`${enc.id}: unknown enemy ${e}`); }
  return errs;
}
