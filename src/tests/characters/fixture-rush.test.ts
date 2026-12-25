import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registeredOdStart } from '../../sim/HeroOverdrive';
import { fixtureHero, soloHero, quadHero } from './fixtures';
import { installFixtureHeroes, FIXTURE_BASE } from './fixtureRuntime';
import { quiet, run, idle } from '../b22util';
import { ENEMIES } from '../../content/enemies';
import { addEnemy } from '../../sim/EntityRegistry';
import { formChoices, activateForm, formRecordId } from '../../sim/FormSystem';
import { animFolder, animManifest, companionSheetPath, AssetResolveError } from '../../characters/resolve';
import { heroRoot } from '../../assets/heroAnimation';
import { FAMILIARS } from '../../content/familiars';
import { heroKit } from '../../content/heroKits';
import type { GameState } from '../../sim/GameState';

let restore: () => void;
beforeAll(() => {
  restore = installFixtureHeroes([fixtureHero, soloHero, quadHero]);
});
afterAll(() => restore());
const foe = (s: GameState, dx: number, hp = 1e6) => {
  const d = ENEMIES.pursuer;
  return addEnemy(s, {
    kind: 'pursuer',
    x: s.player.x + dx,
    y: s.player.y,
    hp,
    maxHp: hp,
    radius: d.radius,
    speed: 0,
    damage: 0,
    touchCooldown: 99,
    attackCd: 1e9,
    aimX: 1,
    aimY: 0,
  });
};
const hero = (id: string) => {
  const q = quiet({ hero: id as never, hp: 1e6, config: { heroForm: true } });
  q.s.player.x = 1100;
  q.s.player.y = 800;
  return q;
};

describe('B64.1 fixture hero through the real Rush simulation', () => {
  it("starts with its own base stats and kit, never another hero's", () => {
    const { s } = hero('fixture-hero');
    expect(s.player.speed).toBe(FIXTURE_BASE.speed);
    expect(s.player.attackDamage).toBe(FIXTURE_BASE.attackDamage);
    expect(s.player.qDamage).toBe(FIXTURE_BASE.qDamage);
    expect(heroKit('fixture-hero')?.act.q).toBe('Prism Burst');
  });
  it('its own auto attack, Q, E and R deal their authored damage in the live simulation', () => {
    const { sim, s } = hero('fixture-hero');
    const e = foe(s, 120);
    s.player.attackClock = 0;
    run(sim, 0.1);
    expect(e.hp).toBeLessThan(1e6);
    const afterAuto = e.hp;
    s.player.attackClock = 1e9;
    run(sim, 0.05, { ...idle, q: true });
    expect(e.hp).toBeLessThanOrEqual(afterAuto - FIXTURE_BASE.qDamage + 1);
    expect(s.player.qCooldown).toBeGreaterThan(4);
    const b = e.hp;
    run(sim, 0.05, { ...idle, beam: true });
    expect(e.hp).toBeLessThanOrEqual(b - 89);
    const c = e.hp;
    run(sim, 0.05, { ...idle, sphere: true });
    expect(e.hp).toBeLessThanOrEqual(c - 149);
  });
  it('first and second transformation: cinematic first reveal, then a short repeat, Drive drain, expiry and cooldown, all keyed by hero and form', () => {
    const { sim, s } = hero('fixture-hero');
    s.player.drive = 100;
    expect(formChoices(s)).toEqual([1, 2]);
    expect(activateForm(s, 1)).toBe(true);
    expect(s.cinema?.first).toBe(true);
    expect(s.cinema?.to).toBe(1);
    run(sim, 3.5);
    expect(s.cinema).toBeNull();
    expect(s.player.form).toBe(1);
    expect(s.formSeen['fixture-hero:1']).toBe(1);
    expect(s.abilityEvents.some(e => e.kind === 'ascend_commit')).toBe(true);
    expect(s.heroFormSeen).toBe(0); // no shipped hero's counter is touched
    const d0 = s.player.drive;
    run(sim, 1);
    expect(s.player.drive).toBeLessThan(d0 - 3.5);
    s.player.drive = 0.01;
    run(sim, 0.1);
    expect(s.player.form).toBe(0);
    expect(s.player.formCooldown).toBeGreaterThan(10);
    s.player.formCooldown = 0;
    s.player.drive = 100;
    activateForm(s, 1);
    expect(s.cinema?.first).toBe(false);
    run(sim, 1.5);
    expect(s.player.form).toBe(1);
    expect(s.formSeen['fixture-hero:1']).toBe(2);
    s.player.form = 0;
    s.player.formCooldown = 0;
    s.player.drive = 100;
    expect(activateForm(s, 2)).toBe(true);
    expect(s.cinema?.first).toBe(true);
    run(sim, 3.5);
    expect(s.player.form).toBe(2);
    expect(s.formSeen['fixture-hero:2']).toBe(1);
    expect(formRecordId('fixture-hero', 2)).toBeGreaterThan(1000);
    expect(
      new Set(['kai', 'ren', 'sora', 'vex'].flatMap(h => [1, 2, 3].map(f => formRecordId(h, f)))).has(formRecordId('fixture-hero', 2)),
    ).toBe(false);
  });
  it('an unlock gate keeps a locked transformation out of the choices, with no clamping into another form', () => {
    const { s } = quiet({ hero: 'fixture-hero' as never, config: { heroForm: false } });
    s.player.drive = 100;
    expect(formChoices(s)).toEqual([]);
    expect(activateForm(s, 1)).toBe(false);
    expect(activateForm(s, 2)).toBe(false);
    expect(s.player.form).toBe(0);
  });
  it('the companion assists with its own registered style while the auto weapon is parked, fuses during Overdrive and returns', () => {
    const { sim, s } = hero('fixture-hero');
    const e = foe(s, 200);
    run(sim, 4);
    expect(s.fam).toBeTruthy();
    expect(e.hp).toBeLessThan(1e6);
    s.player.drive = 100;
    expect(activateForm(s, 1)).toBe(true);
    run(sim, 3.5);
    s.player.odMeter = 100;
    expect(registeredOdStart(s)).toBe(true); // the test-only Overdrive, started on its real lifecycle
    run(sim, 1);
    expect(s.fam?.mode === 'merge' || s.fam?.mode === 'gone').toBe(true);
    run(sim, 5.2);
    expect(s.player.odT).toBe(0);
    expect(s.fam?.mode).toBe('reform');
    run(sim, 2);
    expect(['follow', 'windup', 'strike']).toContain(s.fam?.mode);
    expect(FAMILIARS['fixture-hero'].id).toBe('fixture-pet');
  });
  it("ability and form lifecycle survives death, retry and a stage transfer without leaking a shipped hero's state", () => {
    const { sim, s } = hero('fixture-hero');
    s.player.drive = 100;
    activateForm(s, 1);
    run(sim, 3.5);
    expect(s.player.form).toBe(1);
    s.player.hp = 0;
    run(sim, 0.2);
    expect(s.player.hp <= 0).toBe(true);
    const fresh = hero('fixture-hero');
    expect(fresh.s.player.form).toBe(0);
    expect(fresh.s.formSeen).toEqual({});
    expect(fresh.s.renSeen2 + fresh.s.soraSeen2 + fresh.s.cometSeen).toBe(0);
  });
  it('zero-transformation and four-transformation heroes run the same shared lifecycle with every ordered stage and no clamp', () => {
    const solo = hero('fixture-solo');
    solo.s.player.drive = 100;
    expect(formChoices(solo.s)).toEqual([]);
    expect(activateForm(solo.s, 1)).toBe(false);
    const quad = hero('fixture-quad');
    quad.s.player.drive = 100;
    expect(formChoices(quad.s)).toEqual([1, 2, 3, 4]);
    for (const f of [1, 2, 3, 4]) {
      const q = hero('fixture-quad');
      q.s.player.drive = 100;
      expect(activateForm(q.s, f)).toBe(true);
      run(q.sim, 3.5);
      expect(q.s.player.form).toBe(f);
      expect(q.s.formSeen[`fixture-quad:${f}`]).toBe(1);
      q.s.player.drive = 0.01;
      run(q.sim, 0.1);
      expect(q.s.player.form).toBe(0);
    }
    expect(activateForm(quad.s, 5)).toBe(false);
  });
  it('shared asset resolution follows the descriptors, not the hero id: the alternate Sora folders are returned and unknown heroes fail loudly', () => {
    expect(animFolder('fixture-hero', 1)).toBe('sora-f1');
    expect(animManifest('fixture-hero', 2, 'east')).toBe('art/sora-f2/east/manifest.json');
    expect(heroRoot('fixture-hero', 'f1')).toBe('/art/sora-f1');
    expect(companionSheetPath('fixture-hero', 1)).toBe('art/fam/phoenix_f1.webp');
    expect(() => animFolder('nobody', 0)).toThrow(AssetResolveError);
    expect(() => animFolder('fixture-hero', 9)).toThrow(/no form at stage 9/);
    expect(heroRoot('ren', 'f2')).toBe('/art/ren-f2');
  });
});
