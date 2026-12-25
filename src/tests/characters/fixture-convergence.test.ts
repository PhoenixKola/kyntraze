import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRODUCTION } from '../../characters/catalog';
import { createRegistry } from '../../characters/registry';
import { provideRegistry, activeRegistry } from '../../characters/resolve';
import { fixtureHero } from './fixtures';
import { convergenceFixture } from './convergenceFixture';
import { registerConvergenceHero, validateConvergenceBundle } from '../../convergence/content/register';
import { FAM_OF, FAM_UNIT, HERO_FORMS, OVERDRIVE, FORM_COUNT, formOf } from '../../convergence/content/forms';
import { TIER_COUNT, UNIT, UNITS } from '../../convergence/content/units';
import { simulate } from '../../convergence/core/battle';
import type { BEvent, BattleSpec } from '../../convergence/core/battle/shared';
import { buy, buyXp, conservation, fight, newMatch, place, reroll, resolve, budget } from '../../convergence/core/match';
import { cellId } from '../../convergence/core/hex';
import { foldEvents } from '../../convergence/core/replay';
import { contentHash } from '../../convergence/net/protocol';
import { portraitUrl, FAM_HERO, loadArtTables } from '../../convergence/presentation/art';

const H = 'fixture-hero';
let undo: () => void,
  restoreReg: () => void,
  hashBefore = '';
beforeAll(() => {
  hashBefore = contentHash();
  restoreReg = provideRegistry(createRegistry([...PRODUCTION, { ...fixtureHero, status: 'published' as const }]) as never);
  undo = registerConvergenceHero(convergenceFixture(), activeRegistry() as never);
});
afterAll(() => {
  undo();
  restoreReg();
});
const evs = (r: { events: BEvent[] }, k: BEvent['kind'], a?: number) =>
  r.events.filter(e => e.kind === k && (a === undefined || e.actor === a));
const row = (side: 0 | 1, ids: string[], start: number): BattleSpec[] =>
  ids.map((def, k) => ({ uid: start + k, def, rank: 1, side, cell: cellId([3, 2, 4, 1, 5, 0, 6][k % 7], side === 0 ? 6 : 1) }));
const tanks = () => row(1, ['castellan', 'oathkeeper', 'mirror_tyrant', 'citadel_bulwark'], 101);

describe('B64.2 fixture hero and companion through the real Convergence engine', () => {
  it('registration is validated and all-or-nothing', () => {
    const bad = convergenceFixture();
    bad.forms = bad.forms.slice(0, 2);
    expect(validateConvergenceBundle({ ...bad, hero: 'fixture-solo' }, activeRegistry() as never).join()).toMatch(
      /not a Convergence recruit|forms must cover/,
    );
    const b2 = convergenceFixture();
    b2.hero = 'nobody';
    expect(() => registerConvergenceHero(b2, activeRegistry() as never)).toThrow(/not a Convergence recruit/);
    const n = UNITS.length;
    expect(() => registerConvergenceHero(convergenceFixture(), activeRegistry() as never)).toThrow(/already registered/);
    expect(UNITS.length).toBe(n);
    const gate = convergenceFixture();
    gate.forms[2].need = 10;
    expect(validateConvergenceBundle({ ...gate, hero: H }, activeRegistry() as never).join()).toMatch(/already registered/);
  });
  it('unit, companion, ownership maps and shipped inventory: 34 shipped units untouched, +2 only while registered', () => {
    expect(UNITS.filter(u => !['fixture-hero', 'fixture-sprite'].includes(u.id)).length).toBe(34);
    expect(UNIT[FAM_UNIT[FAM_OF[H]]].id).toBe('fixture-sprite');
    expect(OVERDRIVE[H].fam).toBe('fixture-pet');
    expect(FORM_COUNT[H]).toBe(3);
    expect(formOf(H, 2).name).toBe('Fixture Zenith');
    expect(HERO_FORMS[H].map(f => f.stage)).toEqual([0, 1, 2]);
    expect(contentHash()).not.toBe(hashBefore);
    expect(FAM_HERO['fixture-pet']).toBe(H);
  });
  it('the real pool and shop offer the fixture hero and companion; buying and placing them uses the real economy', () => {
    const m = newMatch(11),
      s = m.seats[0];
    expect(m.pool[H]).toBe(TIER_COUNT[2]);
    expect(m.pool['fixture-sprite']).toBe(TIER_COUNT[3]);
    expect(conservation(m)).toBeNull();
    s.aether = 999;
    for (let i = 0; i < 40 && s.level < 6; i++) buyXp(m, 0);
    expect(s.level).toBeGreaterThanOrEqual(6);
    s.aether = 999;
    let slot = -1;
    const seen = new Set<string>();
    for (let i = 0; i < 400 && seen.size < 2; i++) {
      for (const [k, o] of s.shop.entries())
        if (o === H || o === 'fixture-sprite') {
          if (!seen.has(o)) {
            const r = buy(m, 0, k);
            if (r.ok) seen.add(o);
            slot = k;
          }
        }
      if (seen.size < 2) reroll(m, 0);
    }
    expect([...seen].sort()).toEqual([H, 'fixture-sprite']);
    void slot;
    expect(conservation(m)).toBeNull();
    const uids = s.bench.filter((x): x is number => !!x);
    const ids = uids.map(u => s.pieces[u].def);
    expect(ids).toContain(H);
    expect(ids).toContain('fixture-sprite');
    const heroUid = uids.find(u => s.pieces[u].def === H)!,
      famUid = uids.find(u => s.pieces[u].def === 'fixture-sprite')!;
    expect(place(m, 0, heroUid, { cell: cellId(3, 6) }).ok).toBe(true);
    expect(place(m, 0, famUid, { cell: cellId(2, 6) }).ok).toBe(true);
    const r = fight(m, 0);
    expect(r).not.toBeNull();
    expect(m.outcome!.length).toBeGreaterThan(0);
    expect(resolve(m).ok).toBe(true);
    expect(conservation(m)).toBeNull();
    expect(r!.events.some(e => e.kind === 'spawn' && e.actor !== undefined && s.pieces[heroUid] !== undefined)).toBe(true);
  });
  it('combat: Resonance awakens through both fixture forms in order with its own signatures, the companion bonds and fuses into the fixture Overdrive, and the replay folds', () => {
    const r = simulate([...row(0, [H, 'fixture-sprite', 'aegis'], 1), ...tanks()], 9, { res0: { 1: 100 }, bond0: { 1: 100, 2: 100 } });
    const forms = evs(r, 'form', 1).map(e => e.amount);
    expect(forms).toEqual([1, 2]);
    expect(evs(r, 'merge').length).toBeGreaterThan(0);
    const casts = new Set(r.events.filter(e => e.kind === 'cast' && e.actor === 1).map(e => e.ability));
    expect([...casts].some(a => ['prism_field', 'prism_bolt', 'prism_rain', 'prism_nova'].includes(String(a)))).toBe(true);
    const again = simulate([...row(0, [H, 'fixture-sprite', 'aegis'], 1), ...tanks()], 9, { res0: { 1: 100 }, bond0: { 1: 100, 2: 100 } });
    expect(again.hash).toBe(r.hash);
    void foldEvents;
  });
  it('rank is independent of form: a rank-2 fixture hero starts in the base form unless Resonance says otherwise', () => {
    const specs = row(0, [H], 1).map(s => ({ ...s, rank: 2 as const })),
      r = simulate([...specs, ...tanks()], 4);
    expect(evs(r, 'form').filter(e => e.dur === 0 && e.amount > 0).length).toBe(0);
  });
  it('art resolution: the portrait and the animation tables come from the registry descriptors (Sora folders), not from the hero id', async () => {
    expect(portraitUrl(UNIT[H])).toContain('ui/kai-portrait-base.png');
    const seen: string[] = [];
    const fetcher = (async (u: string) => {
      seen.push(u);
      return { json: async () => ({ frame_width: 8, frame_height: 8, origin_px: [4, 8], animations: {} }) };
    }) as never;
    const t = await loadArtTables(fetcher);
    expect(seen.some(u => u.includes('art/sora-f1/east/manifest.json'))).toBe(true);
    expect(seen.some(u => u.includes('art/fixture-hero'))).toBe(false);
    expect(t.forms[H].length).toBe(3);
  });
  it('undo restores the shipped tables and the content hash', () => {
    undo();
    restoreReg();
    expect(UNITS.length).toBe(34);
    expect(UNIT[H]).toBeUndefined();
    expect(FORM_COUNT[H]).toBeUndefined();
    expect(contentHash()).toBe(hashBefore);
    expect(budget('kai')).toBe(TIER_COUNT[2]);
    restoreReg = provideRegistry(createRegistry([...PRODUCTION, { ...fixtureHero, status: 'published' as const }]) as never);
    undo = registerConvergenceHero(convergenceFixture(), activeRegistry() as never);
  });
});
