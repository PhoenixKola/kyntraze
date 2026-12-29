import { describe, expect, it } from 'vitest';
import { applyAction } from '../legends/core/engine';
import type { Action, State } from '../legends/core/types';
import { legalActions } from '../legends/core/board';
import { PUZZLES } from '../legends/tutorial/puzzles';
import { Solver, line, tell } from '../legends/tutorial/solver';

const go = (s: State, a: Action) => {
  const r = applyAction(s, a);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const play = (s: State) => {
  const words: string[] = [],
    solver = new Solver(s),
    round = s.round;
  for (const a of line(s, solver)) {
    while (s.priority !== 0 && s.phase !== 'over') s = go(s, solver.defend(s));
    words.push(tell(s, a));
    s = go(s, a);
  }
  while (s.priority !== 0 && s.phase !== 'over' && s.round === round) s = go(s, solver.defend(s));
  return { s, words };
};
describe('legends puzzles', () => {
  it('have their own ids and use every hero', () => {
    expect(new Set(PUZZLES.map(p => p.id)).size).toBe(PUZZLES.length);
    expect(new Set(PUZZLES.map(p => p.hero)).size).toBe(5);
  });
  it.each(PUZZLES)('$name can be won, and not by attacking at once', p => {
    const { state } = p.build(),
      solver = new Solver(state);
    expect(solver.wins(state)).toBe(true);
    expect(solver.looked).toBeLessThan(5000);
    const rush = legalActions(state, 0).filter(a => a.type === 'attack');
    expect(rush.length).toBeGreaterThan(0);
    expect(rush.some(a => solver.wins(go(state, a)))).toBe(false);
    const { s, words } = play(state);
    expect(s.outcome?.winner, words.join(' > ')).toBe(0);
    expect(s.round).toBe(state.round);
  });
});
