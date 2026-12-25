import { describe, expect, it } from 'vitest';
import { RIVALS } from '../nemesis/rivals';
import { validateRegistry } from '../nemesis/validate';
import { RIVAL_IDS, coreFor } from '../nemesis/types';
import { characters } from '../characters/catalog';

describe('B67 rival registry', () => {
  it('validates with no problems', () => {
    expect(validateRegistry()).toEqual([]);
  });
  it('has three distinct rivals that are not heroes or companions of the published roster', () => {
    expect(RIVAL_IDS.length).toBe(3);
    const heroIds = characters.published.map(c => c.id),
      famIds = characters.published.map(c => c.companion.id);
    for (const id of RIVAL_IDS) {
      expect(heroIds).not.toContain(id);
      expect(famIds).not.toContain(RIVALS[id].companion.id);
    }
    expect(new Set(RIVAL_IDS.map(i => RIVALS[i].palette.primary)).size).toBe(3);
  });
  it('every move family has meaningful per-form variants (geometry, timing or range, not only damage)', () => {
    for (const id of RIVAL_IDS)
      for (const m of RIVALS[id].moves) {
        if (m.role === 'fusion' || (m.role === 'ultimate' && !m.f2)) continue;
        const a = JSON.stringify(m.core.beats),
          b = JSON.stringify(coreFor(m, 2).beats),
          s0 = JSON.stringify(m.core.stance),
          s2 = JSON.stringify(coreFor(m, 2).stance);
        expect(
          a !== b ||
            s0 !== s2 ||
            coreFor(m, 2).recover !== m.core.recover ||
            JSON.stringify(coreFor(m, 2).root) !== JSON.stringify(m.core.root),
          `${id}.${m.id}`,
        ).toBe(true);
      }
  });
});
