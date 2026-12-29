import { describe, expect, it } from 'vitest';
import { Match } from '../../arena/core/sim';
import { HEROES } from '../../arena/content/kits';
import { predictSamples } from '../../arena/core/bot';
import { DRILL_BY_ID, Drill, drillConfig } from '../../arena/core/drills';
import { FIELD, HELD, NO_INPUT, PRESS, STRIKE_KIND, type Ev, type HeroId, type Input, type MatchCfg } from '../../arena/core/types';
import { blankProfile, exportProfile, parseProfile } from '../../arena/save/save';
import { parseClient } from '../../arena/net/protocol';

const cfg = (hero: HeroId): MatchCfg => ({
  mode: '1v1',
  seed: 5,
  duration: 300,
  overtime: 120,
  goalLimit: 0,
  cup: false,
  practice: false,
  arena: 'aetherfall',
  seats: [hero, 'vex' as const].map((h, i) => ({ team: i as 0 | 1, hero: h, name: `A${i}`, human: i === 0 })),
});
/** seat 0 at 700/450 with the core at its feet, the rival far away */
function live(hero: HeroId = 'kai') {
  const m = new Match(cfg(hero));
  while (m.phase !== 'live') m.step(m.players.map(() => NO_INPUT));
  Object.assign(m.players[0], { x: 700, y: 450 });
  Object.assign(m.players[1], { x: 1500, y: 80 });
  Object.assign(m.core, { x: 745, y: 450, vx: 0, vy: 0 });
  return m;
}
const step = (m: Match, me: Partial<Input> = {}, ticks = 1, foe: Partial<Input> = {}): Ev[] => {
  const evs: Ev[] = [];
  for (let i = 0; i < ticks; i++) evs.push(...m.step([me, foe].map(q => ({ ...NO_INPUT, ...q, press: i ? 0 : (q.press ?? 0) }))));
  return evs;
};
const has = <T extends Ev['t']>(evs: Ev[], t: T) => evs.filter((e): e is Extract<Ev, { t: T }> => e.t === t);
const speed = (m: Match) => Math.hypot(m.core.vx, m.core.vy);
/** a rival's shot from the right, straight at seat 0 */
function shot(m: Match, from = 1100, v = 900) {
  Object.assign(m.players[1], { x: from + 80, y: 450 });
  Object.assign(m.core, { x: from, y: 450, vx: -v, vy: 0, z: 0, vz: 0 });
  m.touches.push({ p: 1, team: 1, tick: m.tick, kind: 1 });
}
const near = (m: Match) => m.core.x - m.players[0].x < 130;

describe('Arena skill moves', () => {
  it('a perfect block sends the shot back at the shooter, faster than it came', () => {
    const m = live();
    shot(m);
    while (!near(m)) step(m);
    const came = speed(m),
      evs = step(m, { held: HELD.MAGNET }, 8);
    expect(has(evs, 'parry')).toMatchObject([{ p: 0, on: 1 }]);
    expect(m.core.vx).toBeGreaterThan(came);
  });
  it('a magnet held too early only stops the shot at the feet', () => {
    const m = live();
    shot(m);
    const evs = step(m, { held: HELD.MAGNET }, 60);
    expect(has(evs, 'parry')).toHaveLength(0);
    expect(has(evs, 'trap')).toHaveLength(1);
    expect(speed(m)).toBeLessThan(120);
    expect(m.score).toEqual([0, 0]);
  });
  it('hammering the magnet key does not give a perfect block each time', () => {
    const m = live(),
      arms: number[] = [];
    for (let i = 0; i < 30; i++) {
      step(m, { held: HELD.MAGNET }, 1);
      if (m.players[0].magArm > 0) arms.push(i);
      step(m, {}, 1);
    }
    expect(arms.length).toBeLessThanOrEqual(6);
  });
  it('the magnet pulls a free core in, slows its user and never takes it off a rival', () => {
    const run = (held: number, theirs: boolean) => {
      const m = live();
      Object.assign(m.core, { x: 880, y: 450 });
      if (theirs) {
        Object.assign(m.players[1], { x: 925, y: 450 });
        m.touches.push({ p: 1, team: 1, tick: m.tick, kind: 0 });
      }
      step(m, { held }, 20);
      return m;
    };
    expect(run(HELD.MAGNET, false).core.x).toBeLessThan(800);
    expect(run(0, false).core.x).toBeCloseTo(880, 0);
    expect(run(HELD.MAGNET, true).core.x).toBeGreaterThan(850);
    const pace = (held: number) => {
      const m = live();
      Object.assign(m.core, { x: 200, y: 100 });
      step(m, { mx: 1, held }, 40);
      return m.players[0].vx;
    };
    expect(pace(HELD.MAGNET)).toBeLessThan(pace(0) * 0.75);
  });
  it('a fake shot spends no strike, leaves the core at the feet and frees the legs', () => {
    const m = live();
    step(m, { press: PRESS.STRIKE, held: HELD.STRIKE, ax: 1 }, 14);
    expect(m.players[0].charging).toBe(true);
    const evs = step(m, { press: PRESS.PASS, held: HELD.STRIKE, ax: 1 }, 20);
    expect(has(evs, 'fake')).toHaveLength(1);
    expect([...has(evs, 'strike'), ...has(evs, 'whiff'), ...has(evs, 'pass')]).toHaveLength(0);
    expect(m.players[0].charging).toBe(false);
  });
  it('a strike into a wall at an angle comes back faster once, and taking it again is a wall pass', () => {
    const m = live();
    Object.assign(m.core, { x: 700, y: 760, vx: 600, vy: 700 });
    m.touches.push({ p: 0, team: 0, tick: m.tick, kind: 1 });
    let before = 0;
    const evs: Ev[] = [];
    for (let i = 0; i < 40 && !has(evs, 'bank').length; i++) {
      before = speed(m);
      evs.push(...step(m));
    }
    expect(has(evs, 'bank')).toMatchObject([{ p: 0 }]);
    expect(speed(m)).toBeGreaterThan(before * 1.05);
    Object.assign(m.players[0], { x: m.core.x + 40, y: m.core.y - 40 });
    expect(has(step(m, {}, 6), 'wallpass')).toMatchObject([{ p: 0 }]);
    expect(m.core.bank).toBe(-1);
  });
  it('the predicted path knows about the lively bounce', () => {
    const end = (lively: boolean) => predictSamples(700, 760, 600, 700, 0.1, 0.6, lively).at(-1)!;
    expect(Math.hypot(end(true).vx, end(true).vy)).toBeGreaterThan(Math.hypot(end(false).vx, end(false).vy) * 1.1);
  });
  it('striking out of a dash that began with the core flicks it up and forward; without the core it stays a dash strike', () => {
    const run = (carry: boolean) => {
      const m = live();
      if (carry) m.touches.push({ p: 0, team: 0, tick: m.tick, kind: 0 });
      else Object.assign(m.core, { x: 860, y: 450 });
      step(m, { mx: carry ? 0.4 : 0, ax: 1 }, 4);
      const evs = step(m, { mx: 1, ax: 1, press: PRESS.DASH }, 3);
      evs.push(...step(m, { mx: 1, ax: 1, press: PRESS.STRIKE }, 1), ...step(m, { mx: 1, ax: 1, press: PRESS.STRIKE_UP }, 14));
      return { m, kind: has(evs, 'strike')[0]?.kind };
    };
    const a = run(true);
    expect(a.kind).toBe(STRIKE_KIND.flip);
    expect(a.m.core.z).toBeGreaterThan(10);
    expect(a.m.core.vx).toBeGreaterThan(600);
    expect(run(false).kind).not.toBe(STRIKE_KIND.flip);
  });
  it('a charged strike at a core in the air spikes it down, harder than a volley', () => {
    const run = (hold: number) => {
      const m = live();
      step(m, { press: PRESS.STRIKE, held: HELD.STRIKE, ax: 1 }, hold);
      Object.assign(m.core, { x: 745, y: 450, z: 50, vz: 40 });
      const evs = step(m, { press: PRESS.STRIKE_UP, ax: 1 }, 10);
      return { m, e: has(evs, 'strike')[0] };
    };
    const high = run(24),
      tap = run(2);
    expect(high.e.kind).toBe(STRIKE_KIND.spike);
    expect(high.m.core.z).toBe(0);
    expect(tap.e.kind).toBe(STRIKE_KIND.volley);
    expect(high.e.speed).toBeGreaterThan(tap.e.speed);
  });
  it('two rivals striking together send the core straight up and it belongs to nobody, but not twice in a row', () => {
    const m = live();
    const meet = () => {
      Object.assign(m.players[0], { x: 700, y: 450, vx: 0, vy: 0, strikeCd: 0 });
      Object.assign(m.players[1], { x: 790, y: 450, vx: 0, vy: 0, strikeCd: 0 });
      Object.assign(m.core, { x: 745, y: 450, vx: 0, vy: 0, z: 0, vz: 0, loose: false });
      const evs = step(m, { press: PRESS.STRIKE, ax: 1 }, 1, { press: PRESS.STRIKE, ax: -1 });
      evs.push(...step(m, { press: PRESS.STRIKE_UP, ax: 1 }, 8, { press: PRESS.STRIKE_UP, ax: -1 }));
      return evs;
    };
    expect(has(meet(), 'clash')).toHaveLength(1);
    expect(m.core.z).toBeGreaterThan(20);
    expect(speed(m)).toBeLessThan(200);
    expect(m.core.loose).toBe(true);
    expect(has(step(m, {}, 60), 'over')).toHaveLength(0);
    expect(has(meet(), 'clash')).toHaveLength(0);
  });
  it('each awakening holds exactly one finisher, armed by the awakening key', () => {
    for (const hero of ['kai', 'ren', 'sora', 'vex', 'astra'] as const) {
      const m = live(hero),
        p = m.players[0];
      Object.assign(p, { resonance: 999 });
      step(m, {}, 2);
      step(m, { press: PRESS.FORM }, 2);
      expect(p.fin, hero).toBe(1);
      const armed = step(m, { press: PRESS.FORM }, 2);
      expect(has(armed, 'finarm')).toHaveLength(1);
      Object.assign(m.core, { x: 745, y: 450, vx: 0, vy: 0, z: 0, vz: 0 });
      const evs = step(m, { press: PRESS.STRIKE, ax: 1 }, 1);
      evs.push(...step(m, { press: PRESS.STRIKE_UP, ax: 1 }, 10));
      expect(has(evs, 'finisher'), hero).toHaveLength(1);
      expect(has(evs, 'strike')[0].kind).toBe(STRIKE_KIND.finisher);
      expect(p.fin).toBe(0);
      expect(m.core.fin).toBe(true);
      expect(m.core.x).toBeGreaterThan(0);
      expect(m.core.x).toBeLessThan(FIELD.w);
      expect(has(step(m, { press: PRESS.FORM }, 2), 'finarm')).toHaveLength(0);
    }
  });
  it('the highest awakening can be earned again after it ends', () => {
    for (const hero of ['kai', 'ren', 'sora', 'vex', 'astra'] as const) {
      const m = live(hero),
        p = m.players[0],
        top = HEROES[hero].forms.length - 1;
      for (let f = 1; f <= top; f++) {
        p.resonance = 100;
        p.formT = Math.min(p.formT, 1);
        step(m, {}, 3);
        step(m, { press: PRESS.FORM }, 2);
        expect(p.form, hero).toBe(f);
      }
      p.formT = 1;
      step(m, {}, 3);
      expect(p.form).toBe(0);
      expect(p.formReady).toBe(0);
      expect(p.resonance).toBeLessThan(HEROES[hero].forms[top].threshold);
      expect(has(step(m, { press: PRESS.FORM }, 60), 'form')).toHaveLength(0);
      p.resonance = HEROES[hero].forms[top].threshold;
      step(m, {}, 2);
      expect(p.formReady).toBe(top);
      step(m, { press: PRESS.FORM }, 2);
      expect(p.form, hero).toBe(top);
      expect(p.fin).toBe(1);
    }
  });
  it('a finisher can still be blocked perfectly, and then it is over', () => {
    const m = live();
    shot(m, 1100, 1500);
    Object.assign(m.core, { heat: 'vex', heatP: 1, heatT: 2, fin: true });
    while (m.core.x - m.players[0].x > 200) step(m);
    expect(has(step(m, { held: HELD.MAGNET }, 8), 'parry')).toHaveLength(1);
    expect(m.core.fin).toBe(false);
  });
  it('online inputs carry the lift and the magnet', () => {
    const msg = { t: 'in', frames: [{ s: 1, mx: 0, my: 0, ax: 1, ay: 0, h: HELD.MAGNET | HELD.HELP, p: PRESS.FLICK }] };
    const got = JSON.stringify(parseClient(JSON.stringify(msg)));
    expect(got).toContain(`"h":${HELD.MAGNET | HELD.HELP}`);
    expect(got).toContain(`"p":${PRESS.FLICK}`);
  });
  it('an old save gets free keys for the lift and the magnet', () => {
    const raw = JSON.parse(exportProfile(blankProfile()));
    raw.settings.bindings.dash = ['KeyX'];
    delete raw.settings.bindings.magnet;
    const back = parseProfile(JSON.stringify(raw));
    if (!back.ok) throw new Error(back.why);
    const b = back.profile.settings.bindings;
    expect(b.magnet[0]).not.toBe('KeyX');
    expect(
      Object.values(b)
        .flat()
        .filter(k => k === b.magnet[0]),
    ).toHaveLength(1);
  });
  it('the block drill counts perfect blocks only', () => {
    const run = (window: number) => {
      const def = DRILL_BY_ID.perfect_block,
        m = new Match(drillConfig(def, 'kai', 3, 'aetherfall')),
        d = new Drill(def, 3);
      for (let t = 0; t < 40 * 60 && d.state !== 'done' && d.state !== 'failed'; t++) {
        const me = m.players[0],
          eta = (Math.hypot(m.core.x - me.x, m.core.y - me.y) - 60) / Math.max(1, speed(m)),
          evs = m.step([{ ...NO_INPUT, held: speed(m) > 300 && eta < window ? HELD.MAGNET : 0 }, NO_INPUT]);
        d.step(m, evs);
      }
      return d;
    };
    expect(run(0.12).state).toBe('done');
    expect(run(0.5).progress).toBe(0);
  });
});
