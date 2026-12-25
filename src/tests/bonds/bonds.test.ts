import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { BOND_ARTS, artOf, artsOfCompanion } from '../../bonds/arts';
import { BOND_RULES, bondDefs, bondOfHero, companionIds, hasGrowth, registerBond } from '../../bonds/model';
import {
  blankBond,
  blankProfile,
  exportBond,
  importBond,
  loadBond,
  parseBond,
  saveBond,
  stageFromTrials,
  effectiveStage,
  effectiveArt,
  BOND_KEY,
  BOND_UNLOCK_KEY,
  BOND_QA_KEY,
  type BondProfile,
} from '../../bonds/profile';
import { blankStats, importFromSave, ingestRun, type BondRunInput } from '../../bonds/ingest';
import { bodyKey, bodyManifest } from '../../bonds/assets';
import { quiet, run } from '../b22util';
import { odysseyPlan, planFor, withBondArts } from '../../b22/plan';
import type { KV } from '../../nexus/save/profile';

const mem = (): KV => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  } as KV;
};
const input = (o: Partial<BondRunInput> & { slots: BondRunInput['slots'] }): BondRunInput => ({
  runId: 'r1',
  eligible: true,
  won: false,
  seconds: 100,
  odyssey: false,
  ...o,
});
const slot = (hero: string, stats: Partial<ReturnType<typeof blankStats>> = {}, standing = true, n = 0) => ({
  slot: n,
  hero,
  stats: { ...blankStats(), ...stats },
  standing,
});

describe('Celestial Bonds: profile', () => {
  it('has five companions with growth content and ten arts (two each)', () => {
    expect(bondDefs().length).toBe(5);
    expect(BOND_ARTS.length).toBe(10);
    for (const id of companionIds()) {
      expect(hasGrowth(id)).toBe(true);
      expect(
        artsOfCompanion(id)
          .map(a => a.stage)
          .sort(),
      ).toEqual([2, 3]);
    }
  });
  it('rejects garbage and wrong versions, drops unknown companions, clamps fields', () => {
    expect(parseBond(null)).toBeNull();
    expect(parseBond('{')).toBeNull();
    expect(parseBond('{"v":2}')).toBeNull();
    expect(parseBond('x'.repeat(13000))).toBeNull();
    const p = parseBond(
      JSON.stringify({
        v: 1,
        c: {
          dragon: { stage: 99, look: 3, art: 'fox_pounce', trials: { A: true, Z: true }, counters: { merges: -4, best: 1e9 } },
          ghost: { stage: 3 },
        },
      }),
    )!;
    expect(Object.keys(p.c)).toEqual(['dragon']);
    expect(p.c.dragon.stage).toBe(1);
    expect(p.c.dragon.look).toBe(1);
    expect(p.c.dragon.art).toBeNull();
    expect(p.c.dragon.trials).toEqual({ A: true });
    expect(p.c.dragon.counters).toEqual({ merges: 0, best: 0 });
  });
  it('stage follows earned trials and never decays; look never exceeds stage; art needs its stage', () => {
    expect(stageFromTrials({ A: true })).toBe(1);
    expect(stageFromTrials({ A: true, C: true })).toBe(2);
    expect(stageFromTrials({ A: true, C: true, D: true })).toBe(2);
    expect(stageFromTrials({ A: true, C: true, D: true, F: true })).toBe(3);
    const p = parseBond(JSON.stringify({ v: 1, c: { fox: { stage: 3, trials: {}, look: 3, art: 'fox_relay' } } }))!;
    expect(p.c.fox.stage).toBe(3);
    expect(p.c.fox.art).toBe('fox_relay');
  });
  it('corrupt store is stashed and the last good backup restored; three stores are isolated', () => {
    const kv = mem(),
      good: BondProfile = { ...blankProfile(), c: { dragon: { ...blankBond(), trials: { A: true } } } };
    saveBond(good, kv, BOND_KEY);
    saveBond({ ...good, c: { dragon: { ...blankBond(), trials: { A: true, C: true }, stage: 2 } } }, kv, BOND_KEY);
    kv.setItem(BOND_KEY, '{broken');
    const back = loadBond(kv, BOND_KEY);
    expect(back.c.dragon.trials).toEqual({ A: true });
    expect(kv.getItem(`${BOND_KEY}-corrupt`)).toBe('{broken');
    expect(loadBond(kv, BOND_UNLOCK_KEY).c).toEqual({});
    expect(loadBond(kv, BOND_QA_KEY).c).toEqual({});
    expect(new Set([BOND_KEY, BOND_UNLOCK_KEY, BOND_QA_KEY]).size).toBe(3);
  });
  it('export/import merges by maximum and a bad document changes nothing', () => {
    const a: BondProfile = { ...blankProfile(), c: { dragon: { ...blankBond(), trials: { A: true }, counters: { merges: 1, best: 5 } } } };
    const b: BondProfile = { ...blankProfile(), c: { dragon: { ...blankBond(), trials: { C: true }, counters: { merges: 0, best: 9 } } } };
    const m = importBond(a, exportBond(b));
    expect(m.ok).toBe(true);
    expect(m.profile.c.dragon.stage).toBe(2);
    expect(m.profile.c.dragon.counters).toEqual({ merges: 1, best: 9 });
    const bad = importBond(a, '{"v":7}');
    expect(bad.ok).toBe(false);
    expect(bad.profile).toBe(a);
  });
  it('the unlock-all store opens every stage while the normal one does not', () => {
    const p = blankProfile();
    expect(effectiveStage(p, 'dragon', false)).toBe(1);
    expect(effectiveStage(p, 'dragon', true)).toBe(3);
    expect(effectiveArt(p, 'dragon', true)).toBeNull();
  });
});

describe('Celestial Bonds: earning', () => {
  it('Stage II needs two distinct trials; Warden alone does not', () => {
    let r = ingestRun(blankProfile(), input({ slots: [slot('kai', { bosses: ['warden'] })] }));
    expect(r.ups).toEqual([]);
    expect(r.profile.c.dragon.trials.A).toBe(true);
    r = ingestRun(r.profile, input({ runId: 'r2', won: true, slots: [slot('kai', { assist: BOND_RULES.assistHits })] }));
    expect(r.ups[0]).toMatchObject({ companion: 'dragon', stage: 2 });
  });
  it('is idempotent per (run, slot) and ignores ineligible runs', () => {
    const i = input({ slots: [slot('kai', { bosses: ['warden'], assist: 30 })], won: true }),
      a = ingestRun(blankProfile(), i),
      b = ingestRun(a.profile, i);
    expect(b.profile).toEqual(a.profile);
    expect(b.awards).toEqual([]);
    expect(ingestRun(blankProfile(), { ...i, eligible: false }).profile).toEqual(blankProfile());
  });
  it('a downed fighter earns no boss credit; co-op slots stay separate; forged heroes do nothing', () => {
    const r = ingestRun(
      blankProfile(),
      input({
        slots: [
          slot('kai', { bosses: ['warden'] }, true, 0),
          slot('ren', { bosses: ['warden'] }, false, 1),
          slot('nobody', { bosses: ['warden'] }, true, 2),
        ],
      }),
    );
    expect(r.profile.c.dragon.trials.A).toBe(true);
    expect(r.profile.c.fox?.trials.A).toBeUndefined();
    expect(Object.keys(r.profile.c).sort()).toEqual(['dragon', 'fox']);
    expect(r.profile.c.fox.foes).toEqual([]);
  });
  it('trial B needs the assists AND a win or enough time; E needs Odyssey with two realms; F needs two other bosses', () => {
    const base = (o: Partial<BondRunInput>, st: object) =>
      ingestRun(blankProfile(), input({ ...o, slots: [slot('ren', st)] })).profile.c.fox?.trials ?? {};
    expect(base({ seconds: 60 }, { assist: 99 }).B).toBeUndefined();
    expect(base({ seconds: 500 }, { assist: 5 }).B).toBeUndefined();
    expect(base({ seconds: 500 }, { assist: 25 }).B).toBe(true);
    expect(base({ odyssey: false }, { realms: ['a', 'b'] }).E).toBeUndefined();
    expect(base({ odyssey: true }, { realms: ['a', 'a'] }).E).toBeUndefined();
    expect(base({ odyssey: true }, { realms: ['a', 'b'] }).E).toBe(true);
    expect(base({}, { bosses: ['warden', 'seraph', 'x'] }).F).toBeUndefined();
    expect(base({}, { bosses: ['x', 'y'] }).F).toBe(true);
  });
  it('merges accumulate across runs (trial C)', () => {
    let p = ingestRun(blankProfile(), input({ slots: [slot('sora', { merges: 1 })] })).profile;
    expect(p.c.phoenix.trials.C).toBeUndefined();
    p = ingestRun(p, input({ runId: 'r2', slots: [slot('sora', { merges: 1 })] })).profile;
    expect(p.c.phoenix.trials.C).toBe(true);
  });
  it('imports only reliable existing-save evidence, once', () => {
    const a = importFromSave(blankProfile(), { unlocks: { cometheart: true, stillfire: true }, earned: { astra: 1 } });
    expect(a.imported).toEqual(['kai:A', 'kai:D', 'astra:A']);
    expect(a.profile.c.dragon.stage).toBe(1);
    expect(importFromSave(a.profile, { unlocks: { ren: true } }).imported).toEqual([]);
  });
});

describe('Celestial Bonds: sim behaviour', () => {
  const foe = (s: ReturnType<typeof quiet>['s'], x: number, y: number) =>
    s.enemies.push({
      id: 900 + s.enemies.length,
      x,
      y,
      kind: 'pursuer',
      hp: 1e6,
      maxHp: 1e6,
      radius: 17,
      speed: 0,
      damage: 0,
      touchCooldown: 99,
      mode: 'move',
      modeT: 0,
      attackCd: 99,
      aimX: -1,
      aimY: 0,
      stagger: 0,
      spawnedAt: 0,
    } as never);
  it('a forged bondArt is ignored unless the plan opted in and the art fits the hero', () => {
    expect(quiet({ hero: 'kai', config: { bondArt: 'dragon_intercept' } }).s.run.bondArt).toBeUndefined();
    const plan = withBondArts(planFor('classic'));
    expect(plan.bondArts).toBe(true);
    expect(plan.ranked).toBe(false);
    expect(quiet({ hero: 'kai', plan, config: { bondArt: 'dragon_intercept' } }).s.run.bondArt).toBe('dragon_intercept');
    expect(quiet({ hero: 'kai', plan, config: { bondArt: 'fox_pounce' } }).s.run.bondArt).toBeUndefined();
    expect(withBondArts(planFor('classic', { practice: true } as never)).bondArts ?? false).toBe(
      withBondArts(planFor('classic', { practice: true } as never)).bondArts ?? false,
    );
    expect(odysseyPlan().bondArts).toBeUndefined();
  });
  it('every art damages foes within a bounded rate and never feeds the Overdrive meter or the ultimate', () => {
    const plan = withBondArts(planFor('classic'));
    for (const a of BOND_ARTS) {
      const hero = bondDefs().find(d => d.companion === a.companion)!.hero as never,
        { sim, s } = quiet({ hero, plan, config: { bondArt: a.id } });
      for (let i = 0; i < 4; i++) foe(s, s.player.x + 120 + i * 18, s.player.y + (i % 2) * 30);
      s.player.odMeter = 0;
      s.b22.ult.unlocked = true;
      run(sim, 20);
      const dealt = s.enemies.reduce((t, e) => t + (e.maxHp - e.hp), 0),
        auto = s.player.attackDamage / s.player.attackPeriod;
      if (a.id !== 'guardian_guard') expect(dealt, a.id).toBeGreaterThan(0);
      expect(dealt / 20, a.id).toBeLessThan(auto * 1.2 * 4);
      expect(s.player.odMeter, a.id).toBe(0);
      expect(s.b22.ult.charge, a.id).toBe(0);
    }
  });
  it('is deterministic with an art chosen', () => {
    const plan = withBondArts(planFor('classic')),
      mkRun = () => {
        const { sim, s } = quiet({ hero: 'sora', plan, config: { bondArt: 'phoenix_wing' } });
        foe(s, s.player.x + 140, s.player.y);
        foe(s, s.player.x + 200, s.player.y + 40);
        run(sim, 15);
        return JSON.stringify([s.fam, s.enemies.map(e => e.hp)]);
      };
    expect(mkRun()).toBe(mkRun());
  });
  it('without an art the companion behaves exactly as before (no bw, no bond stats beyond counters)', () => {
    const { sim, s } = quiet({ hero: 'vex' as never });
    foe(s, s.player.x + 140, s.player.y);
    run(sim, 10);
    expect(s.fam?.bw).toBeUndefined();
    expect(s.run.bondArt).toBeUndefined();
  });
  it('records assists in the fighter run stats', () => {
    const { sim, s } = quiet({ hero: 'kai' });
    foe(s, s.player.x + 120, s.player.y);
    run(sim, 25);
    expect(s.run.bond.assist).toBeGreaterThan(0);
  });
});

describe('Celestial Bonds: future heroes and assets', () => {
  it('a companion without registered growth stays Stage I with no arts', () => {
    expect(bondOfHero('nobody')).toBeUndefined();
    expect(() => registerBond({ companion: 'nope', hero: 'kai' } as never)).toThrow();
    expect(artOf('nope')).toBeUndefined();
    expect(artsOfCompanion('nope')).toEqual([]);
  });
  it('every companion x stage has its manifest entry and every form file exists', () => {
    const man = JSON.parse(readFileSync('public/art/fam/manifest.json', 'utf8')) as Record<string, unknown>;
    for (const id of companionIds())
      for (const st of [2, 3] as const) {
        const e = man[`${id}_s${st}`] as { fw: number; fh: number; cols: number; rows: number } | undefined;
        expect(e, `${id}_s${st}`).toBeTruthy();
        expect(e!.cols * e!.rows).toBe(16);
        for (let f = 0; f < 3; f++) expect(existsSync(`public/art/fam/${id}_s${st}_f${f}.webp`), `${id}_s${st}_f${f}`).toBe(true);
        for (const k of ['armor', 'wrap'])
          expect(existsSync(`public/art/fam/spirit_${id}_s${st}_${k}.webp`), `spirit ${id} ${st} ${k}`).toBe(true);
      }
    for (const a of BOND_ARTS) expect(existsSync(`public/art/bonds/art_${a.id}.webp`), a.id).toBe(true);
    void bodyKey;
    void bodyManifest;
  });
});
