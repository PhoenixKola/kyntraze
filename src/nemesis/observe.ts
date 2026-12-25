/** B67: what a rival may learn. Only RESOLVED, visible events enter the window (never uncommitted input, hidden cooldowns, UI choices or future RNG). The window is bounded in time and in length; adaptation decays and is reset when the encounter ends. */
import { HABITS, type Habit, RULES } from './types';

export interface Obs {
  t: number;
  h: Habit;
  w: number;
}
export interface Window {
  list: Obs[];
}
export const blankWindow = (): Window => ({ list: [] });
/** record one resolved event; weight is clamped so a single burst cannot saturate the window */
export function observe(w: Window, t: number, h: Habit, weight = 1): void {
  if (!(Number.isFinite(t) && (HABITS as readonly string[]).includes(h))) return;
  w.list.push({ t, h, w: Math.max(0, Math.min(2, weight)) });
  prune(w, t);
}
export function prune(w: Window, now: number): void {
  const cut = now - RULES.window;
  let i = 0;
  while (i < w.list.length && w.list[i].t < cut) i++;
  if (i) w.list.splice(0, i);
  if (w.list.length > RULES.windowMax) w.list.splice(0, w.list.length - RULES.windowMax);
}
/** 0..1 per habit: share of the recent window, faded by age, then capped so adaptation can never become a guaranteed counter */
export function habits(w: Window, now: number): Record<Habit, number> {
  const out: Record<Habit, number> = { linear: 0, ranged: 0, dash: 0, melee: 0, cast: 0 };
  let total = 0;
  for (const o of w.list) {
    if (now - o.t > RULES.window) continue;
    const age = Math.max(0, now - o.t),
      fade = Math.pow(RULES.adaptDecay, age);
    out[o.h] += o.w * fade;
    total += o.w * fade;
  }
  for (const h of HABITS) out[h] = total > 0.9 ? Math.min(RULES.adaptCap, out[h] / total) : out[h] / 4; // a thin sample counts for little
  return out;
}
