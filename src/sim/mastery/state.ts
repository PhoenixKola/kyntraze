/** B69: the per-fighter mastery state. Absent unless the run opted in (`plan.mastery`), so a Standard run never touches it. Everything is integer ticks and bounded lists; no wall clock. */
import type { Slot } from '../../b22/branches';
import { MR, type RipKind } from './rules';
import type { DojoState } from './dojo';

export type MasteryEvKind = 'evade' | 'link' | 'chain' | 'finisher' | 'riposte' | 'counter' | 'launch' | 'air' | 'land' | 'precision';
export interface MasteryEv {
  id: number;
  k: MasteryEvKind;
  t: number;
  x: number;
  y: number;
  n: number;
  tag?: string;
}
export interface Chain {
  step: 0 | 1 | 2 | 3;
  last: Slot | null;
  used: Slot[];
  at: number;
  tx: number;
  ty: number;
  lock: number;
}
export interface Riposte {
  kind: RipKind;
  until: number;
  minCast: number;
  bonus: number;
}
export interface MasteryStats {
  evades: number;
  links: number;
  chains: number;
  finishers: number;
  counters: number;
  launches: number;
  air: number;
  cancels: number;
}
export interface MasteryState {
  v: 1;
  /** tick the last dash began (-1 = none) and when the next perfect evade may be granted */ dashTick: number;
  evadeReady: number;
  /** bounded recent attack instances already rewarded */ ids: { k: string; t: number }[];
  rip: Riposte | null;
  chain: Chain;
  /** cast instance id of the latest cast per slot, and the latest instance each slot already fed into the chain */ castOf: Partial<
    Record<Slot, number>
  >;
  counted: Partial<Record<Slot, number>>;
  countedAt: Partial<Record<Slot, number>>;
  /** the cast whose confirmed hit would open a link */ cur: { id: number; slot: Slot; hit: boolean; launched: number } | null;
  /** the deferred payload that owns untagged hits until `until` */ own?: { slot: Slot; until: number; at: number } | null;
  nid: number;
  ev: MasteryEv[];
  cueKind: string;
  cueUntil: number;
  stats: MasteryStats;
  dojo?: DojoState;
}
export const blankStats = (): MasteryStats => ({
  evades: 0,
  links: 0,
  chains: 0,
  finishers: 0,
  counters: 0,
  launches: 0,
  air: 0,
  cancels: 0,
});
export const blankChain = (): Chain => ({ step: 0, last: null, used: [], at: -1e9, tx: 0, ty: 0, lock: -1 });
export const makeMastery = (): MasteryState => ({
  v: 1,
  dashTick: -1,
  evadeReady: 0,
  ids: [],
  rip: null,
  chain: blankChain(),
  castOf: {},
  counted: {},
  countedAt: {},
  cur: null,
  nid: 1,
  ev: [],
  cueKind: '',
  cueUntil: 0,
  stats: blankStats(),
});
export function pushEv(m: MasteryState, k: MasteryEvKind, t: number, x: number, y: number, n = 0, tag?: string) {
  m.ev.push({ id: m.nid++, k, t, x, y, n, ...(tag ? { tag } : {}) });
  if (m.ev.length > MR.evCap) m.ev.splice(0, m.ev.length - MR.evCap);
}
