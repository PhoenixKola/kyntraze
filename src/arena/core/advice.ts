/** What a finished match says about the player: the one thing worth practising, and whether another difficulty would make a closer game. */
import type { MatchResult } from './results';
import type { Difficulty } from './types';

export interface Advice {
  text: string;
  drill: string;
}
export function adviceFor(r: MatchResult, seat: number): Advice | null {
  const me = r.players.find(p => p.idx === seat);
  if (!me) return null;
  const s = me.stats,
    lost = r.winner >= 0 && r.winner !== me.team,
    against = r.score[me.team === 0 ? 1 : 0],
    most = Math.max(...r.players.map(p => p.stats.touches));
  if (s.ownGoals > 0) return { text: 'You put one into your own goal. Clear the core to the sides, not across it.', drill: 'saves' };
  if (lost && against >= 3 && s.saves === 0)
    return { text: `They scored ${against} and you made no save. Drop back when they have the core.`, drill: 'saves' };
  if (lost && s.saves >= 1 && against >= 2)
    return { text: 'Their shots came straight at you. Press the magnet key as one arrives and it flies back.', drill: 'perfect_block' };
  if (s.shots >= 4 && s.shotsOn / s.shots < 0.4)
    return { text: `${s.shotsOn} of your ${s.shots} shots were on target. Hold the strike a moment longer and aim.`, drill: 'strikes' };
  if (most >= 10 && s.touches < most * 0.35)
    return {
      text: `You touched the core ${s.touches} times, the busiest player ${most}. Boost to where it will be.`,
      drill: 'boost_intercept',
    };
  if (r.players.some(p => p.team === me.team && p.idx !== seat) && s.passes === 0 && !(s.goals >= 3))
    return { text: 'You completed no pass. A teammate in space is often the shorter way to goal.', drill: 'pass_receive' };
  if (s.abilities === 0) return { text: 'You used no ability. Each one can win a core you would miss.', drill: 'abilities_forms' };
  if (s.tricks === 0)
    return {
      text: 'You landed no trick. Letting a held strike go on its bright mark is the easiest one, and it hits harder.',
      drill: 'perfect',
    };
  return null;
}
const STEPS: readonly Difficulty[] = ['initiate', 'adept', 'ascendant'];
/** a better match for the player after a one-sided score, or null */
export function betterDifficulty(r: MatchResult, seat: number, now: Difficulty): Difficulty | null {
  const team = r.players.find(p => p.idx === seat)?.team;
  if (team === undefined || r.winner < 0 || Math.abs(r.score[0] - r.score[1]) < 3) return null;
  return STEPS[STEPS.indexOf(now) + (r.winner === team ? 1 : -1)] ?? null;
}
