/** How the player's answers to incoming blows were timed over a battle, and the one sentence worth saying about it afterwards. */
import type { Answer } from './BattleController';

export interface Timing {
  blows: number;
  perfect: number;
  early: number;
  late: number;
  /** no press at all */ none: number;
}
export const blankTiming = (): Timing => ({ blows: 0, perfect: 0, early: 0, late: 0, none: 0 });
export function noteTiming(t: Timing, a: Answer) {
  if (a.kind === 'strike') return;
  t.blows++;
  if (a.off === 'on') t.perfect++;
  else t[a.off]++;
}
export function timingWords(t: Timing): string | null {
  if (t.blows < 3) return null;
  const worst = Math.max(t.early, t.late, t.none);
  if (t.perfect >= t.blows * 0.6) return `Sharp timing: ${t.perfect} of ${t.blows} blows met exactly on the beat.`;
  if (worst < 2) return `You met ${t.perfect} of ${t.blows} blows exactly on the beat.`;
  if (t.none === worst) return `${t.none} of ${t.blows} blows landed without an answer. Dodge or parry as the ring turns gold.`;
  return t.early === worst
    ? `You pressed too early on ${t.early} of ${t.blows} blows. Wait until the ring turns gold.`
    : `You pressed too late on ${t.late} of ${t.blows} blows. Press the moment the ring turns gold.`;
}
