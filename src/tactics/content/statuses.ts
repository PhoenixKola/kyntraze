/** Every status in Tactics. Durations count the owner's own turns, never the turn they were applied in. */
import type { StatusDef } from '../core/types';

const list: StatusDef[] = [
  /* Kai */
  { id: 'surge', name: 'Surge', kind: 'buff', maxStacks: 1, turns: 3, spdMul: 1.2, basicMul: 1.25, icon: 'kai_surge', text: '3 turns: 20% faster, and basic attacks hit 25% harder.' },
  { id: 'burn', name: 'Burning', kind: 'dot', maxStacks: 1, turns: 3, dot: { coef: 0.3, stat: 'pow' }, icon: 'kai_rise', text: '3 turns: takes fire damage at the end of its own turns.' },
  { id: 'echo', name: 'Silver Echo', kind: 'buff', maxStacks: 1, turns: 3, echo: { coef: 0.35, hits: 1 }, icon: 'kai_echo', text: '3 turns: the echo adds a strike after each of Kai’s damaging actions.' },
  { id: 'decoy', name: 'Echo Guard', kind: 'buff', maxStacks: 1, turns: 2, evade: true, draw: 2, icon: 'kai_echo', text: 'Draws attacks. The next hostile action against this hero strikes the echo instead. Lasts 2 turns.' },
  /* Ren */
  { id: 'brand', name: 'Ash Brand', kind: 'mark', maxStacks: 3, turns: 3, icon: 'ren2_brand', text: 'Up to 3 stacks, 3 turns. Ren’s finishers burst the stacks.' },
  /* Sora */
  { id: 'prison', name: 'Crystal Prison', kind: 'debuff', maxStacks: 1, turns: 2, spdMul: 0.7, delayed: { coef: 1.1, stat: 'pow', at: 'end', element: 'astral', breakPower: 14 }, icon: 'sora_cf_prison', text: '30% slower. Shatters for damage at the end of its second turn.' },
  { id: 'spearfall', name: 'Spear Mark', kind: 'debuff', maxStacks: 1, turns: 1, delayed: { coef: 2.2, stat: 'pow', at: 'start', element: 'astral', splash: 0.45, breakPower: 30 }, icon: 'sora_cf_spear', text: 'The spears land at the start of its next turn, before it can act.' },
  { id: 'trace', name: 'Star Trace', kind: 'mark', maxStacks: 3, turns: 3, icon: 'sora2_trace', text: 'Up to 3 stacks, 3 turns. Sora’s constellation techniques burst the stacks.' },
  { id: 'prism', name: 'Starbound', kind: 'debuff', maxStacks: 1, turns: 2, spdMul: 0.75, icon: 'sora2_r', text: '2 turns: 25% slower.' },
  /* Vex */
  { id: 'halo', name: 'Parry Halo', kind: 'buff', maxStacks: 1, turns: 2, takenMul: 0.75, stance: { coef: 0.65, hits: 1, breakPower: 14 }, icon: 'vex_q', text: 'Until the next attack on Vex (at most 2 of his turns): 25% less damage and a riposte, 50% stronger on a perfect parry.' },
  { id: 'mirror', name: 'Mirror Guard', kind: 'buff', maxStacks: 1, turns: 2, takenMul: 0.7, stance: { coef: 0.38, hits: 2, breakPower: 18 }, icon: 'vex_cf_mirror', text: 'Until the next attack on Vex (at most 2 of his turns): 30% less damage, answered by two echoes, stronger on a perfect parry.' },
  { id: 'shift', name: 'Rift Shift', kind: 'buff', maxStacks: 1, turns: 2, evade: true, icon: 'vex_e', text: 'The next attack on Vex misses. Lasts at most 2 of his turns.' },
  { id: 'oath', name: 'Oath Mark', kind: 'mark', maxStacks: 3, turns: 2, delayed: { coef: 0.6, stat: 'atk', at: 'end', element: 'void', feed: 0.15, breakPower: 10 }, icon: 'vex_r', text: 'Detonates at the end of its second turn. Grows with its stacks and with 15% of the damage it takes meanwhile.' },
  { id: 'legion', name: 'Phantom Legion', kind: 'buff', maxStacks: 1, turns: 3, echo: { coef: 0.2, hits: 3 }, icon: 'vex_cf_legion', text: '3 turns: three copies each add a cut after Vex’s damaging actions.' },
  { id: 'domain', name: 'Exile Domain', kind: 'buff', maxStacks: 1, turns: 2, pulse: { coef: 0.5, stat: 'atk', element: 'void' }, icon: 'vex_cf_domain', text: '2 turns: the ring cuts every foe at the end of Vex’s turns.' },
];
export const STATUSES: Record<string, StatusDef> = Object.fromEntries(list.map(s => [s.id, s]));
