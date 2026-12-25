import { describe, expect, it } from 'vitest';
import { simulate } from '../../convergence/core/battle';
import { buildReport } from '../../convergence/core/report';

const sp = (uid: number, def: string, side: 0 | 1, cell: number, rank: 1 | 2 | 3 = 1) => ({ uid, def, rank, side, cell });
describe('combat report', () => {
  const specs = [sp(1, 'kai', 0, 38), sp(2, 'wyrmling', 0, 45), sp(11, 'aegis', 1, 10), sp(12, 'lancer', 1, 5)];
  const r = simulate(specs, 5, { form0: { 1: 3 }, bond0: { 1: 100 } }),
    rep = buildReport(r, specs);
  it('derives every figure from the tally and events', () => {
    for (const l of rep.lines) expect(l.dealt).toBe(r.tally[l.uid].dealt);
    expect(rep.topDamage?.dealt).toBe(Math.max(...rep.lines.map(l => l.dealt)));
    expect(rep.seconds).toBe(r.ticks / 20);
  });
  it('lists the fusion in the timeline, in tick order, and never invents one', () => {
    const merges = r.events.filter(e => e.kind === 'merge').length;
    expect(rep.timeline.filter(t => t.kind === 'fusion').length).toBe(merges);
    expect(rep.timeline.map(t => t.tick)).toEqual([...rep.timeline.map(t => t.tick)].sort((a, b) => a - b));
  });
  it('explains a loss only from real events and says nothing for a win', () => {
    const win = r.winner === 0;
    if (win) expect(rep.why).toEqual([]);
    else expect(rep.why.length).toBeGreaterThan(0);
    const lose = simulate([sp(1, 'scribe', 0, 38), sp(11, 'aegis', 1, 10, 3), sp(12, 'lancer', 1, 5, 3)], 9),
      lr = buildReport(lose, [sp(1, 'scribe', 0, 38), sp(11, 'aegis', 1, 10, 3), sp(12, 'lancer', 1, 5, 3)]);
    expect(lose.winner).toBe(1);
    expect(lr.why[0]).toMatch(/first to fall/);
    expect(lr.why.join(' ')).toMatch(/Your side dealt \d+ damage and took \d+/);
  });
});
