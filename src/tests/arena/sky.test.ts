import { describe, expect, it } from 'vitest';
import { TRICKS, type TrickId } from '../../arena/core/chain';
import { LAUNCH_PADS } from '../../arena/core/geometry';
import { landing } from '../../arena/core/levels';
import { Match } from '../../arena/core/sim';
import {
  CORE_R,
  FIELD,
  HELD,
  NO_INPUT,
  PLAYER_R,
  PRESS,
  STRIKE_KIND,
  type Ev,
  type HeroId,
  type Input,
  type MatchCfg,
} from '../../arena/core/types';

const MID = FIELD.h / 2,
  X = 1000;
const cfg = (n: number): MatchCfg => ({
  mode: n === 1 ? '1v1' : '2v2',
  seed: 5,
  duration: 300,
  overtime: 120,
  goalLimit: 0,
  cup: false,
  practice: false,
  arena: 'aetherfall',
  seats: [...Array(n * 2)].map((_, i) => ({
    team: (i < n ? 0 : 1) as 0 | 1,
    hero: (i < n ? 'kai' : 'vex') as HeroId,
    name: `A${i}`,
    human: i === 0,
  })),
});
/** seat 0 in the middle with full boost, everyone else and the core far away */
function live(n = 1) {
  const m = new Match(cfg(n));
  while (m.phase !== 'live') m.step(m.players.map(() => NO_INPUT));
  m.players.forEach((p, i) => Object.assign(p, i ? { x: 2200, y: 200 + i * 90, energy: 100 } : { x: X, y: MID, energy: 100 }));
  Object.assign(m.core, { x: 300, y: 1200, vx: 0, vy: 0 });
  return m;
}
type Keys = Partial<Input>;
const step = (m: Match, me: Keys = {}, ticks = 1, foe: Keys = {}): Ev[] => {
  const evs: Ev[] = [];
  for (let i = 0; i < ticks; i++)
    evs.push(
      ...m.step(
        m.players.map((p, k) => {
          const q = k === 0 ? me : p.team === 1 ? foe : {};
          return { ...NO_INPUT, ...q, press: i ? 0 : (q.press ?? 0) };
        }),
      ),
    );
  return evs;
};
const has = <T extends Ev['t']>(evs: Ev[], t: T) => evs.filter(e => e.t === t) as (Ev & { t: T })[];
const tricks = (evs: Ev[]): TrickId[] => has(evs, 'trick').map(e => TRICKS[e.trick]);
const boost = { mx: 1, ax: 1, held: HELD.BOOST },
  pace = (m: Match, i = 0) => Math.hypot(m.players[i].vx, m.players[i].vy);
/** seat 0 in the sky, hovering */
function up(m: Match) {
  step(m, { ax: 1, held: HELD.FLY, press: PRESS.DASH }, 60);
  Object.assign(m.players[0], { x: X, y: MID, vx: 0, vy: 0, energy: 100, dashCd: 0 });
}
const skyCore = (m: Match, x: number, y = MID, z = 0) =>
  Object.assign(m.core, { x, y, vx: 0, vy: 0, z, vz: 0, deck: 1, alt: 1, skyT: 190 });

describe('Arena: supersonic', () => {
  it('a second of boosting breaks the barrier, and braking ends it', () => {
    const m = live();
    m.players[0].x = 200;
    const evs = step(m, boost, 80);
    expect(has(evs, 'sonic')).toHaveLength(1);
    expect(pace(m)).toBeGreaterThan(780);
    step(m, { ax: 1 }, 40);
    expect(m.players[0].sonic).toBe(0);
    expect(pace(m)).toBeLessThan(60);
  });
  it('turns wider the faster it goes, and a wall ends it', () => {
    const m = live();
    m.players[0].x = 200;
    step(m, boost, 80);
    step(m, { my: 1, ay: 1, held: HELD.BOOST }, 12);
    expect(m.players[0].vx).toBeGreaterThan(250);
    const w = live();
    w.players[0].x = 1500;
    step(w, boost, 100);
    expect(w.players[0].x).toBeGreaterThan(FIELD.w - 40);
    expect(w.players[0].sonic).toBe(0);
  });
  it('knocks a rival out and the core loose, then leaves them alone for a while', () => {
    const m = live(),
      foe = m.players[1];
    m.players[0].x = 200;
    step(m, boost, 60);
    Object.assign(foe, { x: 1000, y: MID });
    Object.assign(m.core, { x: 1048, y: MID });
    const evs = step(m, boost, 50);
    expect(has(evs, 'ko')).toMatchObject([{ p: 0, on: 1 }]);
    expect(foe.stagger).toBeGreaterThan(0.5);
    expect(foe.koImm).toBeGreaterThan(3);
    expect(m.players[0].stats.kos).toBe(1);
    step(m, {}, 80);
    expect(foe.stagger).toBe(0);
  });
  it('a dash or a slide gets out of the way, a perfect block turns it round', () => {
    const meet = (foe: Keys) => {
      const m = live(),
        q = m.players[1];
      m.players[0].x = 200;
      step(m, boost, 70);
      Object.assign(q, { x: m.players[0].x + 130, y: MID, vx: 0, vy: 0 });
      return { m, evs: step(m, boost, 14, foe) };
    };
    expect(has(meet({}).evs, 'ko')).toMatchObject([{ p: 0, on: 1 }]);
    expect(has(meet({ my: 1, ay: 1, press: PRESS.DASH }).evs, 'ko')).toHaveLength(0);
    expect(has(meet({ my: 1, ay: 1, press: PRESS.SLIDE }).evs, 'ko')).toHaveLength(0);
    const held = meet({ ax: -1, held: HELD.MAGNET });
    expect(has(held.evs, 'ko')).toMatchObject([{ p: 1, on: 0 }]);
    expect(tricks(held.evs)).toContain('ground');
  });
});

describe('Arena: the slide', () => {
  const facing = (foe: Keys = {}) => {
    const m = live(),
      q = m.players[1];
    Object.assign(q, { x: X + 210, y: MID });
    Object.assign(m.core, { x: X + 164, y: MID });
    step(m, {}, 4, { ax: -1, ...foe });
    expect(m.core.holder).toBe(1);
    return m;
  };
  it('wins the core from whoever carries it, a dash does not', () => {
    const m = facing(),
      evs = step(m, { mx: 1, ax: 1, press: PRESS.SLIDE }, 24, { ax: -1 });
    expect(has(evs, 'tackle')).toMatchObject([{ p: 0, on: 1 }]);
    expect(m.core.holder).toBe(0);
    const d = facing();
    expect(has(step(d, { mx: 1, ax: 1, press: PRESS.DASH }, 24, { ax: -1 }), 'tackle')).toHaveLength(0);
  });
  it('taking it from a charging rival pays in boost', () => {
    const m = facing();
    step(m, {}, 6, { ax: -1, press: PRESS.STRIKE, held: HELD.STRIKE });
    m.players[0].energy = 40;
    const evs = step(m, { mx: 1, ax: 1, press: PRESS.SLIDE }, 20, { ax: -1, held: HELD.STRIKE });
    expect(tricks(evs)).toContain('snatch');
    expect(m.players[0].energy).toBeGreaterThan(55);
  });
  it('can end in a shot of its own', () => {
    const m = live();
    Object.assign(m.core, { x: X + 90, y: MID });
    step(m, { mx: 1, ax: 1, press: PRESS.SLIDE }, 5);
    const evs = step(m, { mx: 1, ax: 1, press: PRESS.STRIKE }, 14);
    expect(has(evs, 'strike')).toMatchObject([{ kind: STRIKE_KIND.slide }]);
  });
  it('a dash in its last moment is supersonic, an early one is not', () => {
    const at = (wait: number) => {
      const m = live();
      step(m, { mx: 1, ax: 1, press: PRESS.SLIDE }, wait);
      return tricks(step(m, { ...boost, press: PRESS.DASH }, 6));
    };
    expect(at(24)).toEqual(['cancel']);
    expect(at(8)).toEqual([]);
  });
  it('missing costs a moment', () => {
    const m = live();
    step(m, { mx: 1, ax: 1, press: PRESS.SLIDE }, 31);
    expect(m.players[0].recover).toBeGreaterThan(0.1);
  });
});

describe('Arena: the wall kick and the perfect release', () => {
  it('a dash right after the wall is supersonic and turns away from it', () => {
    const m = live();
    m.players[0].x = FIELD.w - 160;
    step(m, { mx: 1, ax: 1 }, 29);
    const evs = step(m, { mx: 1, ax: 1, press: PRESS.DASH }, 5);
    expect(tricks(evs)).toEqual(['wallkick']);
    expect(m.players[0].vx).toBeLessThan(-300);
  });
  it('letting go on the mark hits hardest, much too late hits softer', () => {
    const shot = (ticks: number) => {
      const m = live();
      Object.assign(m.core, { x: X + 60, y: MID });
      step(m, { ax: 1, press: PRESS.STRIKE, held: HELD.STRIKE }, ticks);
      const evs = step(m, { ax: 1, press: PRESS.STRIKE_UP }, 14);
      return { v: has(evs, 'strike')[0].speed, t: tricks(evs) };
    };
    const good = shot(42),
      late = shot(56),
      stale = shot(110);
    expect(good.t).toEqual(['perfect']);
    expect(late.t).toEqual([]);
    expect(good.v).toBeGreaterThan(late.v * 1.1);
    expect(stale.v).toBeLessThan(late.v * 0.9);
  });
});

describe('Arena: flight', () => {
  it('a tap is a dash, holding takes off, letting go comes down', () => {
    const m = live();
    step(m, { ax: 1, press: PRESS.DASH, held: HELD.FLY }, 4);
    step(m, { ax: 1 }, 30);
    expect(m.players[0].alt).toBe(0);
    m.players[0].dashCd = 0;
    const evs = step(m, { ax: 1, press: PRESS.DASH, held: HELD.FLY }, 50);
    expect(has(evs, 'fly')).toHaveLength(1);
    expect(m.players[0].air).toBe(2);
    expect(has(step(m, { ax: 1 }, 60), 'land')).toHaveLength(1);
    expect(m.players[0].alt).toBe(0);
  });
  it('burns boost, and an empty bar brings you down', () => {
    const m = live();
    const evs = step(m, { ax: 1, press: PRESS.DASH, held: HELD.FLY }, 60 * 6);
    expect(has(evs, 'land').length).toBeGreaterThan(0);
    const up_ = has(evs, 'fly')[0].tick,
      down = has(evs, 'land')[0].tick;
    expect((down - up_) / 60).toBeGreaterThan(3);
    expect((down - up_) / 60).toBeLessThan(5.5);
  });
  it('a quick tap in the air dashes without falling', () => {
    const m = live();
    up(m);
    step(m, { ax: 1 }, 4);
    const evs = step(m, { mx: 1, ax: 1, press: PRESS.DASH, held: HELD.FLY }, 20);
    expect(has(evs, 'dash')).toHaveLength(1);
    expect(m.players[0].alt).toBe(1);
  });
  it('out of a slide it is a fast take-off that gives boost back', () => {
    const m = live();
    step(m, { mx: 1, ax: 1, press: PRESS.SLIDE }, 6);
    const evs = step(m, { mx: 1, ax: 1, press: PRESS.DASH, held: HELD.FLY }, 26);
    expect(has(evs, 'fly')).toMatchObject([{ fast: true }]);
    expect(tricks(evs)).toEqual(['launch']);
    expect(m.players[0].alt).toBe(1);
  });
  it('nobody touches anybody on the other floor', () => {
    const m = live(),
      q = m.players[1];
    up(m);
    Object.assign(q, { x: X + 20, y: MID });
    Object.assign(m.core, { x: X + 40, y: MID, vx: 0 });
    step(m, { ax: 1, held: HELD.FLY }, 5);
    expect(Math.abs(q.x - m.players[0].x)).toBeLessThan(PLAYER_R);
    expect(m.core.holder).not.toBe(0);
  });
});

describe('Arena: the core in the sky', () => {
  it('goes up on a launch pad, floats, and comes down where the mark says', () => {
    const m = live(),
      pad = LAUNCH_PADS[0];
    Object.assign(m.core, { x: pad.x - 80, y: pad.y, vx: 420, vy: 60 });
    const evs = step(m, {}, 40);
    expect(has(evs, 'launchpad')).toHaveLength(1);
    expect(m.core.alt).toBe(1);
    while (m.core.deck === 1) step(m);
    const at = landing(m.core);
    const down = step(m, {}, 40);
    expect(has(down, 'coreland')).toHaveLength(1);
    const e = has(down, 'coreland')[0];
    expect(Math.hypot(e.x - at.x, e.y - at.y)).toBeLessThan(25);
  });
  it('a second lift in the air sends it up; three lifts up there are a dribble', () => {
    const m = live();
    Object.assign(m.core, { x: X + 46, y: MID });
    step(m, { ax: 1, press: PRESS.FLICK });
    for (let i = 0; i < 60 && (m.core.vz > 0 || m.core.z > 60); i++) step(m, { mx: 1, ax: 1 });
    expect(has(step(m, { mx: 1, ax: 1, press: PRESS.FLICK }), 'corerise')).toHaveLength(1);
    const s = live();
    up(s);
    skyCore(s, X + 50);
    const evs: Ev[] = [];
    for (let i = 0; i < 160; i++) {
      const p = s.players[0],
        dx = s.core.x - p.x,
        dy = s.core.y - p.y,
        d = Math.hypot(dx, dy) || 1,
        low = s.core.z < 50 && s.core.vz <= 0 && d < 80;
      p.energy = 100;
      evs.push(...step(s, { mx: dx / d, my: dy / d, ax: 1, held: HELD.FLY, press: low ? PRESS.FLICK : 0 }));
    }
    expect(tricks(evs)).toContain('dribble');
    expect(s.core.alt).toBe(1);
  });
  it('the holder takes it along when they take off', () => {
    const m = live();
    Object.assign(m.core, { x: X + 50, y: MID });
    step(m, { ax: 1 }, 5);
    expect(m.core.holder).toBe(0);
    step(m, { ax: 1, press: PRESS.DASH, held: HELD.FLY }, 50);
    expect(m.core.alt).toBe(1);
  });
  it('through the sky ring it counts double, through the goal below it does not matter', () => {
    const shoot = (y: number) => {
      const m = live();
      skyCore(m, FIELD.w - 200, y);
      m.core.vx = 900;
      m.touches.push({ p: 0, team: 0, tick: m.tick, kind: 1 });
      return { m, evs: step(m, {}, 40) };
    };
    const hit = shoot(MID);
    expect(has(hit.evs, 'goal')).toMatchObject([{ points: 2, scorer: 0 }]);
    expect(hit.m.score).toEqual([2, 0]);
    expect(hit.m.players[0].stats.skyGoals).toBe(1);
    // inside the goal below, but beside the narrower ring
    expect(has(shoot(MID - FIELD.ringW / 2 - CORE_R - 6).evs, 'goal')).toHaveLength(0);
  });
  it('a touch while it hangs above you gives the dash back', () => {
    const m = live();
    up(m);
    skyCore(m, X + 60, MID, 60);
    Object.assign(m.players[0], { energy: 40, dashCd: 0.9 });
    const evs = step(m, { ax: 1, press: PRESS.STRIKE | PRESS.STRIKE_UP, held: HELD.FLY }, 14);
    expect(tricks(evs)).toContain('reset');
    expect(m.players[0].energy).toBeGreaterThan(50);
  });
  it('off a wall and hit again it is harder', () => {
    const hit = (wallBy: number) => {
      const m = live();
      up(m);
      skyCore(m, X + 55);
      m.touches.push({ p: 0, team: 0, tick: m.tick - 60, kind: 1 });
      m.core.wallBy = wallBy;
      const evs = step(m, { ax: 1, press: PRESS.STRIKE | PRESS.STRIKE_UP, held: HELD.FLY }, 14);
      return { v: has(evs, 'strike')[0].speed, t: tricks(evs) };
    };
    expect(hit(0).t).toContain('double');
    expect(hit(0).v).toBeGreaterThan(hit(-1).v * 1.15);
  });
  it('a dive stuns whoever stands below, and through the core it is a meteor', () => {
    const m = live();
    up(m);
    Object.assign(m.players[1], { x: X + 190, y: MID });
    const evs = step(m, { ax: 1, held: HELD.FLY, press: PRESS.SLIDE }, 20);
    expect(has(evs, 'slam')).toMatchObject([{ n: 1 }]);
    expect(m.players[1].stagger).toBeGreaterThan(0.3);
    const c = live();
    up(c);
    skyCore(c, X + 70);
    const fall = step(c, { ax: 1, held: HELD.FLY, press: PRESS.SLIDE }, 40);
    expect(has(fall, 'strike')).toMatchObject([{ kind: STRIKE_KIND.meteor }]);
    expect(tricks(fall)).toContain('meteor');
    expect(c.core.alt).toBe(0);
    expect(Math.hypot(c.core.vx, c.core.vy)).toBeGreaterThan(900);
  });
});

describe('Arena: chains', () => {
  it('different tricks in a row pay more and more, the same one pays little', () => {
    const m = live(),
      p = m.players[0];
    p.resonance = 0;
    p.x = FIELD.w - 160;
    step(m, { mx: 1, ax: 1 }, 29);
    step(m, { mx: 1, ax: 1, press: PRESS.DASH }, 9);
    const one = p.resonance;
    expect(one).toBeGreaterThan(3.5);
    step(m, { mx: -1, ax: -1, held: HELD.BOOST, press: PRESS.SLIDE }, 24);
    const before = p.resonance;
    p.dashCd = 0;
    p.energy = 100;
    step(m, { mx: -1, ax: -1, held: HELD.BOOST, press: PRESS.DASH }, 2);
    expect(p.chain).toBe(2);
    expect(p.resonance - before).toBeGreaterThan(5.5);
    p.dashT = 0;
    p.slideCd = 0;
    step(m, { mx: -1, ax: -1, press: PRESS.SLIDE }, 24);
    p.dashCd = 0;
    p.energy = 100;
    const again = p.resonance;
    step(m, { mx: -1, ax: -1, press: PRESS.DASH }, 2);
    expect(p.chain).toBe(2);
    expect(p.resonance - again).toBeLessThan(2);
    step(m, {}, 60 * 4);
    expect(p.chain).toBe(0);
    expect(p.stats.chain).toBe(2);
  });
  it('a match in the sky survives saving and restoring', () => {
    const m = live();
    up(m);
    skyCore(m, X + 80);
    const r = Match.restore(m.serialize());
    for (let i = 0; i < 90; i++) {
      step(m, { mx: 1, ax: 1, held: HELD.FLY });
      step(r, { mx: 1, ax: 1, held: HELD.FLY });
    }
    expect(r.hash()).toBe(m.hash());
  });
});
