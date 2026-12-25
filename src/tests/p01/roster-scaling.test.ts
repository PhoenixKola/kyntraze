import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fixtureHero, quadHero } from '../characters/fixtures';
import { installFixtureHeroes } from '../characters/fixtureRuntime';
import { quiet } from '../b22util';
import { spawnEvent } from '../../sim/LivingFractures';
import { CLASSIC_PLAN, withLiving } from '../../b22/plan';
import { LEGACY_RUSH_KITS, hasLegacyRushKit, progressConfig, UNLOCK_ALL_PROGRESS } from '../../sim/heroProgress';
import { registerOverdrive, hasOverdrive } from '../../sim/HeroOverdrive';
import { registerUltimateTimeline } from '../../sim/UltimateSystem';
import { registerHeroCombat, hasHeroCombat } from '../../sim/heroRegistry';
import { migrateSave, type SaveV1 } from '../../sim/SaveSystem';
import { activeRegistry } from '../../characters/resolve';
import { NO_CONFIG } from '../../sim/RunConfig';
import type { HeroId } from '../../content/heroes';

const mature = (): SaveV1 =>
  migrateSave({
    version: 1,
    unlocks: { cometheart: true, stillfire: true, ren: true, sora: true, vex: true },
    b22: { renF2: true, soraF2: true, vexForms: [true, true] },
    earned: { astra: 2 },
  });
const runWith = (hero: string, save: SaveV1) =>
  quiet({ hero: hero as HeroId, config: { ...NO_CONFIG, ...progressConfig(save, hero as HeroId) } }).s;

describe('P01 closeout A26: one legacy-kit descriptor, generic progress for every other hero', () => {
  it('the legacy set names real published Rush heroes and is frozen at the launch four; every other Rush hero is generic', () => {
    const rush = activeRegistry()
      .forMode('rush')
      .map(c => c.id);
    for (const h of LEGACY_RUSH_KITS) expect(rush).toContain(h);
    expect([...LEGACY_RUSH_KITS]).toEqual(['kai', 'ren', 'sora', 'vex']);
    for (const h of rush.filter(h => !hasLegacyRushKit(h))) expect(hasOverdrive(h) && hasHeroCombat(h), h).toBe(true);
  });
  it('a mature save applies each legacy flag to its own hero only, and the earned stage to registered heroes', () => {
    const sv = mature();
    const ren = runWith('ren', sv),
      sora = runWith('sora', sv),
      astra = runWith('astra', sv),
      kai = runWith('kai', sv),
      vex = runWith('vex', sv);
    expect(ren.renF2).toBe(true);
    expect(ren.soraF2).toBe(false);
    expect(sora.soraF2).toBe(true);
    expect(sora.renF2).toBe(false);
    expect(astra.renF2 || astra.soraF2).toBe(false);
    expect(astra.heroFormUnlocked).toBe(true);
    expect(astra.earnedStage).toBe(2);
    expect(kai.heroFormUnlocked).toBe(false);
    expect(vex.b22.vex.forms).toEqual([true, true]);
    const fresh = migrateSave({});
    for (const h of ['kai', 'ren', 'sora', 'vex', 'astra']) {
      const s = runWith(h, fresh);
      expect(s.heroFormUnlocked || s.renF2 || s.soraF2, h).toBe(false);
    }
  });
  it("unlock-all progress opens every hero's forms without leaking a legacy flag onto another hero", () => {
    for (const h of ['kai', 'ren', 'sora', 'vex', 'astra']) {
      const s = quiet({ hero: h as HeroId, config: { ...NO_CONFIG, ...UNLOCK_ALL_PROGRESS } }).s;
      expect(s.renF2).toBe(h === 'ren');
      expect(s.soraF2).toBe(h === 'sora');
      expect(s.heroFormUnlocked).toBe(h !== 'kai');
    }
  });
  it('legacy heroes cannot be re-registered through the generic extension points', () => {
    const spec = {
      duration: 5,
      perHit: 1,
      perKill: 1,
      window: 1,
      windowHits: 5,
      dmgMul: 1.1,
      speedMul: 1.1,
      startEvent: 'x:a' as const,
      endEvent: 'x:b' as const,
    };
    for (const h of LEGACY_RUSH_KITS) {
      expect(() => registerOverdrive(h, spec)).toThrow(/already registered/);
      expect(() => registerUltimateTimeline(h, { dur: () => 1, update: () => undefined })).toThrow(/already registered/);
      expect(() => registerHeroCombat(h, { auto: () => undefined, q: () => false, e: () => false, r: () => false } as never)).toThrow(
        /already registered/,
      );
    }
  });
});

describe('P01 closeout A26: synthetic heroes go through the generic paths without new named branches', () => {
  let restore: () => void;
  beforeAll(() => {
    restore = installFixtureHeroes([fixtureHero, quadHero]);
  });
  afterAll(() => restore());
  it('normal saves never accept a synthetic id; an explicit stage still reaches the run through the generic path, and legacy fields never apply', () => {
    const sv = migrateSave({
      version: 1,
      unlocks: { ren: true },
      b22: { renF2: true },
      earned: { 'fixture-quad': 3, 'fixture-hero': 1, ren: 2 },
    });
    expect(sv.earned?.['fixture-quad']).toBeUndefined();
    expect(sv.earned?.ren).toBeUndefined();
    const q = runWith('fixture-quad', { ...sv, earned: { 'fixture-quad': 3 } } as SaveV1);
    expect(q.earnedStage).toBe(3);
    expect(q.heroFormUnlocked).toBe(true);
    expect(q.renF2).toBe(false);
    expect(hasLegacyRushKit('fixture-quad')).toBe(false);
    expect(hasHeroCombat('fixture-hero')).toBe(true);
  });
  const echo = (hero: string) => {
    const { s } = quiet({ hero: hero as HeroId, seed: 12, plan: withLiving(CLASSIC_PLAN) });
    return { e: spawnEvent(s, 'echo', { x: 1100, y: 700 }), s };
  };
  it('Living Fractures: a shipped hero meets its own echo (control)', () => {
    expect(echo('ren').e?.hero).toBe('ren');
  });
  it('Living Fractures: a synthetic hero without an authored trial gets no echo instead of a crash', () => {
    const r = echo('fixture-hero');
    expect(r.e).toBeNull();
    expect(r.s.lf).toBeTruthy();
  });
});
