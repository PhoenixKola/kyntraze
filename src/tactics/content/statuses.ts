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
  /* Astra */
  { id: 'weight', name: 'Gravity Weight', kind: 'mark', maxStacks: 3, turns: 3, icon: 'astra_q', text: 'Up to 3 stacks, 3 turns. Astra’s Crush, Collapse, Verdict and Decree spend the stacks.' },
  { id: 'orbit', name: 'Orbit Blades', kind: 'buff', maxStacks: 1, turns: 3, echo: { coef: 0.2, hits: 2 }, icon: 'astra_e', text: '3 turns: two crescents add a cut after each of Astra’s damaging actions.' },
  { id: 'crown', name: 'Crown of Blades', kind: 'buff', maxStacks: 1, turns: 3, echo: { coef: 0.22, hits: 3 }, icon: 'astra1_e', text: '3 turns: three blades add a cut after each of Astra’s damaging actions.' },
  { id: 'well', name: 'Astral Well', kind: 'debuff', maxStacks: 1, turns: 2, spdMul: 0.75, delayed: { coef: 0.7, stat: 'pow', at: 'end', element: 'void', feed: 0.1, breakPower: 12 }, icon: 'astra1_r', text: '25% slower. Collapses at the end of its second turn, harder for the damage it takes meanwhile.' },
  { id: 'arsenal', name: 'Celestial Arsenal', kind: 'buff', maxStacks: 1, turns: 3, pulse: { coef: 0.4, stat: 'pow', element: 'astral' }, icon: 'astra2_e', text: '3 turns: the arsenal cuts every foe at the end of Astra’s turns.' },
  /* team techniques */
  { id: 'singularity', name: 'Singularity', kind: 'debuff', maxStacks: 1, turns: 2, spdMul: 0.8, icon: 'link_ren_sora', text: '2 turns: dragged inward, 20% slower.' },
  /* Overdrive */
  { id: 'still_guard', name: 'Still Guard', kind: 'buff', maxStacks: 1, turns: 2, evade: true, icon: 'evasion', text: 'The next attack misses. Lasts at most 2 turns.' },
  /* foes: stances and wind-ups (breaking the owner's guard removes the fragile ones) */
  { id: 'coiled', name: 'Winding Up', kind: 'buff', maxStacks: 1, turns: 3, fragile: true, icon: 'tx_charge', text: 'A heavy move is coming on its next turn. Breaking its guard cancels it.' },
  { id: 'aegis_shield', name: 'Shard Shield', kind: 'buff', maxStacks: 1, turns: 4, takenMul: 0.4, fragile: true, icon: 'tx_guard', text: 'Takes 60% less damage until it rams, or until its guard breaks.' },
  { id: 'aloft', name: 'Aloft', kind: 'buff', maxStacks: 1, turns: 3, takenMul: 0.6, fragile: true, icon: 'evasion', text: 'Takes 40% less damage while it lines up the dive.' },
  { id: 'phased', name: 'Phased', kind: 'buff', maxStacks: 1, turns: 3, evade: true, fragile: true, icon: 'evasion', text: 'The next attack on it passes straight through.' },
  { id: 'mirrored', name: 'Mirror Aspect', kind: 'buff', maxStacks: 1, turns: 3, reflect: 0.35, fragile: true, icon: 'reversal', text: '35% of technique and signature damage is thrown back. Basic attacks pass.' },
  { id: 'oath_stance', name: 'Guard Stance', kind: 'buff', maxStacks: 1, turns: 2, riposte: 1.5, takenMul: 0.7, fragile: true, icon: 'reversal', text: 'Takes 30% less and answers the next attack that hurts it.' },
  { id: 'off_balance', name: 'Off Balance', kind: 'debuff', maxStacks: 1, turns: 2, takenMul: 1.3, icon: 'impact', text: 'Takes 30% more damage.' },
  { id: 'core_open', name: 'Core Open', kind: 'debuff', maxStacks: 1, turns: 2, takenMul: 1.45, icon: 'nova', text: 'Takes 45% more damage.' },
  /* foes: support (ends when whoever granted it is broken or defeated) */
  { id: 'rally', name: 'Rallied', kind: 'buff', maxStacks: 1, turns: 3, dmgMul: 1.25, spdMul: 1.15, bound: true, icon: 'nova', text: 'Hits 25% harder and moves 15% faster while its Cantor sings.' },
  { id: 'bastion', name: 'Bastion', kind: 'buff', maxStacks: 1, turns: 3, takenMul: 0.65, bound: true, icon: 'tx_guard', text: 'Takes 35% less damage while its Bulwark stands.' },
  { id: 'harmony', name: 'Harmony', kind: 'buff', maxStacks: 1, turns: 3, dmgMul: 1.2, bound: true, icon: 'nova', text: 'Hits 20% harder while the core holds the chord.' },
  /* foes on heroes */
  { id: 'gravity', name: 'Gravity', kind: 'debuff', maxStacks: 1, turns: 2, spdMul: 0.85, icon: 'tx_quake', text: '2 turns: 15% slower.' },
  { id: 'time_drag', name: 'Time Drag', kind: 'debuff', maxStacks: 1, turns: 2, spdMul: 0.75, icon: 'rift', text: '2 turns: 25% slower.' },
  { id: 'delayed_echo', name: 'Delayed Echo', kind: 'debuff', maxStacks: 1, turns: 1, delayed: { coef: 0.7, stat: 'pow', at: 'end', element: 'void' }, icon: 'rift', text: 'The blow returns at the end of your next turn. It cannot be dodged.' },
];
export const STATUSES: Record<string, StatusDef> = Object.fromEntries(list.map(s => [s.id, s]));
