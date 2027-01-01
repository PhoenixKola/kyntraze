import { describe, expect, it } from 'vitest';
import { OPPONENTS } from '../../beasts/content/opponents';
import { replaceFainted, type BattleState } from '../../beasts/core/battle';
import {
  STORAGE_MAX,
  TEAM_MAX,
  addGift,
  addToRoster,
  defaultOptions,
  makeCreature,
  release,
  rosterFull,
  type Journal,
} from '../../beasts/core/progress';
import { GUARDIAN_CHARM, applyBattle, startJourney, wildBattle } from '../../beasts/core/session';
import { floorBattle, settleFloor, startClimb } from '../../beasts/core/tower';
import { loadFirstOptions, parseJournal, writeFirstOptions } from '../../beasts/save/save';

const journey = (): Journal => {
  const j = startJourney('Mira', 0, 'cinderling', 5);
  j.team = ['hearthmaw', 'reedling', 'zephyrlet'].map(id => makeCreature(j, id, 20, 'haven', 40));
  return j;
};
const fill = (j: Journal) => {
  while (!rosterFull(j)) addToRoster(j, makeCreature(j, 'reedling', 3, 'canopy'));
};
const over = (s: BattleState, winner: 0 | 1 | 'draw') => {
  s.phase = 'over';
  s.result = { winner, reason: 'defeat' };
  return s;
};
const wild = (j: Journal) => {
  const foe = makeCreature(j, 'zephyrlet', 20, 'canopy');
  return { s: wildBattle(j, foe, 1), ctx: { zone: 'canopy' as const, wildFoe: foe } };
};

describe('experience after a battle', () => {
  it('gives a creature that never stood on the field 70 percent, and a fighter the full amount', () => {
    const j = journey(),
      { s, ctx } = wild(j),
      xp = j.team.map(c => c.xp);
    const out = applyBattle(j, over(s, 0), ctx);
    const got = j.team.map((c, i) => c.xp - xp[i]);
    expect(j.team.every(c => c.level === 20)).toBe(true);
    expect(got[0]).toBe(out.xp);
    expect(got[1] / got[0]).toBeCloseTo(0.7, 1);
    expect(got[2]).toBe(got[1]);
    expect(out.rested).toEqual([j.team[1].uid, j.team[2].uid]);
  });
  it('counts a creature sent in for a fallen one as a fighter', () => {
    const j = journey(),
      { s, ctx } = wild(j);
    s.phase = 'replace';
    s.need = [[0], []];
    s.sides[0].fighters[0].fainted = true;
    s.sides[0].fighters[0].hp = 0;
    const next = replaceFainted(s, 0, 1).state;
    expect(applyBattle(j, over(next, 0), ctx).rested).toEqual([j.team[2].uid]);
  });
  it('takes coins for a defeat and none for a draw', () => {
    for (const [winner, left] of [
      [1, 900],
      ['draw', 1000],
    ] as const) {
      const j = journey(),
        { s, ctx } = wild(j);
      j.coins = 1000;
      const out = applyBattle(j, over(s, winner), ctx);
      expect(j.coins).toBe(left);
      expect(out.draw).toBe(winner === 'draw' ? true : undefined);
    }
  });
});

describe('gifts that come only once', () => {
  it('wait while team and storage are full, survive a save, and move in when a creature is released', () => {
    const j = journey();
    fill(j);
    const gift = makeCreature(j, 'stormsail', 10, 'gift');
    expect(addGift(j, gift)).toBe('waiting');
    const read = parseJournal(JSON.stringify(j));
    expect(read.ok && read.journal.waiting.map(c => c.uid)).toEqual([gift.uid]);
    expect(release(j, j.storage[0].uid)).toBe(true);
    expect(j.waiting).toEqual([]);
    expect(j.storage.at(-1)!.uid).toBe(gift.uid);
    expect([j.team.length, j.storage.length]).toEqual([TEAM_MAX, STORAGE_MAX]);
  });
  it('reads a journal from before creatures could wait', () => {
    const { waiting: _w, ...old } = JSON.parse(JSON.stringify(journey()));
    const read = parseJournal(JSON.stringify(old));
    expect(read.ok && read.journal.waiting).toEqual([]);
  });
  it('covers the rare partner of the tower', () => {
    const j = journey();
    fill(j);
    j.tower.run = startClimb(j);
    j.tower.run.floor = 10;
    const { gift } = settleFloor(j, over(floorBattle(j, j.tower.run, 1), 0)).prize!;
    expect(gift!.where).toBe('waiting');
    expect(j.waiting).toHaveLength(1);
  });
  it('covers the echo a trial gives', () => {
    const j = journey(),
      trial = OPPONENTS.find(o => o.kind === 'trial')!,
      { s } = wild(j);
    fill(j);
    const out = applyBattle(j, over(s, 0), { zone: 'haven', opponent: trial });
    expect(out.boundWhere).toBe('waiting');
    expect(j.waiting.map(c => c.uid)).toEqual([out.bound!.uid]);
  });
  it('every guardian gives a charm of its own', () => {
    const charms = Object.values(GUARDIAN_CHARM);
    expect(new Set(charms).size).toBe(charms.length);
  });
});

describe('options before the first journey', () => {
  it('are kept, and broken text falls back to the usual ones', () => {
    const m = new Map<string, string>(),
      kv = {
        getItem: (k: string) => m.get(k) ?? null,
        setItem: (k: string, v: string) => void m.set(k, v),
        removeItem: (k: string) => void m.delete(k),
      };
    expect(loadFirstOptions(kv, 'k')).toEqual(defaultOptions());
    writeFirstOptions(kv, { ...defaultOptions(), textSize: 'large', music: 0.2 }, 'k');
    expect(loadFirstOptions(kv, 'k')).toMatchObject({ textSize: 'large', music: 0.2 });
    m.set('k.options', '{oops');
    expect(loadFirstOptions(kv, 'k')).toEqual(defaultOptions());
  });
});
