import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dealtView } from '../bridge/dealtView';
import { damageEnemy } from '../sim/CombatSystem';
import type { Enemy } from '../sim/GameState';
import { asAuto } from '../sim/mastery/transient';
import { Simulation } from '../sim/Simulation';

function run() {
  const s = new Simulation(7).state,
    foe = { id: 901, kind: 'pursuer', x: 5000, y: 5000, hp: 100, maxHp: 100, radius: 17, mode: 'move', attackCd: 99 } as unknown as Enemy;
  s.enemies = [foe];
  return { s, foe };
}
describe('what your damage came from', () => {
  it('files each hit under what dealt it and counts only health really lost', () => {
    const { s, foe } = run();
    asAuto(s, () => damageEnemy(s, foe, 20));
    damageEnemy(s, foe, 10, { slot: 'q' });
    damageEnemy(s, foe, 5, { fx: true });
    damageEnemy(s, foe, 5, { fx: true, src: 'fam' });
    damageEnemy(s, foe, 500, { slot: 'none', kill: 'sig' });
    expect(dealtView(s).map(r => [r.id, r.dmg])).toEqual([
      ['v', 60],
      ['auto', 20],
      ['q', 10],
      ['extra', 5],
      ['fam', 5],
    ]);
    expect(dealtView(s)[0].part).toBeCloseTo(0.6);
  });
  it('is empty before the first hit, and every row has a key or an existing picture', () => {
    const { s } = run();
    expect(dealtView(s)).toEqual([]);
    s.dealtBy = { auto: 1, q: 1, e: 1, r: 1, v: 1, ult: 1, fam: 1, extra: 1 };
    for (const r of dealtView(s, 9)) expect(r.key ?? existsSync(`public/${r.art}`), r.id).toBeTruthy();
  });
});
