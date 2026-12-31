import { describe, expect, it } from 'vitest';
import { Match } from '../../arena/core/sim';
import { DRILL_BY_ID, Drill, drillConfig } from '../../arena/core/drills';
import { NO_INPUT, PRESS, STRIKE_KIND, type Ev, type HeroId, type Input, type MatchCfg } from '../../arena/core/types';
import { DEFAULT_BINDINGS } from '../../arena/presentation/input';
import { parseProfile, exportProfile, blankProfile } from '../../arena/save/save';

const cfg = (hero: HeroId = 'kai', n = 1): MatchCfg => ({
  mode: n === 1 ? '1v1' : '2v2',
  seed: 5,
  duration: 300,
  overtime: 120,
  goalLimit: 0,
  cup: false,
  practice: false,
  arena: 'aetherfall',
  seats: [...Array(n * 2)].map((_, i) => ({ team: (i < n ? 0 : 1) as 0 | 1, hero: i < n ? hero : 'vex', name: `A${i}`, human: i === 0 })),
});
/** seat 0 at 700/450 with the core at its feet, everyone else out of the way */
function live(hero: HeroId = 'kai', n = 1) {
  const m = new Match(cfg(hero, n));
  while (m.phase !== 'live') m.step(m.players.map(() => NO_INPUT));
  m.players.forEach((p, i) => Object.assign(p, i ? { x: 1500, y: 60 + i * 70 } : { x: 700, y: 450 }));
  Object.assign(m.core, { x: 745, y: 450, vx: 0, vy: 0 });
  return m;
}
const step = (m: Match, me: Partial<Input> = {}, ticks = 1): Ev[] => {
  const evs: Ev[] = [];
  for (let i = 0; i < ticks; i++)
    evs.push(...m.step(m.players.map((_, k) => (k ? NO_INPUT : { ...NO_INPUT, ...me, press: i ? 0 : (me.press ?? 0) }))));
  return evs;
};
const has = <T extends Ev['t']>(evs: Ev[], t: T) => evs.filter((e): e is Extract<Ev, { t: T }> => e.t === t);

describe('Arena: ways past a rival', () => {
  it('the core clings to a runner through a full turn', () => {
    const m = live();
    m.touches.push({ p: 0, team: 0, tick: m.tick - 30, kind: 0 });
    for (const [mx, my] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      step(m, { mx, my, ax: mx, ay: my }, 26);
      const p = m.players[0];
      expect(Math.hypot(m.core.x - p.x, m.core.y - p.y)).toBeLessThan(95);
      expect(m.core.holder).toBe(0);
    }
  });
  it('a lifted core flies over a rival instead of bouncing off, and that is announced once', () => {
    const run = (press: number) => {
      const m = live();
      Object.assign(m.players[1], { x: 860, y: 450 });
      const evs = step(m, { mx: 1, my: 0, ax: 1, ay: 0, press }, 40);
      return { m, evs };
    };
    const up = run(PRESS.FLICK);
    expect(has(up.evs, 'flick')).toHaveLength(1);
    expect(has(up.evs, 'over')).toMatchObject([{ t: 'over', p: 0, over: 1 }]);
    expect(up.m.core.x).toBeGreaterThan(860);
    expect(has(run(0).evs, 'over')).toHaveLength(0);
  });
  it('lifted again while it falls it goes up to the sky, and comes to rest on the ground in the end', () => {
    const m = live();
    step(m, { press: PRESS.FLICK, ax: 1 });
    for (let i = 0; i < 60 && (m.core.vz > 0 || m.core.z > 60); i++) step(m, { mx: 1, ax: 1 });
    const again = has(step(m, { press: PRESS.FLICK, mx: 1, ax: 1 }), 'flick');
    expect(again).toMatchObject([{ t: 'flick', p: 0, n: 2 }]);
    expect(m.core.deck).toBe(1);
    step(m, {}, 420);
    expect(m.core.z).toBe(0);
    expect(m.core.juggle).toBe(0);
  });
  it('a strike in the air is a volley and harder than the same strike on the ground', () => {
    const shot = (z: number) => {
      const m = live();
      Object.assign(m.core, { z, vz: z ? 200 : 0 });
      step(m, { ax: 1, press: PRESS.STRIKE });
      return has(step(m, { ax: 1, press: PRESS.STRIKE_UP }, 14), 'strike')[0];
    };
    expect(shot(40).kind).toBe(STRIKE_KIND.volley);
    expect(shot(40).speed).toBeGreaterThan(shot(0).speed * 1.1);
  });
  it('a slide into whoever carries the core wins it', () => {
    const m = live();
    Object.assign(m.players[1], { x: 800, y: 450 });
    Object.assign(m.core, { x: 850, y: 450 });
    m.touches.push({ p: 1, team: 1, tick: m.tick - 30, kind: 0 });
    step(m, {}, 3);
    expect(m.core.holder).toBe(1);
    const evs = step(m, { mx: 1, ax: 1, press: PRESS.SLIDE }, 14);
    expect(has(evs, 'tackle')).toMatchObject([{ t: 'tackle', p: 0, on: 1 }]);
    expect(m.players[1].stagger + m.players[1].staggerImm).toBeGreaterThan(0);
  });
  it('a teammate takes a lob down', () => {
    const m = live('kai', 2);
    Object.assign(m.players[1], { x: 900, y: 450 });
    Object.assign(m.core, { x: 820, vx: 500, z: 70, vz: -20 });
    m.touches.push({ p: 0, team: 0, tick: m.tick - 5, kind: 1 });
    expect(has(step(m, {}, 20), 'pass')).toMatchObject([{ t: 'pass', from: 0, to: 1 }]);
    expect(m.core.z).toBe(0);
  });
});

describe('Arena: an awakening changes the game', () => {
  const awaken = (hero: HeroId) => {
    const m = live(hero);
    m.players[0].resonance = 45;
    Object.assign(m.players[1], { x: 860, y: 450 });
    m.players[0].energy = 5;
    const evs = step(m, { ax: 1, press: PRESS.FORM }, 2);
    return { m, evs };
  };
  it('throws rivals back, fills the boost and lights the core', () => {
    const { m } = awaken('kai');
    expect(m.players[0].form).toBe(1);
    expect(m.players[0].energy).toBeGreaterThan(95);
    expect(m.players[1].stagger).toBeGreaterThan(0);
    expect(m.players[1].vx).toBeGreaterThan(100);
    step(m, { ax: 1 }, 20);
    expect(m.core.heat).toBe('kai');
  });
  it("each hero's element does its own thing to a rival in the way", () => {
    const meet = (hero: HeroId) => {
      const m = live(hero);
      Object.assign(m.players[1], { x: 900, y: 450 });
      Object.assign(m.core, { x: 780, vx: 1100, heat: hero, heatT: 120, heatP: 0, phased: 1 });
      m.touches.push({ p: 0, team: 0, tick: m.tick - 20, kind: 1 });
      step(m, {}, 14);
      return m;
    };
    const fire = meet('kai'),
      rift = meet('vex'),
      ember = meet('ren'),
      weight = meet('astra');
    expect(fire.players[1].stagger).toBeGreaterThan(0);
    expect(fire.core.x).toBeLessThan(960);
    expect(rift.core.x).toBeGreaterThan(940);
    expect(rift.players[1].stagger).toBe(0);
    expect(ember.core.x).toBeLessThan(900);
    expect(weight.core.x).toBeLessThan(900);
  });
  it('the light of Sora turns a shot toward the open corner', () => {
    const at = (heat: '' | 'sora') => {
      const m = live('sora');
      Object.assign(m.players[1], { x: 2340, y: 745 });
      Object.assign(m.core, { x: 1800, y: 675, vx: 1200, heat, heatT: heat ? 120 : 0, heatP: 0 });
      step(m, {}, 20);
      return m.core.y;
    };
    expect(at('')).toBeCloseTo(675, 0);
    expect(at('sora')).toBeLessThan(665);
  });
  it('a rival who touches the core puts the fire out', () => {
    const m = live('kai');
    Object.assign(m.players[1], { x: 850, y: 450 });
    Object.assign(m.core, { x: 790, vx: 250, heat: 'kai', heatT: 200, heatP: 0, phased: 1 });
    step(m, {}, 20);
    expect(m.core.heat).toBe('');
  });
});

describe('Arena: the lift in drills and saves', () => {
  it('the ninth drill counts lifts over the rival', () => {
    const def = DRILL_BY_ID.over_top,
      d = new Drill(def, 3),
      m = new Match(drillConfig(def, 'kai', 3, 'aetherfall'));
    for (let i = 0; i < 60 * 70 && d.state !== 'done' && d.state !== 'failed'; i++) {
      const me = m.players[0],
        r = m.players.find(p => p.team === 1)!,
        dx = r.x - me.x,
        dy = r.y - me.y,
        l = Math.hypot(dx, dy) || 1,
        inp = { ...NO_INPUT, mx: dx / l, my: dy / l, ax: dx / l, ay: dy / l, press: l < 175 ? PRESS.FLICK : 0 };
      d.step(m, m.step(m.players.map(p => (p === me ? inp : NO_INPUT))));
    }
    expect(d.state).toBe('done');
  });
  it('an older save gets a free key for it', () => {
    const p = blankProfile(),
      old = JSON.parse(exportProfile({ ...p, settings: { ...p.settings, bindings: { ...DEFAULT_BINDINGS, dash: ['KeyV'] } } }));
    delete old.settings.bindings.flick;
    delete old.settings.bindings.magnet;
    const r = parseProfile(JSON.stringify(old));
    expect(r.ok && r.profile.settings.bindings.flick).toEqual(['KeyX']);
    expect(r.ok && r.profile.settings.bindings.magnet).toEqual(['KeyB']);
    expect(r.ok && r.profile.settings.bindings.dash).toEqual(['KeyV']);
  });
});
