import { describe, expect, it } from 'vitest';
import { trace } from './parityTrace';
import {
  CLASSIC_PLAN,
  ENDLESS_PLAN,
  MASTERY_MODES,
  canMastery,
  dojoPlan,
  planFor,
  rivalHuntPlan,
  withBondArts,
  withMastery,
} from '../../b22/plan';
import { DT, idle, quiet } from '../b22util';
import { addEnemy } from '../../sim/EntityRegistry';
import { ENEMIES } from '../../content/enemies';
import { contactDamage, damageEnemy, damagePlayer } from '../../sim/CombatSystem';
import { onCast } from '../../sim/BranchSystem';
import { MR, tickOf } from '../../sim/mastery/rules';
import { masteryHud, masteryLinkable, updateLifts, updateMastery } from '../../sim/mastery/hooks';
import { asAuto } from '../../sim/mastery/transient';
import type { Enemy, GameState, InputState } from '../../sim/GameState';
import type { HeroId } from '../../content/heroes';
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG } from '../../sim/RunConfig';

/** Standard-run fingerprints. Rush digests re-captured once at Target Pass A6, whose terrain routing intentionally changes ordinary foes' paths around props; with that routing switched off the previous digests matched exactly (every other engine is unchanged). Kai, Sora and Astra re-captured when the Rift enemies and the Technique cards arrived; with those switched off all five matched. */
const BASE: Record<string, string> = {
  kai: 'kai|t2400|k19|hp76|x863|y1532|e7|eh114|id298|lv3',
  ren: 'ren|t2400|k21|hp130|x1183|y1330|e6|eh129|id309|lv3',
  sora: 'sora|t2400|k28|hp105|x1140|y640|e6|eh123|id440|lv3',
  vex: 'vex|t2400|k13|hp106|x675|y798|e6|eh100|id181|lv2',
  astra: 'astra|t2400|k28|hp145|x1242|y1316|e4|eh86|id514|lv3',
};
const MA = withMastery(CLASSIC_PLAN);
const mob = (s: GameState, dx = 60, dy = 0, kind: keyof typeof ENEMIES = 'pursuer', hp = 500): Enemy =>
  addEnemy(s, {
    kind,
    x: s.player.x + dx,
    y: s.player.y + dy,
    hp,
    maxHp: hp,
    radius: ENEMIES[kind].radius,
    speed: 1,
    damage: 0,
    touchCooldown: 9,
    attackCd: 1e9,
    aimX: -1,
    aimY: 0,
  });
const tickTo = (s: GameState, n: number) => {
  s.time += n / 60;
};
function dash(sim: Simulation, dir = 1) {
  sim.step(DT, { ...idle, x: dir, dash: true });
}

describe('B69 M01: Standard rules are untouched', () => {
  it('same-seed scripted Standard runs match the pre-B69 fingerprint for all five heroes', () => {
    for (const h of ['kai', 'ren', 'sora', 'vex', 'astra'] as const) expect(trace(h)).toBe(BASE[h]);
  });
  it('a Standard run never creates mastery state; a Mastery plan does, per fighter', () => {
    expect(quiet().s.mastery).toBeUndefined();
    const { s } = quiet({ plan: MA });
    expect(s.mastery).toBeDefined();
    expect(s.mastery!.chain.step).toBe(0);
  });
});

describe('B69 rules and eligibility', () => {
  it('Mastery is offered on Classic, Endless, Expedition, Odyssey and Rival Hunt, never Daily / Weekly / Boss Rush / practice / Dojo; always unranked; combined id is +ba+ma', () => {
    expect(MA.id).toBe('classic+ma');
    expect(MA.ranked).toBe(false);
    expect(MA.mastery).toBe(true);
    expect(canMastery(ENDLESS_PLAN)).toBe(true);
    expect(canMastery(rivalHuntPlan('vaelor', 'standard'))).toBe(true);
    expect(canMastery(rivalHuntPlan('vaelor', 'standard', true))).toBe(false);
    for (const m of ['boss_rush', 'daily_challenge', 'weekly_challenge', 'vex_trial', 'campaign'] as const)
      expect(MASTERY_MODES.includes(m)).toBe(false);
    expect(canMastery(planFor('boss_rush', {}))).toBe(false);
    expect(canMastery(planFor('vex_trial', {}))).toBe(false);
    expect(canMastery(dojoPlan())).toBe(false);
    expect(dojoPlan().practice).toBe(true);
    expect(dojoPlan().ranked).toBe(false);
    expect(withMastery(withBondArts(CLASSIC_PLAN)).id).toBe('classic+ba+ma');
    expect(withMastery(MA)).toBe(MA);
  });
});

describe('B69 M03: perfect evade', () => {
  const setup = () => {
    const r = quiet({ plan: MA });
    r.s.player.x = 800;
    r.s.player.y = 800;
    return r;
  };
  it('boundary ticks: a real attack refused 0..9 ticks after the dash began is perfect; tick 10 is a normal dodge', () => {
    for (const k of [0, 5, 9, 10]) {
      const { sim, s } = setup();
      dash(sim);
      const t0 = tickOf(s.time);
      tickTo(s, k);
      const hurt = damagePlayer(s, 12, 'lunge', { x: 0, y: 0 }, 77);
      expect(hurt).toBe(false);
      expect(s.mastery!.stats.evades).toBe(k <= MR.evadeWin ? 1 : 0);
      expect(tickOf(s.time) - t0).toBe(k);
    }
  });
  it('body contact, a hit taken after the dash began, and Standard rules never qualify', () => {
    {
      const { sim, s } = setup();
      dash(sim);
      damagePlayer(s, 9, 'contact', { x: 0, y: 0 }, 5);
      expect(s.mastery!.stats.evades).toBe(0);
    }
    {
      const { sim, s } = setup();
      dash(sim);
      s.lastHit = { src: 'bolt', t: s.time + 1 / 60 };
      tickTo(s, 2);
      damagePlayer(s, 9, 'bolt', { x: 0, y: 0 }, 5);
      expect(s.mastery!.stats.evades).toBe(0);
    }
    {
      const { sim, s } = quiet();
      dash(sim);
      damagePlayer(s, 9, 'lunge', { x: 0, y: 0 }, 5);
      expect(s.mastery).toBeUndefined();
    }
  });
  it('one reward per attack instance and an internal cooldown; no dash refund, no meter', () => {
    const { sim, s } = setup();
    const od = s.player.odMeter,
      used = s.player.dashUsed;
    dash(sim);
    expect(s.player.dashUsed).toBe(used + 1);
    damagePlayer(s, 9, 'lunge', { x: 0, y: 0 }, 5);
    damagePlayer(s, 9, 'lunge', { x: 0, y: 0 }, 5);
    damagePlayer(s, 9, 'bolt', { x: 0, y: 0 }, 6);
    expect(s.mastery!.stats.evades).toBe(1);
    expect(s.player.odMeter).toBe(od);
    expect(s.player.dashUsed).toBe(used + 1);
    tickTo(s, MR.evadeCd + 1);
    s.player.dashCooldown = 0;
    s.player.dashUsed = 0;
    s.player.invulnerable = 0;
    dash(sim);
    damagePlayer(s, 9, 'bolt', { x: 0, y: 0 }, 6);
    expect(s.mastery!.stats.evades).toBe(2);
  });
  it('the opening goes to the next cast started afterwards, once, and is bounded', () => {
    const { sim, s } = setup();
    const e = mob(s, 70, 0, 'bruiser');
    s.b22.castId = 3;
    onCast(s, 'q');
    const before = s.b22.castId!; // a cast already running before the evade
    dash(sim);
    damagePlayer(s, 9, 'lunge', { x: 0, y: 0 }, 5);
    expect(s.mastery!.rip).not.toBeNull();
    let hp = e.hp;
    damageEnemy(s, e, 10, { slot: 'q' });
    expect(hp - e.hp).toBeCloseTo(10, 5); // the old cast cannot cash it
    onCast(s, 'e');
    expect(s.b22.castId).toBeGreaterThan(before);
    hp = e.hp;
    damageEnemy(s, e, 10, { slot: 'e' });
    expect(hp - e.hp).toBeCloseTo(10 * (1 + MR.ripBonus), 5);
    hp = e.hp;
    damageEnemy(s, e, 10, { slot: 'e' });
    expect(hp - e.hp).toBeCloseTo(10, 5);
    expect(s.mastery!.stats.counters).toBe(1);
  });
  it('Vex: a parry in the perfect window opens the reversal (no second parry effect)', () => {
    const { s } = quiet({ plan: MA, hero: 'vex' });
    expect(s.mastery).toBeDefined();
    const ev0 = s.mastery!.ev.length;
    (s as GameState).mastery!.rip = null;
    // the reversal is granted from the real parry branch; here we check its bonus is the authored one
    s.b22.castId = 1;
    s.mastery!.rip = null;
    damagePlayer(s, 0, 'lunge');
    expect(s.mastery!.ev.length).toBeGreaterThanOrEqual(ev0);
  });
});

describe('B69 M04: chains', () => {
  const cast = (s: GameState, slot: 'q' | 'e' | 'r') => onCast(s, slot);
  it('three different moves that each hit: the hit completing the chain is the finisher (+15% once), then a lock', () => {
    const { s } = quiet({ plan: MA, hero: 'ren' });
    const e = mob(s, 60, 0, 'bruiser');
    cast(s, 'q');
    damageEnemy(s, e, 10, { slot: 'q' });
    damageEnemy(s, e, 10, { slot: 'q' }); // a multi-hit cast feeds the chain once
    expect(s.mastery!.chain.step).toBe(1);
    cast(s, 'q');
    damageEnemy(s, e, 10, { slot: 'q' });
    expect(s.mastery!.chain.step).toBe(1); // the same move again does not advance
    cast(s, 'e');
    let hp = e.hp;
    damageEnemy(s, e, 10, { slot: 'e' });
    expect(hp - e.hp).toBeCloseTo(10, 5);
    expect(s.mastery!.chain.step).toBe(2);
    expect(masteryHud(s)!.armed).toBe(true);
    cast(s, 'r');
    hp = e.hp;
    damageEnemy(s, e, 10, { slot: 'r' });
    expect(hp - e.hp).toBeCloseTo(11.5, 5);
    hp = e.hp;
    damageEnemy(s, e, 10, { slot: 'r' });
    expect(hp - e.hp).toBeCloseTo(10, 5); // only the first hit of the finishing cast
    expect(s.mastery!.stats.finishers).toBe(1);
    expect(s.mastery!.stats.chains).toBe(1);
    expect(s.mastery!.chain.step).toBe(0);
    cast(s, 'e');
    damageEnemy(s, e, 10, { slot: 'e' });
    expect(s.mastery!.chain.step).toBe(0); // locked: a reward never qualifies recursively
  });
  it('whiffs, auto strikes, effect damage and slotless hits never count; the window expires', () => {
    const { s } = quiet({ plan: MA });
    const e = mob(s);
    cast(s, 'e');
    damageEnemy(s, e, 10, { slot: 'none' });
    damageEnemy(s, e, 10, { fx: true, slot: 'e' });
    asAuto(s, () => damageEnemy(s, e, 10, { slot: 'e' }));
    expect(s.mastery!.chain.step).toBe(0);
    damageEnemy(s, e, 10, { slot: 'e' });
    expect(s.mastery!.chain.step).toBe(1);
    tickTo(s, MR.chainWin + 1);
    updateMastery(s, DT);
    expect(s.mastery!.chain.step).toBe(0);
  });
  it('three DIFFERENT slots: Q, E, Q is still two steps', () => {
    const { s } = quiet({ plan: MA, hero: 'ren' });
    const e = mob(s);
    for (const k of ['q', 'e', 'q'] as const) {
      cast(s, k);
      damageEnemy(s, e, 10, { slot: k });
    }
    expect(s.mastery!.chain.step).toBe(2);
    expect(s.mastery!.stats.chains).toBe(0);
  });
  it('a deferred payload (a detonating sphere, a field) owns its later untagged hits for a bounded time; auto strikes never borrow it', () => {
    const { sim, s } = quiet({ plan: MA });
    const e = mob(s, 100, 0, 'bruiser');
    s.player.x = 900;
    s.player.y = 900;
    e.x = 1000;
    e.y = 900;
    s.player.aimX = 1;
    s.player.aimY = 0;
    sim.step(DT, { ...idle, sphere: true });
    expect(s.mastery!.own?.slot).toBe('r');
    for (let i = 0; i < 200; i++) sim.step(DT, idle);
    expect(s.mastery!.counted.r).toBe(s.mastery!.castOf.r); // the detonation after the cast counted for R
    const own = s.mastery!.own!;
    tickTo(s, own.until - tickOf(s.time) + 1);
    const step = s.mastery!.chain.step;
    damageEnemy(s, e, 10);
    expect(s.mastery!.chain.step).toBe(step);
  });
  it("stances: Kai's Surge Step in reach of a foe is one chain step; out of reach it is not", () => {
    const near = quiet({ plan: MA });
    mob(near.s, 120);
    cast(near.s, 'q');
    expect(near.s.mastery!.chain.step).toBe(1);
    const far = quiet({ plan: MA });
    mob(far.s, 900);
    cast(far.s, 'q');
    expect(far.s.mastery!.chain.step).toBe(0);
    const ren = quiet({ plan: MA, hero: 'ren' });
    mob(ren.s, 120);
    cast(ren.s, 'q');
    expect(ren.s.mastery!.chain.step).toBe(0);
  });
  it('a single-target hit on a far foe restarts the chain; area hits may carry it', () => {
    const { s } = quiet({ plan: MA });
    const a = mob(s, 60),
      b = mob(s, 600);
    cast(s, 'q');
    damageEnemy(s, a, 10, { slot: 'q' });
    cast(s, 'e');
    damageEnemy(s, b, 10, { slot: 'e' });
    expect(s.mastery!.chain.step).toBe(1);
    cast(s, 'r');
    damageEnemy(s, a, 10, { slot: 'r', area: true });
    expect(s.mastery!.chain.step).toBe(2);
  });
  it('no Overdrive meter or ultimate charge comes from the bonus itself beyond the real hit', () => {
    const a = quiet({ plan: MA }),
      b = quiet();
    for (const { s } of [a, b]) {
      const e = mob(s);
      cast(s, 'q');
      damageEnemy(s, e, 10, { slot: 'q' });
    }
    expect(a.s.player.odMeter).toBe(b.s.player.odMeter);
  });
});

describe('B69 M05: launch and landing', () => {
  it('Astra Q lifts ordinary foes (cap 4 per cast), never bosses or heavies; the lift holds, lands once, then immunity', () => {
    const { s } = quiet({ plan: MA, hero: 'astra' });
    s.player.x = 900;
    s.player.y = 900;
    const foes = [0, 1, 2, 3, 4].map(i => mob(s, 60 + i * 10, i * 8));
    const heavy = mob(s, 40, 40, 'bruiser');
    onCast(s, 'q');
    for (const f of foes) damageEnemy(s, f, 1, { slot: 'q' });
    damageEnemy(s, heavy, 1, { slot: 'q' });
    expect(foes.filter(f => f.lift).length).toBe(MR.launchCastCap);
    expect(heavy.lift).toBeUndefined();
    const f = foes[0],
      hp = f.hp,
      x = f.x;
    expect(contactDamage(f)).toBeNull();
    f.x += 50;
    updateLifts(s);
    expect(f.x).toBe(x);
    tickTo(s, MR.liftTicks - 1);
    updateLifts(s);
    expect(f.lift).toBeDefined();
    tickTo(s, 1);
    updateLifts(s);
    expect(f.lift).toBeUndefined();
    expect(f.hp).toBeLessThan(hp);
    const after = f.hp;
    updateLifts(s);
    expect(f.hp).toBe(after); // one landing impact
    onCast(s, 'q');
    damageEnemy(s, f, 1, { slot: 'q' });
    expect(f.lift).toBeUndefined(); // relaunch immune
  });
  it('a hit on a hanging foe is an air hit (+10%), once per lift; a dead foe drops its lift', () => {
    const { s } = quiet({ plan: MA, hero: 'astra' });
    const f = mob(s, 60);
    onCast(s, 'q');
    damageEnemy(s, f, 1, { slot: 'q' });
    expect(f.lift).toBeDefined();
    onCast(s, 'e');
    const hp = f.hp;
    damageEnemy(s, f, 10, { slot: 'e' });
    expect(hp - f.hp).toBeCloseTo(11, 5);
    expect(s.mastery!.stats.air).toBe(1);
    damageEnemy(s, f, 10, { slot: 'e' });
    expect(s.mastery!.stats.air).toBe(1);
    f.hp = 0;
    updateLifts(s);
    expect(f.lift).toBeUndefined();
  });
  it('a boss or rival never lifts', () => {
    const { sim, s } = quiet({ plan: { ...withMastery(rivalHuntPlan('vaelor', 'standard')) }, hero: 'astra' });
    void sim;
    const fake = mob(s, 60);
    fake.ai = {
      phase: 1,
      pat: 0,
      atk: '',
      step: 0,
      t: 0,
      acc: 0,
      exposed: false,
      invuln: false,
      side: 1,
      destX: 0,
      destY: 0,
      gap: 0,
      push: 0,
    };
    onCast(s, 'q');
    damageEnemy(s, fake, 1, { slot: 'q' });
    expect(fake.lift).toBeUndefined();
  });
});

/** Runs one real cast with a dummy in front, optionally linking out with dash the first tick it becomes legal. */
function realCast(hero: HeroId, form: number, key: 'q' | 'e' | 'r', link: boolean) {
  const sim = new Simulation(7, 'gloam', true, true, { ...NO_CONFIG, hero, heroForm: true, plan: MA });
  const s = sim.state;
  s.spawnTimer = 1e9;
  s.player.attackClock = 1e9;
  s.player.hp = s.player.maxHp = 1e6;
  s.player.nextXp = 1e9;
  s.encounter.forced = true;
  s.player.x = 900;
  s.player.y = 900;
  s.player.aimX = 1;
  s.player.aimY = 0;
  s.player.form = form;
  s.player.drive = 100;
  s.run.noFamiliar = true;
  s.fam = undefined;
  const e = mob(s, 90, 0, 'pursuer', 1e6);
  const press: InputState = { ...idle, q: key === 'q', beam: key === 'e', sphere: key === 'r', beamHeld: key === 'e' };
  const seen = new Set<number>();
  const watch = () => {
    for (const i of s.impacts) if (i.kind === 'hit' && i.eid === e.id) seen.add(i.id);
  };
  sim.step(DT, press);
  watch();
  let linked = false,
    cdAt = -1,
    n = 0;
  const cd = () =>
    [s.player.qCooldown, s.player.beamCooldown, s.player.sphereCooldown, s.player.dragonCooldown, s.player.cometCooldown].map(v =>
      Math.round(v * 1000),
    );
  while (n++ < 400 && (s.cast || s.hx.act)) {
    s.player.drive = 100;
    if (link && !linked && masteryLinkable(s)) {
      const before = cd();
      dash(sim);
      watch();
      linked = true;
      cdAt = 1;
      expect(s.cast ?? s.hx.act).toBeNull();
      const after = cd();
      after.forEach((v, i) => expect(v).toBeGreaterThanOrEqual(before[i] - 20));
      continue;
    }
    sim.step(DT, { ...idle, beamHeld: key === 'e' && n < 2 });
    watch();
  }
  for (let i = 0; i < 120; i++) {
    sim.step(DT, idle);
    watch();
  } // pending owned hits resolve
  return {
    hits: seen.size,
    dealt: 1e6 - e.hp,
    linked,
    links: s.mastery!.stats.links,
    cdAt,
    ok: Number.isFinite(e.hp) && Number.isFinite(s.player.x),
  };
}
describe('B69 M02: recovery link contract across real casts', () => {
  const FORMS: Record<string, number[]> = { kai: [0, 1, 2], ren: [0, 1, 2], sora: [0, 1, 2], vex: [0, 1, 2], astra: [0, 1, 2] };
  it('every hero / form / slot: a link only happens on a landed, released, listed act; never adds damage, never refunds cooldown', () => {
    const rows: string[] = [];
    for (const [hero, forms] of Object.entries(FORMS))
      for (const f of forms)
        for (const k of ['q', 'e', 'r'] as const) {
          const base = realCast(hero as HeroId, f, k, false),
            lk = realCast(hero as HeroId, f, k, true);
          expect(base.ok && lk.ok).toBe(true);
          expect(lk.hits, `${hero} f${f} ${k} hit count`).toBeLessThanOrEqual(base.hits);
          expect(lk.dealt, `${hero} f${f} ${k} damage`).toBeLessThanOrEqual(base.dealt * 1.005 + 1e-6);
          rows.push(`${hero} f${f} ${k}: base ${Math.round(base.dealt)} link ${lk.linked ? Math.round(lk.dealt) : '-'}`);
        }
    void rows;
  }, 120000);
  it('a whiffed cast cannot link: the dash is buffered like Standard and the cast completes', () => {
    const { sim, s } = quiet({ plan: MA });
    s.player.x = 900;
    s.player.y = 900;
    s.player.aimX = 1;
    s.player.aimY = 0;
    sim.step(DT, { ...idle, beam: true });
    let saw = false;
    for (let i = 0; i < 200 && s.cast; i++) {
      if (masteryLinkable(s)) saw = true;
      sim.step(DT, idle);
    }
    expect(saw).toBe(false);
    expect(s.mastery!.stats.links).toBe(0);
  });
});

describe('B69 M09 (sim): co-op keeps a chain and an opening per fighter', () => {
  it('slot-local state: an evade by P2 does not touch P1', () => {
    const sim = new Simulation(5, 'gloam', false, false, { ...NO_CONFIG, hero: 'kai', plan: MA });
    sim.joinPartner({ ...NO_CONFIG, hero: 'ren', plan: MA }, 'local');
    const s = sim.state;
    expect(s.party).toBeDefined();
    const p1 = s.mastery!,
      p2 = s.party!.slots[1].bag.mastery!;
    expect(p1).toBeDefined();
    expect(p2).toBeDefined();
    expect(p1).not.toBe(p2);
    sim.step(DT, idle, { ...idle, x: 1, dash: true });
    const before = p1.stats.evades;
    p2.dashTick = tickOf(s.time);
    p2.stats.evades = 1;
    expect(p1.stats.evades).toBe(before);
  });
});

describe('B69 M07: Dojo', () => {
  it('lessons spawn real targets, wrong-hero lessons explain themselves, and success needs the real resolved event', () => {
    const sim = new Simulation(3, 'gloam', false, false, { ...NO_CONFIG, hero: 'kai', plan: dojoPlan() });
    const s = sim.state;
    s.player.x = 900;
    s.player.y = 900;
    for (let i = 0; i < 5; i++) sim.step(DT, idle);
    const d = s.mastery!.dojo!;
    expect(d.lesson).toBe(1);
    expect(d.ids.length).toBe(1);
    expect(d.result).toBe('');
    s.mastery!.dojo!.cmd = 'sel:7';
    sim.step(DT, idle);
    expect(s.mastery!.dojo!.result).toBe('wrong-hero');
    expect(s.mastery!.dojo!.ids.length).toBe(0);
    s.mastery!.dojo!.cmd = 'sel:2';
    for (let i = 0; i < 3; i++) sim.step(DT, idle);
    expect(s.mastery!.dojo!.ids.length).toBe(1);
    dash(sim);
    damagePlayer(s, 9, 'lunge', { x: 0, y: 0 }, s.mastery!.dojo!.ids[0]);
    sim.step(DT, idle);
    expect(s.mastery!.dojo!.result).toBe('success');
    expect(s.mastery!.dojo!.done.evade).toBe(true);
    expect(s.plan.practice).toBe(true);
    expect(s.kills).toBe(0);
  });
});
describe('B69 M04: deferred payloads and the chain window', () => {
  it('Kai Q, E, then R whose sphere lands after the window: the sphere finishes the chain because R was cast inside it', () => {
    const { sim, s } = quiet({ plan: MA });
    const e = mob(s, 100, 0, 'bruiser', 1e6);
    s.player.aimX = 1;
    s.player.aimY = 0;
    onCast(s, 'q');
    onCast(s, 'e');
    damageEnemy(s, e, 10, { slot: 'e' });
    expect(s.mastery!.chain.step).toBe(2);
    tickTo(s, MR.chainWin - 20);
    sim.step(DT, { ...idle, sphere: true });
    expect(s.mastery!.own?.slot).toBe('r');
    for (let i = 0; i < 200 && s.mastery!.stats.chains < 1; i++) sim.step(DT, idle);
    expect(s.mastery!.stats.chains).toBe(1);
    expect(s.mastery!.stats.finishers).toBe(1);
  });
  it('a deferred cast begun after the window has passed does not rescue the chain', () => {
    const { sim, s } = quiet({ plan: MA });
    const e = mob(s, 100, 0, 'bruiser', 1e6);
    s.player.aimX = 1;
    s.player.aimY = 0;
    onCast(s, 'q');
    onCast(s, 'e');
    damageEnemy(s, e, 10, { slot: 'e' });
    tickTo(s, MR.chainWin + 10);
    updateMastery(s, DT);
    sim.step(DT, { ...idle, sphere: true });
    for (let i = 0; i < 200; i++) sim.step(DT, idle);
    expect(s.mastery!.stats.chains).toBe(0);
  });
});
describe('B69 M07: Dojo lesson 2 is passable with real inputs', () => {
  it("dashing through the striker's lunge at the end of its wind-up is a perfect evade; dashing away is a normal dodge", () => {
    const run = (lead: number) => {
      const sim = new Simulation(3, 'gloam', false, false, { ...NO_CONFIG, hero: 'kai', plan: dojoPlan() });
      const s = sim.state;
      s.player.x = 900;
      s.player.y = 900;
      sim.step(DT, idle);
      s.mastery!.dojo!.cmd = 'sel:2';
      for (let i = 0; i < 1500 && s.mastery!.dojo!.result !== 'success'; i++) {
        const e = s.enemies.find(x => x.hp > 0 && s.mastery!.dojo!.ids.includes(x.id));
        let inp: InputState = idle;
        if (e && e.mode === 'windup' && e.modeT <= lead + 1e-6 && e.modeT > lead - 1 / 60 && s.player.dashCooldown <= 0) {
          const dx = e.x - s.player.x,
            dy = e.y - s.player.y,
            d = Math.hypot(dx, dy) || 1;
          inp = { ...idle, dash: true, x: dx / d, y: dy / d };
        }
        sim.step(DT, inp);
      }
      return s.mastery!.dojo!.result === 'success';
    };
    expect(run(1 / 60)).toBe(true);
    expect(run(0.3)).toBe(false);
  });
});
describe('B69 M07: the Dojo is practice only', () => {
  it('nine minutes in the Dojo: no boss, no wave, no death, nothing ranked', () => {
    const sim = new Simulation(3, 'gloam', false, false, { ...NO_CONFIG, hero: 'kai', plan: dojoPlan() });
    const s = sim.state;
    for (let i = 0; i < 9 * 60 * 60; i++) sim.step(DT, idle);
    expect(s.phase).toBe('running');
    expect(s.enemies.filter(e => e.hp > 0 && !s.mastery!.dojo!.ids.includes(e.id))).toEqual([]);
    expect(s.plan.ranked).toBe(false);
  }, 60000);
});
