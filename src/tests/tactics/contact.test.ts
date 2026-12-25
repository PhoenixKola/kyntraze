import { describe, expect, it } from 'vitest';
import { ABILITY_LIST, ENEMIES } from '../../tactics/content';
import { CONTACT } from '../../tactics/presentation/contactTimes';

describe('measured contacts', () => {
  it('every hero strike and every foe strike that can be answered has a measured first contact', () => {
    const strikes = ABILITY_LIST.filter(
      a =>
        ['attack', 'technique', 'signature', 'ultimate', 'link'].includes(a.kind) &&
        a.hits.length &&
        a.owner !== 'enemy' &&
        !Object.values(ENEMIES).some(e => e.abilities.includes(a.id)),
    ).map(a => a.id);
    expect(strikes.filter(id => !(id in CONTACT))).toEqual([]);
    for (const [id, ms] of Object.entries(CONTACT)) {
      expect(ms, id).toBeGreaterThan(40);
      expect(ms, id).toBeLessThan(6000);
    }
  });
});
