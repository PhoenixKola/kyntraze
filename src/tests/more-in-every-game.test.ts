import { describe, expect, it } from 'vitest';
import { adviceFor, betterDifficulty } from '../arena/core/advice';
import type { MatchResult } from '../arena/core/results';
import { newStats, type PlayerStats } from '../arena/core/types';
import { DRILLS } from '../arena/core/drills';
import { recipeHint } from '../b22/recipeHint';
import { LEGENDARIES, eligibleLegendaries } from '../b22/legendary';
import { applyB22Result, blankB22, migrateB22, type B22RunResult } from '../b22/save';
import { buy, cap, fielded, newMatch, place, conservation } from '../convergence/core/match';
import { fillPlan, openPlaces } from '../convergence/core/fill';
import { supplyOf } from '../convergence/core/supply';
import { completeDeck } from '../legends/collection/complete';
import { MILESTONES, expand, ownedCount } from '../legends/collection/economy';
import { deckProblem } from '../legends/content/decks';
import { CARD } from '../legends/content/cards';
import { blankSave } from '../legends/save/save';
import { LEGENDS_HEROES, RULES } from '../legends/core/types';

const match = (mine: Partial<PlayerStats>, score: [number, number], mates = 0) =>
  ({
    score,
    winner: score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1,
    players: [
      { idx: 0, team: 0, stats: { ...newStats(), touches: 20, abilities: 3, passes: 1, tricks: 1, ...mine } },
      { idx: 1, team: 1, stats: { ...newStats(), touches: 20 } },
      ...Array.from({ length: mates }, (_, i) => ({ idx: 2 + i, team: 0, stats: newStats() })),
    ],
  }) as unknown as MatchResult;
describe('arena: advice after a match', () => {
  it('names the thing that cost most, always with a drill that exists, and stays silent after a sound match', () => {
    const got = [
      adviceFor(match({ ownGoals: 1 }, [0, 1]), 0),
      adviceFor(match({}, [0, 4]), 0),
      adviceFor(match({ shots: 6, shotsOn: 1 }, [1, 0]), 0),
      adviceFor(match({ touches: 3 }, [1, 0]), 0),
      adviceFor(match({ passes: 0 }, [1, 0], 1), 0),
      adviceFor(match({ abilities: 0 }, [1, 0]), 0),
      adviceFor(match({ tricks: 0 }, [1, 0]), 0),
    ].map(a => a?.drill);
    expect(got).toEqual(['saves', 'saves', 'strikes', 'boost_intercept', 'pass_receive', 'abilities_forms', 'perfect']);
    for (const d of got) expect(DRILLS.some(x => x.id === d)).toBe(true);
    expect(adviceFor(match({}, [2, 1]), 0)).toBeNull();
    expect(adviceFor(match({ passes: 0 }, [2, 1]), 0)).toBeNull();
  });
  it('offers another difficulty only after a one-sided score, and never past the ends', () => {
    expect(betterDifficulty(match({}, [4, 1]), 0, 'adept')).toBe('ascendant');
    expect(betterDifficulty(match({}, [0, 3]), 0, 'adept')).toBe('initiate');
    expect(betterDifficulty(match({}, [3, 1]), 0, 'adept')).toBeNull();
    expect(betterDifficulty(match({}, [9, 0]), 0, 'ascendant')).toBeNull();
    expect(betterDifficulty(match({}, [0, 9]), 0, 'initiate')).toBeNull();
  });
});
describe('rush: recipes and the run log', () => {
  it('following the hint to its end makes every recipe ready', () => {
    for (const l of LEGENDARIES) {
      const stacks: Record<string, number> = {};
      let last = null;
      for (const n of l.needs)
        for (let i = 0; i < n.stacks; i++) {
          last = recipeHint(l.hero, n.id, stacks, []);
          expect(last).not.toBeNull();
          stacks[n.id] = (stacks[n.id] ?? 0) + 1;
        }
      expect(last!.have).toBe(last!.need);
      expect(eligibleLegendaries(l.hero, stacks, []).some(x => x.id === l.id)).toBe(true);
    }
  });
  it('is silent for owned recipes and for recipes a banish has made impossible', () => {
    const l = LEGENDARIES[0],
      [a, b] = l.needs;
    expect(recipeHint(l.hero, a.id, {}, [l.id])?.name).not.toBe(l.name);
    expect(recipeHint(l.hero, a.id, {}, [], [b.id])?.name).not.toBe(l.name);
  });
  it('keeps the last twenty runs, newest first, through a reload, and older saves start empty', () => {
    const run = (i: number): B22RunResult => ({
      runId: `r${i}`,
      mode: 'classic',
      hero: 'kai',
      arena: 'gloam',
      party: 1,
      won: i % 2 === 0,
      seconds: 60 + i,
      kills: i,
      level: 3,
      score: 100 * i,
      cycle: 0,
      counters: {},
      relics: [],
      branches: [],
      legends: [],
      bosses: [],
      at: 1000 + i,
    });
    let s = blankB22();
    for (let i = 1; i <= 25; i++) s = applyB22Result(s, run(i)).save;
    s = applyB22Result(s, run(25)).save;
    const back = migrateB22(JSON.parse(JSON.stringify(s)));
    expect(back.log).toHaveLength(20);
    expect(back.log![0]).toMatchObject({ at: 1025, score: 2500, won: false, mode: 'classic', hero: 'kai' });
    expect(migrateB22({ ...JSON.parse(JSON.stringify(blankB22())), log: [{ mode: 'x' }, null, 4] }).log ?? []).toEqual([]);
  });
});
describe('convergence: free places and copies', () => {
  const start = () => {
    const m = newMatch(7);
    m.seats[0].aether = 60;
    m.seats[0].level = 4;
    for (let i = 0; i < 5; i++) buy(m, 0, i);
    return m;
  };
  it('fills every free place with different units, changes nothing by itself and breaks no rule', () => {
    const m = start(),
      s = m.seats[0],
      was = JSON.stringify(m),
      plan = fillPlan(m, 0);
    expect(JSON.stringify(m)).toBe(was);
    expect(openPlaces(m, 0)).toBe(plan.length);
    expect(plan.length).toBe(Math.min(cap(s), new Set(Object.values(s.pieces).map(p => p.def)).size));
    for (const x of plan) expect(place(m, 0, x.uid, { cell: x.cell }).ok).toBe(true);
    expect(fielded(s)).toBe(plan.length);
    expect(fillPlan(m, 0)).toEqual([]);
    expect(openPlaces(m, 0)).toBe(0);
    expect(conservation(m)).toBeNull();
  });
  it('counts what can be seen: every copy of yours, only the boards of rivals', () => {
    const m = start(),
      p = Object.values(m.seats[0].pieces)[0],
      mine = Object.values(m.seats[0].pieces).filter(x => x.def === p.def).length,
      foe = m.seats[1];
    foe.pieces[901] = { ...p, uid: 901, rank: 2, gear: [] };
    foe.bench[0] = 901;
    expect(supplyOf(m, 0, p.def)).toMatchObject({ mine, rivals: 0, seats: 0 });
    foe.bench[0] = null;
    foe.board[45] = 901;
    expect(supplyOf(m, 0, p.def)).toMatchObject({ mine, rivals: 3, seats: 1 });
  });
});
describe('legends: complete the deck', () => {
  const save = blankSave(),
    own = (id: string) => ownedCount(save, id);
  it('makes a legal deck from what a new player owns, for every hero and every pair', () => {
    for (const a of LEGENDS_HEROES)
      for (const b of LEGENDS_HEROES) {
        const deck = completeDeck({}, a === b ? [a] : [a, b], own, RULES.deckMin),
          list = expand(deck);
        expect(deckProblem(list), `${a} ${b}`).toBeNull();
        expect(list).toHaveLength(RULES.deckMin);
        for (const [id, n] of Object.entries(deck)) expect(n).toBeLessThanOrEqual(own(id));
        const low = list.filter(id => CARD[id].cost <= 2).length;
        expect(low, `${a} ${b} cheap cards`).toBeGreaterThanOrEqual(8);
      }
  });
  it('keeps every card already chosen and stops at the size asked for', () => {
    const chosen = { ren_champion: 1, ren_hammer: 2, n_ward: 1 },
      deck = completeDeck(chosen, ['ren'], own, RULES.deck);
    for (const [id, n] of Object.entries(chosen)) expect(deck[id]).toBeGreaterThanOrEqual(n);
    expect(expand(deck).length).toBeLessThanOrEqual(RULES.deck);
    expect(completeDeck(deck, ['ren'], own, expand(deck).length)).toEqual(deck);
  });
  it('the milestone for different heroes says the number it asks for', () => {
    const m = MILESTONES.find(x => x.id === 'all_heroes')!;
    expect(m.text).toContain('four different heroes');
    expect(m.progress(save)[1]).toBe(4);
  });
});
