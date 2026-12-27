import { describe, expect, it } from 'vitest';
import { healPlan, healTeam, sortStorage } from '../../beasts/core/care';
import { makeCreature, newJournal } from '../../beasts/core/progress';
import { maxHp } from '../../beasts/core/stats';

const team = () => {
  const j = newJournal('T');
  j.team = [5, 12, 20].map(l => makeCreature(j, 'cinderling', l, j.zone));
  j.items = {};
  return j;
};
describe('heal team', () => {
  it('heals from the bag, wakes the fallen with a seed and never spends on a scratch', () => {
    const j = team(),
      [a, b, c] = j.team;
    a.hp = 0;
    b.hp = Math.floor(maxHp(b) * 0.5);
    c.hp = maxHp(c) - 1;
    j.items = { seed: 1, draught: 5, tonic: 5 };
    const plan = healPlan(j);
    expect(plan.count.seed).toBe(1);
    expect(plan.uses.some(u => u.uid === c.uid)).toBe(false);
    healTeam(j);
    expect(a.hp).toBeGreaterThan(maxHp(a) * 0.89);
    expect(b.hp).toBeGreaterThan(maxHp(b) * 0.89);
    expect(j.items.seed).toBeUndefined();
    expect(healPlan(j).uses).toEqual([]);
  });
  it('uses what there is and stops; without a seed the fallen stay down', () => {
    const j = team();
    for (const c of j.team) c.hp = 1;
    j.team[0].hp = 0;
    j.items = { tonic: 1 };
    healTeam(j);
    expect(j.team[0].hp).toBe(0);
    expect(j.items.tonic).toBeUndefined();
    for (const c of j.team) expect(c.hp).toBeLessThanOrEqual(maxHp(c));
  });
});
it('storage: newest first by default, sorted and searched without touching the journal', () => {
  const j = team(),
    list = j.team.map((c, i) => ({ ...c, nick: ['Zed', '', 'Abe'][i], bond: [3, 9, 6][i] })),
    was = structuredClone(list);
  const levels = (o: 'new' | 'level' | 'bond' | 'name', q = '') => sortStorage(list, o, q).map(c => c.level);
  expect(levels('new')).toEqual([20, 12, 5]);
  expect(levels('level')).toEqual([20, 12, 5]);
  expect(levels('bond')).toEqual([12, 20, 5]);
  expect(levels('name')).toEqual([20, 12, 5]);
  expect(levels('new', ' zE')).toEqual([5]);
  expect(levels('new', 'cinder')).toHaveLength(3);
  expect(list).toEqual(was);
});
