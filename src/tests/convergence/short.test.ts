import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../convergence/core/ai';
import { conservation, interest, xpToNext } from '../../convergence/core/match';
import { SHORT, doctrineAfter, neutralAt } from '../../convergence/core/pace';
import { awardMatch, blankProgress } from '../../convergence/core/progress';
import { autoHuman, finishRound, isOver, newTournament, playRound, type Tournament } from '../../convergence/core/tournament';
import { blankProfile, exportProfile, importProfile } from '../../convergence/save/save';
import { blankAcc, loadSuspended, suspend } from '../../convergence/save/suspended';

function play(seed: number, d: Difficulty = 'adept'): Tournament {
  const t = newTournament(seed, d, 'gloam', undefined, true);
  for (let i = 0; !isOver(t) && i < 40; i++) {
    autoHuman(t, { difficulty: d, personality: 'flex' });
    playRound(t, null);
    if (t.match.phase === 'combat') finishRound(t);
    const bad = conservation(t.match);
    if (bad) throw new Error(`seed ${seed} round ${t.match.round}: ${bad}`);
  }
  return t;
}
describe('the short tournament', () => {
  it('ends within twelve rounds with eight places and is the same again for the same seed', () => {
    const t = play(4242);
    expect(t.match.history.length).toBeLessThanOrEqual(SHORT.rounds);
    expect(new Set(t.match.placements).size).toBe(8);
    expect(t.reports.flatMap(r => r.why ?? [])).toEqual([]);
    expect(play(4242).match.placements).toEqual(t.match.placements);
  }, 60_000);
  it('brings encounters and doctrines sooner and pays more, and leaves the full tournament alone', () => {
    const at = (short?: true) => Array.from({ length: 12 }, (_, i) => i + 1).filter(round => neutralAt({ round, short }));
    expect(at(true)).toEqual([...SHORT.neutrals]);
    expect(at()).toEqual([1, 5, 9]);
    expect([2, 3, 5, 8, 9].filter(r => doctrineAfter({ round: 1, short: true }, r))).toEqual([2, 5, 9]);
    const long = newTournament(7),
      quick = newTournament(7, 'adept', 'aether', undefined, true);
    for (const t of [long, quick]) {
      playRound(t, null);
      finishRound(t);
    }
    expect(long.match.short).toBeUndefined();
    expect(quick.match.last!.income[0] - long.match.last!.income[0]).toBe(SHORT.income);
    expect(interest(quick.match.seats[0])).toBeGreaterThanOrEqual(0);
    expect(quick.match.seats[0].level).toBeGreaterThan(long.match.seats[0].level);
    expect(xpToNext(quick.match.seats[0])).toBeGreaterThan(0);
    expect(quick.id).not.toBe(long.id);
  });
  it('can be left and continued, and its result says that it was short', () => {
    const store = new Map<string, string>(),
      kv = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
      t = newTournament(11, 'adept', 'gloam', undefined, true);
    expect(suspend(kv, t, 'gloam', blankAcc())).toBe(true);
    expect(loadSuspended(kv)!.t.match.short).toBe(true);
    const rec = {
      id: t.id,
      seed: 11,
      difficulty: 'adept' as const,
      arena: 'gloam' as const,
      place: 2,
      rounds: 10,
      integrity: 0,
      wins: 5,
      losses: 3,
      heroes: [],
      bestUnit: null,
      topTrait: 'none',
      traitTiers: 0,
      damage: 1,
      rank3: 0,
      forms: 0,
      fusions: 0,
      ts: 1,
      field: [],
      short: true as const,
    };
    const p = { ...blankProfile(), progress: awardMatch(blankProgress(), rec).progress };
    expect(importProfile(exportProfile(p))!.progress.history[0].short).toBe(true);
  });
  it.runIf(process.env.CV_SHORT === '1')(
    'report',
    () => {
      const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(seed => {
        const t = play(seed * 311),
          m = t.match,
          ticks = m.history.reduce((n, h) => n + h.ticks, 0) / 20;
        return `rounds ${m.history.length} outs ${m.seats
          .filter(s => s.eliminated)
          .map(s => s.wins + s.losses)
          .join(
            ',',
          )} levels ${m.seats.map(s => s.level).join('')} hp ${m.seats.map(s => s.integrity).join(',')} fights ${ticks.toFixed(0)} s aether ${m.seats.map(s => s.aether).join(',')}`;
      });
      mkdirSync('test-results', { recursive: true });
      writeFileSync('test-results/cv-short.txt', rows.join('\n'));
    },
    200_000,
  );
});
