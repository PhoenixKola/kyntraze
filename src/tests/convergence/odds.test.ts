import { describe, expect, it } from 'vitest';
import { autoHuman, finishRound, isOver, newTournament, playRound } from '../../convergence/core/tournament';
import { battleSpecs } from '../../convergence/core/match';
import { BOUTS, practise, verdictOf, type Odds } from '../../convergence/core/odds';

const flex = { difficulty: 'adept', personality: 'flex' } as const;
const last = (g: Iterable<Odds>) => [...g].at(-1) ?? null;

describe('practice fights', () => {
  it('leave the match exactly as it was and say the same twice', () => {
    const t = newTournament(77, 'adept', 'gloam');
    autoHuman(t, flex);
    const before = JSON.stringify(t.match),
      a = last(practise(battleSpecs(t.match)));
    expect(a?.fought).toBe(BOUTS);
    expect(last(practise(battleSpecs(t.match)))).toEqual(a);
    expect(JSON.stringify(t.match)).toBe(before);
  });
  it('say nothing about an empty board', () => {
    expect(last(practise(battleSpecs(newTournament(77, 'adept', 'gloam').match)))).toBeNull();
  });
  it('are a fair guide: "favoured" mostly wins and "outmatched" mostly loses', () => {
    const tab = { favoured: [0, 0], even: [0, 0], behind: [0, 0] };
    for (let seed = 1; seed <= 6; seed++) {
      const t = newTournament(seed * 77, 'adept', 'gloam');
      while (!isOver(t) && !t.match.seats[0].eliminated) {
        autoHuman(t, flex);
        const o = last(practise(battleSpecs(t.match))),
          r = playRound(t, 0);
        if (o && r) {
          tab[verdictOf(o)][0]++;
          if (r.winner === 0) tab[verdictOf(o)][1]++;
        }
        finishRound(t);
      }
    }
    expect(tab.favoured[1] / tab.favoured[0]).toBeGreaterThan(0.7);
    expect(tab.behind[1] / tab.behind[0]).toBeLessThan(0.3);
  });
});
