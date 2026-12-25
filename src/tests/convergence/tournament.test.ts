import { describe, expect, it } from 'vitest';
import { conservation, RULES } from '../../convergence/core/match';
import {
  autoHuman,
  finishRound,
  isOver,
  newTournament,
  playRound,
  standings,
  spectateToEnd,
  replayFight,
  type Tournament,
} from '../../convergence/core/tournament';
import type { Difficulty, BotProfile } from '../../convergence/core/ai';

/** a full match with seat 0 played by a bot too */
export function runAll(seed: number, d: Difficulty, human: BotProfile, mixed?: Difficulty[]): Tournament {
  const t = newTournament(seed, d, 'gloam', mixed);
  let guard = 0;
  while (!isOver(t) && guard++ < 40) {
    autoHuman(t, human);
    playRound(t, null);
    if (t.match.phase === 'combat') finishRound(t);
    const bad = conservation(t.match);
    if (bad) throw new Error(`seed ${seed} round ${t.match.round}: ${bad}`);
  }
  return t;
}

describe('B59 tournament', () => {
  it('plays a complete 8-seat match in bounded rounds with a conserved pool', () => {
    const t = runAll(12345, 'adept', { difficulty: 'adept', personality: 'flex' });
    expect(isOver(t)).toBe(true);
    expect(t.match.round).toBeLessThanOrEqual(RULES.maxRounds);
    expect(t.match.placements).toHaveLength(8);
    expect(new Set(t.match.placements).size).toBe(8);
    expect(standings(t).map(s => s.seat)).toEqual(t.match.placements);
    expect(t.reports.flatMap(r => r.why ?? [])).toEqual([]);
  });
  it('is deterministic for a seed', () => {
    const a = runAll(777, 'ascendant', { difficulty: 'ascendant', personality: 'saver' }),
      b = runAll(777, 'ascendant', { difficulty: 'ascendant', personality: 'saver' });
    expect(a.match.placements).toEqual(b.match.placements);
    expect(a.match.history.map(h => h.hash)).toEqual(b.match.history.map(h => h.hash));
  }, 60000);
  it('replays every fight of a round to its stored hash', () => {
    const t = newTournament(99, 'adept');
    autoHuman(t, { difficulty: 'adept', personality: 'tempo' });
    playRound(t, null);
    for (const f of t.match.fights) {
      const o = t.match.outcome!.find(x => x.a === f.a && x.b === f.b && x.neutral === f.neutral)!;
      expect(replayFight(f).hash).toBe(o.hash);
    }
  });
  it('lets a spectator finish a match after the human is gone', () => {
    const t = newTournament(5, 'initiate');
    t.match.seats[0].integrity = 1;
    let n = 0;
    while (!t.match.seats[0].eliminated && n++ < 30) {
      playRound(t, null);
      finishRound(t);
    }
    spectateToEnd(t);
    expect(isOver(t)).toBe(true);
    expect(t.match.placements).toHaveLength(8);
  });
  it('never damages the echoed original and never rewards the echo', () => {
    const t = newTournament(31, 'adept');
    for (let k = 0; k < 6; k++) {
      t.match.seats[1 + k].integrity = 0;
      t.match.seats[1 + k].eliminated = true;
    }
    t.match.seats[7].integrity = 40;
    t.match.seats[7].eliminated = false;
    const before = t.match.seats[7].integrity;
    autoHuman(t, { difficulty: 'adept', personality: 'flex' });
    playRound(t, null);
    finishRound(t);
    const pv = t.match.history[t.match.history.length - 1];
    expect(pv).toBeTruthy();
    expect(t.match.seats[7].integrity).toBeLessThanOrEqual(before);
  });
  it('neutral rounds never eliminate a conductor', () => {
    const t = newTournament(8, 'initiate');
    autoHuman(t, { difficulty: 'initiate', personality: 'saver' });
    playRound(t, null);
    finishRound(t);
    expect(t.match.seats.every(s => !s.eliminated)).toBe(true);
    expect(t.match.history[0].kind).toBe('neutral');
  });
  it('plans every bot inside a bounded time and with no invalid action', () => {
    const t = newTournament(2024, 'ascendant');
    const t0 = performance.now();
    autoHuman(t, { difficulty: 'ascendant', personality: 'tempo' });
    playRound(t, null);
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(4000);
    expect(t.reports.flatMap(r => r.why ?? [])).toEqual([]);
  });
  it('runs mixed-difficulty tournaments legally', () => {
    const t = runAll(55, 'adept', { difficulty: 'adept', personality: 'flex' }, [
      'initiate',
      'initiate',
      'adept',
      'adept',
      'ascendant',
      'ascendant',
      'ascendant',
    ]);
    expect(isOver(t)).toBe(true);
    expect(t.match.placements).toHaveLength(8);
  });
});
