import { describe, expect, it } from 'vitest';
import { simulate } from '../../convergence/core/battle';
import type { BattleSpec } from '../../convergence/core/battle/shared';
import { meterAt } from '../../convergence/core/meter';
import { UNITS } from '../../convergence/content/units';

const fight = (n: number) => {
  const pick = (k: number) => UNITS[(k * 7 + n * 5) % UNITS.length].id;
  const specs: BattleSpec[] = [0, 1, 2, 3, 4, 5].flatMap(k => [
    { uid: k + 1, def: pick(k), rank: (1 + (k % 3)) as 1 | 2 | 3, side: 0 as const, cell: 29 + k },
    { uid: k + 21, def: pick(k + 9), rank: (1 + (k % 2)) as 1 | 2, side: 1 as const, cell: 22 + k },
  ]);
  return { specs, r: simulate(specs, 900 + n) };
};
describe('live damage meter', () => {
  it("ends on exactly the battle's own tally, summons included", () => {
    let summons = 0;
    for (let n = 0; n < 24; n++) {
      const { specs, r } = fight(n),
        m = meterAt(r.events);
      summons += r.events.filter(e => e.kind === 'summon').length;
      for (const s of specs) {
        const t = r.tally[s.uid],
          x = m.get(s.uid) ?? { dealt: 0, taken: 0, healed: 0 };
        expect([x.dealt, x.taken, x.healed], `fight ${n} ${s.def}`).toEqual([t.dealt, t.taken, t.healed]);
      }
    }
    expect(summons).toBeGreaterThan(0);
  });
  it('only ever grows, and never shows a blow that has not landed', () => {
    const { r } = fight(3);
    let last = 0;
    for (let t = 0; t <= r.ticks; t += 10) {
      const sum = [...meterAt(r.events, t).values()].reduce((a, x) => a + x.dealt, 0);
      expect(sum).toBeGreaterThanOrEqual(last);
      expect(sum).toBe(r.events.filter(e => e.kind === 'hit' && e.tick <= t).reduce((a, e) => a + e.amount, 0));
      last = sum;
    }
  });
});
