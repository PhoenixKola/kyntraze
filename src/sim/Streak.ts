import type { GameState } from './GameState';
/** The knockout streak: kills in quick succession build it, and each mark calls every crystal on the field to the fighters. */
export interface Streak {
  n: number;
  until: number;
}
export const STREAK = { window: 2.5, show: 5, marks: [15, 30, 60], every: 50, pull: 820 } as const;
/** the highest mark a streak of `n` has reached (0 = none yet); past the listed ones every 50th knockout is a mark */
export function streakMark(n: number): number {
  if (n >= 100) return n - (n % STREAK.every);
  return Math.max(0, ...STREAK.marks.filter(m => n >= m));
}
export function countKill(s: GameState) {
  const k = s.streak && s.time <= s.streak.until ? s.streak : { n: 0, until: 0 };
  k.n++;
  k.until = s.time + STREAK.window;
  s.streak = k;
  if (streakMark(k.n) !== k.n) return;
  for (const p of s.pickups) p.pull = true;
}
/** the streak as the HUD shows it, or null while there is nothing worth showing */
export function liveStreak(s: GameState): { n: number; left: number } | null {
  const k = s.streak;
  return k && k.n >= STREAK.show && s.time <= k.until ? { n: k.n, left: (k.until - s.time) / STREAK.window } : null;
}
