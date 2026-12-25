/** Starting, clearing and scoping the Mastery state; free of combat rules so that anything may call it. */
import type { GameState } from '../GameState';
import { makeMastery, blankChain } from './state';

export function initMastery(s: GameState) {
  if (s.plan.mastery) s.mastery = makeMastery();
}
/** form change, down, revive, stage change, reveal: nothing of a half-finished opportunity may leak across */
export function clearMasteryTransient(s: GameState) {
  const m = s.mastery;
  if (!m) return;
  m.rip = null;
  const lock = m.chain.lock;
  m.chain = blankChain();
  m.chain.lock = lock;
  m.cur = null;
  m.dashTick = -1;
  m.cueUntil = 0;
}
/* auto strikes never feed Mastery: the auto dispatchers and auto bolts run inside this */
export let autoDepth = 0;
export function asAuto<T>(s: GameState, fn: () => T): T {
  if (!s.mastery) return fn();
  autoDepth++;
  try {
    return fn();
  } finally {
    autoDepth--;
  }
}
