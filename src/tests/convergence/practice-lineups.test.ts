import { describe, expect, it } from 'vitest';
import { LINEUPS } from '../../convergence/content/practice';
import { UNIT } from '../../convergence/content/units';
import { simulate } from '../../convergence/core/battle';
import { CELLS, isNear } from '../../convergence/core/hex';

describe('practice line-ups', () => {
  it.each(LINEUPS.map(l => [l.id, l] as const))('%s stands on the board and fights to a result', (_, l) => {
    const units = l.make(),
      cells = units.map(u => u.cell);
    expect(new Set(cells).size).toBe(units.length);
    for (const u of units) {
      expect(UNIT[u.def], u.def).toBeTruthy();
      expect(u.cell).toBeGreaterThanOrEqual(0);
      expect(u.cell).toBeLessThan(CELLS);
      expect(isNear(u.cell)).toBe(u.side === 0);
    }
    expect(simulate(units, 7).events.length).toBeGreaterThan(20);
  });
  it('the full board has eight units on each side', () => {
    const units = LINEUPS.find(l => l.id === 'full')!.make();
    expect([0, 1].map(s => units.filter(u => u.side === s).length)).toEqual([8, 8]);
  });
});
