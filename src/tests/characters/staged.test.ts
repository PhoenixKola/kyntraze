import { describe, expect, it } from 'vitest';
import { PRODUCTION } from '../../characters/catalog';
import { createRegistry } from '../../characters/registry';
import { validateDefs } from '../../characters/validate';
import { fixtureHero } from './fixtures';
import { registerTacticsHero } from '../../tactics/content';
import { validateLegendsBundle } from '../../legends/content/register';
import { legendsFixture } from './legendsFixture';
import { characterFingerprint } from '../../characters/fingerprint';
import { activeRegistry } from '../../characters/resolve';

/** B65 may publish a hero in Rush and the Nexus first: a hero that declares only those modes needs no content in the others, and cannot be registered there. */
const ren = (id: string) => id.replace('fixture-hero', 'staged-hero');
const staged = {
  ...fixtureHero,
  id: 'staged-hero',
  order: 95,
  status: 'published' as const,
  forms: fixtureHero.forms.map(f => ({ ...f, id: ren(f.id) })),
  companion: {
    ...fixtureHero.companion,
    id: 'staged-pet',
    appearances: fixtureHero.companion.appearances.map(a => ({ ...a, form: ren(a.form) })),
  },
  fusion: { ...fixtureHero.fusion, id: 'staged-fusion', forms: [] },
  abilities: fixtureHero.abilities.map(ren),
  modes: { rush: { role: 'action-hero' as const }, nexus: { role: 'avatar' as const } },
  staged: Object.fromEntries(
    ['tactics', 'legends', 'convergence', 'beasts', 'arena'].map(m => [m, 'authored bundle arrives in the follow-up batch']),
  ),
};
describe('B64.2 staged mode participation', () => {
  const reg = createRegistry([...PRODUCTION, staged as never]);
  it('a Rush + Nexus hero appears in those two modes only and in no other roster, hash or picker source', () => {
    expect(reg.forMode('rush').map(c => c.id)).toContain('staged-hero');
    expect(reg.forMode('nexus').map(c => c.id)).toContain('staged-hero');
    for (const m of ['tactics', 'legends', 'convergence', 'beasts', 'arena'] as const) {
      expect(reg.forMode(m).map(c => c.id)).not.toContain('staged-hero');
      expect(characterFingerprint(m, reg)).toBe(characterFingerprint(m, createRegistry([...PRODUCTION])));
    }
    expect(characterFingerprint('rush', reg)).not.toBe(characterFingerprint('rush', createRegistry([...PRODUCTION])));
  });
  it('the other modes refuse to register content for it (no incomplete or fake bundle can be published)', () => {
    expect(() =>
      registerTacticsHero(
        {
          hero: {
            id: 'staged-hero',
            name: 'S',
            title: 'S',
            role: 'S',
            rank: 0,
            stats: { atk: 1, pow: 1, def: 1, spd: 1, crit: 0 },
            maxHp: 1,
            forms: [],
          },
          abilities: [],
          ultimate: {} as never,
          milestones: [],
        },
        reg as never,
      ),
    ).toThrow(/not a party recruit/);
    const b = legendsFixture();
    b.hero = 'staged-hero';
    expect(validateLegendsBundle(b, reg as never).join()).toMatch(/not a Legends champion/);
    expect(
      activeRegistry()
        .forMode('rush')
        .map(c => c.id),
    ).not.toContain('staged-hero'); // production is unaffected
  });
  it('the validator accepts the staged definition only with an explicit reason for every omitted mode', () => {
    const bare = { ...staged, staged: undefined };
    expect(validateDefs([...PRODUCTION, bare as never]).filter(i => i.hero === 'staged-hero').length).toBe(5);
    expect(
      validateDefs([...PRODUCTION, { ...staged, staged: { ...staged.staged, arena: 'x' } } as never]).some(i => /reason/.test(i.message)),
    ).toBe(true);
    expect(
      validateDefs([...PRODUCTION, { ...staged, modes: { ...staged.modes, arena: { role: 'athlete' } } } as never]).some(i =>
        /both declared and staged/.test(i.message),
      ),
    ).toBe(true);
    const issues = validateDefs([...PRODUCTION, staged as never]).filter(i => i.hero === 'staged-hero');
    expect(issues.map(i => i.message)).toEqual([]);
  });
});
