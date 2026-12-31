import { describe, expect, it } from 'vitest';
import { helpAim, passTarget } from '../../arena/core/aim';
import { keyLabel, SPLIT_P1, SPLIT_P2 } from '../../arena/presentation/input';
import { onPost } from '../../arena/core/geometry';
import { Match } from '../../arena/core/sim';
import { FIELD, GOAL_BOT, HELD, NO_INPUT, PRESS, type HeroId, type Input, type MatchCfg } from '../../arena/core/types';
import { HEROES } from '../../arena/content/kits';
import { FORMS, formIdOf } from '../../presentation/forms/forms';

const cfg = (n: number): MatchCfg => ({
  mode: n === 1 ? '1v1' : n === 2 ? '2v2' : '3v3',
  seed: 5,
  duration: 300,
  overtime: 120,
  goalLimit: 0,
  cup: false,
  practice: false,
  arena: 'aetherfall',
  seats: [...Array(n * 2)].map((_, i) => ({
    team: (i < n ? 0 : 1) as 0 | 1,
    hero: (['kai', 'sora', 'vex'] as HeroId[])[i % n],
    name: `A${i}`,
    human: i === 0,
  })),
});
/** a live match with everyone parked out of the way and the core at rest */
const live = (n = 1) => {
  const m = new Match(cfg(n));
  while (m.phase !== 'live') m.step(m.players.map(() => NO_INPUT));
  m.players.forEach((p, i) => {
    p.x = 120 + i * 90;
    p.y = 840;
  });
  Object.assign(m.core, { x: 800, y: 450, vx: 0, vy: 0 });
  return m;
};
const step = (m: Match, me: Partial<Input> = {}) => m.step(m.players.map((_, i) => (i === 0 ? { ...NO_INPUT, ax: 1, ...me } : NO_INPUT)));
const speed = (m: Match) => Math.hypot(m.core.vx, m.core.vy);

describe('Arena input memory', () => {
  it('a strike pressed just before the last one has recovered still happens, once', () => {
    const m = live(),
      p = m.players[0];
    Object.assign(p, { x: 740, y: 450, strikeCd: 0.1 });
    step(m, { press: PRESS.STRIKE | PRESS.STRIKE_UP });
    let hits = 0;
    for (let i = 0; i < 40; i++) hits += step(m).filter(e => e.t === 'strike').length;
    expect(hits).toBe(1);
    expect(m.core.vx).toBeGreaterThan(200);
  });
  it('a press that comes far too early is forgotten', () => {
    const m = live(),
      p = m.players[0];
    Object.assign(p, { x: 740, y: 450, strikeCd: 0.4 });
    step(m, { press: PRESS.STRIKE | PRESS.STRIKE_UP });
    let hits = 0;
    for (let i = 0; i < 60; i++) hits += step(m).filter(e => e.t === 'strike').length;
    expect(hits).toBe(0);
  });
  it('a waiting press survives saving and restoring', () => {
    const m = live();
    Object.assign(m.players[0], { x: 740, y: 450, strikeCd: 0.1 });
    step(m, { press: PRESS.STRIKE | PRESS.STRIKE_UP });
    const r = Match.restore(m.serialize());
    expect(r.players[0].buf).toBe(m.players[0].buf);
    for (let i = 0; i < 30; i++) {
      step(m);
      step(r);
    }
    expect(r.hash()).toBe(m.hash());
  });
});
describe('Arena strikes and passes', () => {
  it('striking out of a dash hits harder than a tap', () => {
    const tap = live();
    Object.assign(tap.players[0], { x: 735, y: 450 });
    step(tap, { press: PRESS.STRIKE });
    step(tap, { press: PRESS.STRIKE_UP });
    let a = 0;
    for (let i = 0; i < 12; i++) {
      step(tap);
      a = Math.max(a, speed(tap));
    }
    const m = live();
    Object.assign(m.players[0], { x: 660, y: 450, energy: 100 });
    step(m, { mx: 1, press: PRESS.DASH });
    let b = 0,
      kind = -1;
    for (let i = 0; i < 16; i++) {
      for (const e of step(m, { mx: 1, press: i === 1 ? PRESS.STRIKE : 0 })) if (e.t === 'strike') kind = e.kind;
      b = Math.max(b, speed(m));
    }
    expect(kind).toBe(5);
    expect(b).toBeGreaterThan(a * 1.2);
  });
  it('the core leaves exactly along the aim, however it was moving', () => {
    const m = live();
    Object.assign(m.players[0], { x: 740, y: 450 });
    Object.assign(m.core, { vx: -60, vy: 180 });
    step(m, { press: PRESS.STRIKE });
    step(m, { press: PRESS.STRIKE_UP });
    for (let i = 0; i < 12 && m.core.vx <= 0; i++) step(m);
    expect(m.core.vx).toBeGreaterThan(300);
    expect(Math.abs(m.core.vy / m.core.vx)).toBeLessThan(0.02);
  });
  it('a pass aimed roughly at a teammate goes to them', () => {
    const m = live(2);
    Object.assign(m.players[0], { x: 740, y: 450 });
    Object.assign(m.players[1], { x: 1150, y: 260, vx: 0, vy: 0 });
    step(m, { ax: 0.98, ay: -0.2, press: PRESS.PASS });
    let near = 999;
    for (let i = 0; i < 80; i++) {
      step(m, { ax: 0.98, ay: -0.2 });
      near = Math.min(near, Math.hypot(m.core.x - m.players[1].x, m.core.y - m.players[1].y));
    }
    // close control takes a pass over at 86 from the middle of the body
    expect(near).toBeLessThan(75);
  });
  it('a pass never picks an opponent or a teammate behind the aim', () => {
    const m = live(2),
      [me, mate, foe] = m.players;
    Object.assign(me, { x: 800, y: 450 });
    Object.assign(foe, { x: 1100, y: 450 });
    Object.assign(mate, { x: 500, y: 450 });
    expect(passTarget(m.players, me, 1, 0, m.core)).toBe(-1);
    expect(passTarget(m.players, me, -1, 0, m.core)).toBe(1);
  });
});
describe('Arena aim help', () => {
  const from = { x: 2000, y: 675 },
    dir = (y: number): [number, number] => {
      const d = Math.hypot(400, y - 675);
      return [400 / d, (y - 675) / d];
    };
  it('turns a near miss into the opening and leaves everything else alone', () => {
    const [ax, ay] = helpAim(0, ...dir(GOAL_BOT + 10), from),
      at = from.y + (ay / ax) * (FIELD.w - from.x);
    expect(at).toBeLessThan(GOAL_BOT);
    const wide = dir(1100);
    expect(helpAim(0, ...wide, from)).toEqual(wide);
    const good = dir(675);
    expect(helpAim(0, ...good, from)).toEqual(good);
    expect(helpAim(0, -1, 0, from)).toEqual([-1, 0]);
  });
  it('only acts for a player who has it switched on', () => {
    const shot = (held: number) => {
      const m = live();
      Object.assign(m.core, { x: from.x, y: from.y });
      Object.assign(m.players[0], { x: 1940, y: 675 });
      const [ax, ay] = dir(GOAL_BOT + 10);
      step(m, { ax, ay, held, press: PRESS.STRIKE });
      step(m, { ax, ay, held, press: PRESS.STRIKE_UP });
      for (let i = 0; i < 10 && speed(m) < 100; i++) step(m, { ax, ay, held });
      return m.core.vy / m.core.vx;
    };
    const plain = shot(0);
    expect(plain).toBeCloseTo((GOAL_BOT + 10 - 675) / 400, 2);
    expect(shot(HELD.HELP)).toBeLessThan(plain - 0.01);
  });
});
describe('Arena ball handling', () => {
  const tap = (m: Match, more: Partial<Input> = {}) => {
    step(m, { held: HELD.HELP, press: PRESS.STRIKE, ...more });
    const seen = step(m, { held: HELD.HELP, press: PRESS.STRIKE_UP, ...more });
    for (let i = 0; i < 16; i++) seen.push(...step(m, { held: HELD.HELP, ...more }));
    return seen;
  };
  it('with aim help a core behind or beside you is struck along the aim, and passes you instead of bouncing off', () => {
    for (const [dx, dy] of [
      [-70, 0],
      [0, 70],
      [-50, -50],
    ]) {
      const m = live();
      Object.assign(m.players[0], { x: 800, y: 675 });
      Object.assign(m.core, { x: 800 + dx, y: 675 + dy });
      expect(tap(m).filter(e => e.t === 'strike').length, `${dx},${dy}`).toBe(1);
      expect(m.core.vx).toBeGreaterThan(300);
      expect(Math.abs(m.core.vy / m.core.vx)).toBeLessThan(0.05);
    }
  });
  it('steps in for a core just out of reach, and never for one far away or without aim help', () => {
    const at = (gap: number, help = true) => {
      const m = live();
      Object.assign(m.players[0], { x: 800 - gap, y: 450 });
      return tap(m, help ? {} : { held: 0 }).filter(e => e.t === 'strike').length;
    };
    expect(at(135)).toBe(1);
    expect(at(135, false)).toBe(0);
    expect(at(260)).toBe(0);
  });
  it('a loose core stays at the feet of a running athlete, but not while an opponent contests it', () => {
    const m = live(),
      [p, foe] = m.players;
    Object.assign(p, { x: 740, y: 450 });
    for (let i = 0; i < 45; i++) step(m, { mx: 0.7, my: -0.7 });
    expect(Math.hypot(m.core.x - p.x, m.core.y - p.y)).toBeLessThan(80);
    Object.assign(p, { x: 700, y: 450, vx: 0, vy: 0 });
    Object.assign(m.core, { x: 765, y: 450, vx: 0, vy: 0 });
    Object.assign(foe, { x: 830, y: 450, vx: 0, vy: 0 });
    step(m, { my: -1 });
    expect(speed(m)).toBe(0);
  });
  it("Kai's Comet Feint takes the core along", () => {
    const m = live();
    Object.assign(m.players[0], { x: 740, y: 450, energy: 100 });
    step(m, { my: 1, held: HELD.HELP, press: PRESS.B });
    for (let i = 0; i < 9; i++) step(m, { held: HELD.HELP });
    expect(Math.abs(m.core.y - 450)).toBeGreaterThan(80);
    expect(Math.hypot(m.core.x - m.players[0].x, m.core.y - m.players[0].y)).toBeLessThan(110);
  });
});
describe('Arena goals and labels', () => {
  it('a shot that brushes a defender on the way in belongs to the shooter', () => {
    const m = live(2);
    m.touches.push({ p: 0, team: 0, tick: m.tick - 20, kind: 1 }, { p: 2, team: 1, tick: m.tick - 2, kind: 0 });
    Object.assign(m.core, { x: FIELD.w - 60, y: FIELD.h / 2, vx: 1400, vy: 0 });
    let goal: { scorer: number; own: boolean } | null = null;
    for (let i = 0; i < 30; i++) for (const e of step(m)) if (e.t === 'goal') goal = e;
    expect(goal).toMatchObject({ scorer: 0, own: false });
  });
  it('two players on one keyboard never share a key, and the awakening is not the pause key', () => {
    const a = Object.values(SPLIT_P1).flat(),
      b = Object.values(SPLIT_P2).flat();
    expect(b.filter(k => a.includes(k))).toEqual([]);
    expect(SPLIT_P2.form).toEqual(['Quote']);
    expect(keyLabel('Semicolon')).toBe(';');
  });
  it('a form is called the same on the pitch as in its painting', () => {
    for (const h of Object.values(HEROES))
      h.forms.forEach((f, i) => {
        const id = formIdOf(h.id, i);
        if (id) expect(FORMS[id].name.join(' ')).toBe(f.name);
      });
  });
});

describe('Arena aim help on the ball', () => {
  const HELP = HELD.HELP;
  it('a swing thrown early waits for the core and still lands', () => {
    const m = live(),
      p = m.players[0];
    Object.assign(p, { x: 640, y: 450 });
    Object.assign(m.core, { x: 900, y: 450, vx: -620 });
    const evs = step(m, { held: HELP, press: PRESS.STRIKE | PRESS.STRIKE_UP });
    for (let i = 0; i < 30; i++) evs.push(...step(m, { held: HELP }));
    expect(evs.filter(e => e.t === 'strike')).toHaveLength(1);
    expect(m.core.vx).toBeGreaterThan(300);
  });
  it('a much earlier swing keeps waiting while the core rolls at you', () => {
    const m = live(),
      p = m.players[0];
    Object.assign(p, { x: 520, y: 450 });
    Object.assign(m.core, { x: 900, y: 450, vx: -480 });
    const evs = step(m, { held: HELP, press: PRESS.STRIKE | PRESS.STRIKE_UP });
    for (let i = 0; i < 70; i++) evs.push(...step(m, { held: HELP }));
    expect(evs.filter(e => e.t === 'whiff')).toHaveLength(0);
    expect(evs.filter(e => e.t === 'strike')).toHaveLength(1);
  });
  it('a swing at nothing costs no recovery with help on', () => {
    const m = live(),
      p = m.players[0];
    Object.assign(p, { x: 200, y: 450 });
    step(m, { held: HELP, press: PRESS.STRIKE | PRESS.STRIKE_UP });
    for (let i = 0; i < 32; i++) step(m, { held: HELP });
    expect(p.strikeCd).toBe(0);
  });
  it('boosting into a loose core knocks it on, and only with help on', () => {
    const run = (held: number) => {
      const m = live(),
        p = m.players[0];
      Object.assign(p, { x: 560, y: 450, boost: 100 });
      let top = 0;
      for (let i = 0; i < 60; i++) {
        step(m, { mx: 1, held: held | HELD.BOOST });
        top = Math.max(top, m.core.vx);
      }
      return top;
    };
    expect(run(HELP)).toBeGreaterThan(700);
    expect(run(HELP)).toBeGreaterThan(run(0));
  });
  it('boosting toward your own goal never knocks the core into it', () => {
    const m = live(),
      p = m.players[0];
    Object.assign(p, { x: 1000, y: 450, boost: 100 });
    const evs = [];
    for (let i = 0; i < 60; i++) evs.push(...step(m, { mx: -1, ax: -1, held: HELP | HELD.BOOST }));
    expect(evs.filter(e => e.t === 'strike')).toHaveLength(0);
  });
});
describe('goal posts', () => {
  it('a bounce exactly on a post is told apart from any other wall bounce', () => {
    expect(onPost(0, FIELD.h / 2)).toBe(false);
    expect(onPost(FIELD.w / 2, 0)).toBe(false);
    expect(onPost(0, FIELD.h / 2 - FIELD.goalW / 2)).toBe(true);
    expect(onPost(FIELD.w, FIELD.h / 2 + FIELD.goalW / 2)).toBe(true);
  });
});
