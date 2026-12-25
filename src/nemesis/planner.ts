/** B67: the utility planner. Pure and deterministic: the same rival, tier, habits, ranges, cooldowns and RNG state always give the same move. A rival may misjudge (seeded), repeats are penalised, defence is capped, and a counter needs a visible cue because every move's windup is data. */
import { type MoveDef, type RivalDef, type Stage, type Tier, DECISION_DT, RULES, TIER_RULES, coreFor, type Habit } from './types';

export interface Pick {
  idx: number;
  id: string;
  why: string;
}
export interface PlanCtx {
  rival: RivalDef;
  tier: Tier;
  stage: Stage;
  dist: number;
  now: number;
  /** per move: seconds of cooldown left */ cd: readonly number[];
  habits: Readonly<Record<Habit, number>>;
  /** recent decisions, most recent last (indices into rival.moves) */ recent: readonly number[];
  lastDefense: number /** the assist is ready: its own timer elapsed and the companion is out */;
  assistReady: boolean;
  ultReady: boolean;
  roll(): number; // seeded, in [0,1)
}
const SPECIAL = new Set(['assist', 'ultimate', 'fusion']);
export const eligible = (m: MoveDef, c: PlanCtx) => c.stage >= m.from && !SPECIAL.has(m.role) && c.cd[c.rival.moves.indexOf(m)] <= 0;
/** how well the move's range band suits the current spacing: 1 inside, falling to 0 within ~140px outside */
export function rangeFit(m: MoveDef, stage: Stage, dist: number): number {
  const [lo, hi] = coreFor(m, stage).range;
  if (dist >= lo && dist <= hi) return 1;
  const miss = dist < lo ? lo - dist : dist - hi;
  return Math.max(0, 1 - miss / 140);
}
export function score(m: MoveDef, c: PlanCtx): number {
  const core = coreFor(m, c.stage),
    w = c.rival.ai.weight[m.id] ?? 1,
    fit = rangeFit(m, c.stage, c.dist);
  let habit = 0;
  for (const h of core.counters ?? []) habit += c.habits[h] ?? 0;
  const boost = 1 + Math.min(RULES.adaptCap, habit * c.rival.ai.habitGain) * (core.counters?.length ? 1 : 0);
  const idx = c.rival.moves.indexOf(m),
    n = c.recent.length,
    last = n ? c.recent[n - 1] : -1,
    prev = n > 1 ? c.recent[n - 2] : -1;
  const rep = idx === last ? 0.35 : idx === prev ? 0.7 : 1;
  const risk = m.role === 'defense' && c.now - c.lastDefense < RULES.defenseGap ? 0 : 1;
  return w * fit * boost * rep * risk;
}
/** the best moves by score; a tied score is broken by move order, never by object identity */
export function ranked(c: PlanCtx): { m: MoveDef; s: number }[] {
  return c.rival.moves
    .filter(m => eligible(m, c))
    .map(m => ({ m, s: score(m, c) }))
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || c.rival.moves.indexOf(a.m) - c.rival.moves.indexOf(b.m));
}
/** choose the next move; null means "close the distance first" (nothing is both ready and in range) */
export function choose(c: PlanCtx): Pick | null {
  const list = ranked(c);
  if (!list.length) return null;
  const t = TIER_RULES[c.tier];
  if (c.roll() < t.misjudge) {
    const all = c.rival.moves.filter(m => eligible(m, c));
    const m = all[Math.floor(c.roll() * all.length) % all.length];
    return { idx: c.rival.moves.indexOf(m), id: m.id, why: 'misjudged' };
  }
  const top = list.slice(0, Math.max(2, Math.round(1 + t.variety * 2)));
  let sum = 0;
  for (const x of top) sum += x.s;
  let r = c.roll() * sum;
  for (const x of top) {
    r -= x.s;
    if (r <= 0) return { idx: c.rival.moves.indexOf(x.m), id: x.m.id, why: x === top[0] ? 'best' : 'varied' };
  }
  const x = top[0];
  return { idx: c.rival.moves.indexOf(x.m), id: x.m.id, why: 'best' };
}
/** the seconds the rival waits between finishing a move and deciding: the tier's reaction delay, never faster than the decision cadence */
export const reactDelay = (tier: Tier) => Math.max(DECISION_DT, TIER_RULES[tier].delay);
