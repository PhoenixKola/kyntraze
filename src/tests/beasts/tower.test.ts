import { describe, expect, it } from 'vitest';
import { canBeRare } from '../../beasts/content/campaign';
import { SPECIES } from '../../beasts/content/species';
import { chooseCommand, chooseReplacement } from '../../beasts/core/ai';
import { replaceFainted, resolveTurn, type BattleState } from '../../beasts/core/battle';
import { evolve, makeCreature, type Journal } from '../../beasts/core/progress';
import { Rng, hash32 } from '../../beasts/core/rng';
import { RARE_CHANCE, applyBattle, fixtureJournal, startJourney, wildBattle, wildCreature } from '../../beasts/core/session';
import { maxHp } from '../../beasts/core/stats';
import { floorBattle, floorFoe, isPrizeFloor, prizeOf, settleFloor, startClimb } from '../../beasts/core/tower';
import { parseJournal } from '../../beasts/save/save';

function play(s: BattleState, seed: number): BattleState {
  s.sides[0].skill = 2;
  for (let i = 0; i < 300 && s.phase !== 'over'; i++) {
    if (s.phase === 'replace') {
      for (const side of [0, 1] as const) if (s.need[side]) s = replaceFainted(s, side, chooseReplacement(s, side)).state;
      continue;
    }
    s = resolveTurn(s, [chooseCommand(s, 0, seed * 31 + i), chooseCommand(s, 1, seed * 17 + i)]).state;
  }
  return s;
}
const journey = (level: number, species: string[], seed = 5): Journal => {
  const j = startJourney('Mira', 0, 'cinderling', seed);
  j.team = species.map(id => makeCreature(j, id, level, 'haven', 40));
  return j;
};
const climb = (j: Journal) => {
  j.tower.run = startClimb(j);
  while (j.tower.run) {
    const { floor, seed } = j.tower.run;
    settleFloor(j, play(floorBattle(j, j.tower.run, hash32(seed, floor, 'b')), hash32(seed, floor)));
  }
  return j.tower.best;
};
const TEAMS: [number, string[]][] = [
  [5, ['cinderling']],
  [12, ['hearthmaw', 'reedling', 'zephyrlet']],
  [20, ['solcrest', 'veilray', 'thornweaver', 'stormsail']],
  [30, ['solcrest', 'tidemantle', 'canopy_king', 'nullmantis']],
];
describe('the Echo Tower', () => {
  it('is climbed for a while by any team, and by none for ever', () => {
    for (const [level, team] of TEAMS) {
      const best = Array.from({ length: 12 }, (_, i) => climb(journey(level, team, i + 1))),
        mean = best.reduce((a, b) => a + b, 0) / best.length;
      expect(mean, `level ${level}`).toBeGreaterThan(1.5);
      expect(Math.max(...best), `level ${level}`).toBeLessThan(40);
    }
  });
  it('never touches the creatures of the journey and always names the same foes', () => {
    const j = journey(12, ['hearthmaw', 'reedling', 'zephyrlet']),
      before = structuredClone(j.team);
    const run = startClimb(j);
    expect(floorFoe(run, 5)).toEqual(floorFoe(run, 5));
    climb(j);
    expect(j.team).toEqual(before);
  });
  it('gives breath between floors, a full rest and a prize on every fifth, and a rare partner on the tenth once', () => {
    const j = journey(30, ['solcrest', 'tidemantle', 'canopy_king', 'nullmantis']);
    j.tower.run = startClimb(j);
    const win = (hurt = 0.5) => {
      const run = j.tower.run!,
        s = floorBattle(j, run, 1);
      s.phase = 'over';
      s.result = { winner: 0, reason: 'defeat' };
      s.sides[0].fighters.forEach((f, i) => {
        f.hp = i === 3 ? 0 : Math.round(f.max.hp * hurt);
      });
      return settleFloor(j, s);
    };
    const first = win();
    expect(first.prize).toBeNull();
    const [a, , , fallen] = j.tower.run!.team;
    expect(a.hp).toBeGreaterThan(maxHp(a) * 0.6);
    expect(a.hp).toBeLessThan(maxHp(a));
    expect(fallen.hp).toBe(0);
    while (j.tower.run!.floor < 5) win();
    const coins = j.coins,
      fifth = win();
    expect(fifth.prize!.items).toEqual([['seal_great', 3]]);
    expect(j.coins).toBe(coins + fifth.prize!.coins);
    expect(j.tower.run!.team.every(c => c.hp === maxHp(c))).toBe(true);
    while (j.tower.run!.floor < 10) win();
    const { gift } = win().prize!;
    expect(gift!.creature.rare).toBe(true);
    expect(j.rares[gift!.creature.species]).toBe(1);
    expect(prizeOf(j, 10)).toMatchObject({ items: [], rare: false });
    expect(j.tower.best).toBe(10);
    expect([5, 10, 15].every(isPrizeFloor)).toBe(true);
  });
  it('keeps a climb in the journal, and reads journals that never heard of it', () => {
    const j = journey(12, ['hearthmaw', 'reedling']);
    j.tower.run = startClimb(j);
    j.tower.run.floor = 4;
    const back = parseJournal(JSON.stringify(j));
    expect(back.ok && back.journal.tower).toEqual(j.tower);
    const { tower: _t, rares: _r, ...old } = JSON.parse(JSON.stringify(j));
    const read = parseJournal(JSON.stringify(old));
    expect(read.ok && read.journal.tower).toEqual({ best: 0, run: null, paid: [] });
    expect(read.ok && read.journal.rares).toEqual({});
  });
  it('has nothing left to give when everything is unlocked', () => {
    const j = fixtureJournal();
    expect(j.tower.best).toBe(20);
    expect(prizeOf(j, 10).rare).toBe(false);
    expect(Object.keys(j.rares).length).toBe(SPECIES.filter(s => canBeRare(s.id)).length);
  });
});
describe('rare colours', () => {
  it('come about once in forty meetings, stay through a binding, a save and an evolution', () => {
    const j = startJourney('Mira', 0, 'cinderling', 3),
      n = 8000;
    let rare = 0;
    for (let i = 0; i < n; i++) if (wildCreature(j, 'canopy', new Rng(i))!.rare) rare++;
    expect(rare / n).toBeGreaterThan(RARE_CHANCE * 0.7);
    expect(rare / n).toBeLessThan(RARE_CHANCE * 1.3);
    const foe = { ...makeCreature(j, 'zephyrlet', 14, 'canopy'), rare: true as const },
      s = wildBattle(j, foe, 1);
    expect(s.sides[1].fighters[0].rare).toBe(true);
    s.phase = 'over';
    s.result = { winner: 0, reason: 'bound' };
    const out = applyBattle(j, s, { zone: 'canopy', wildFoe: foe });
    expect(out.bound!.rare).toBe(true);
    expect(j.rares).toEqual({ zephyrlet: 1 });
    const back = parseJournal(JSON.stringify(j));
    expect(back.ok && back.journal.team.at(-1)!.rare).toBe(true);
    evolve(j, j.team.at(-1)!);
    expect(j.rares).toEqual({ zephyrlet: 1, stormsail: 1 });
  });
});
