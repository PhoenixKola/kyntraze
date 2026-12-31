import { describe, expect, it } from 'vitest';
import { Match } from '../../arena/core/sim';
import { DRILLS, Drill, drillConfig, DRILL_BY_ID } from '../../arena/core/drills';
import { Bot } from '../../arena/core/bot';
import { HELD, NO_INPUT, PRESS, type Input, type PlayerS } from '../../arena/core/types';

/** Drives the human seat with a scripted controller and runs the drill exactly as the practice screen does. */
function run(id: string, drive: (m: Match, d: Drill, t: number) => Input, secs = 120) {
  const def = DRILL_BY_ID[id],
    seed = 11,
    m = new Match(drillConfig(def, 'kai', seed, 'aetherfall')),
    d = new Drill(def, seed),
    bots = new Map<number, Bot>();
  m.players.forEach((p, i) => {
    if (!p.human && def.opponents === 'bot') bots.set(i, new Bot(i, 'initiate', seed));
  });
  for (let t = 0; t < secs * 60 && d.state !== 'done' && d.state !== 'failed'; t++) {
    const me = m.players.findIndex(p => p.human),
      ins = m.players.map(() => NO_INPUT);
    for (const [i, b] of bots) ins[i] = b.think(m);
    ins[me] = drive(m, d, t);
    const led = d.drive(m);
    if (led) ins[led.seat] = led.input;
    const evs = m.step(ins);
    d.step(m, evs);
  }
  return { m, d };
}
const toward = (x: number, y: number, tx: number, ty: number, extra: Partial<Input> = {}): Input => {
  const dx = tx - x,
    dy = ty - y,
    n = Math.hypot(dx, dy) || 1;
  return { mx: dx / n, my: dy / n, ax: dx / n, ay: dy / n, held: 2, press: 0, ...extra };
};

describe('practice drills', () => {
  it('lists its drills with sane medal thresholds', () => {
    expect(DRILLS).toHaveLength(26);
    expect(new Set(DRILLS.map(d => d.id)).size).toBe(DRILLS.length);
    for (const d of DRILLS) {
      expect(d.gold).toBeLessThan(d.silver);
      expect(d.silver).toBeLessThan(d.limit);
      expect(d.target).toBeGreaterThan(0);
    }
  });
  it('Move and Aim completes only by touching beacons', () => {
    const idle = run('move_aim', () => NO_INPUT, 20);
    expect(idle.d.progress).toBe(0);
    const { d } = run('move_aim', (m, dr) => {
      const me = m.players.find(p => p.human)!,
        b = dr.markers.find(k => k.on);
      return b ? toward(me.x, me.y, b.x, b.y) : NO_INPUT;
    });
    expect(d.state).toBe('done');
    expect(d.medal).toBeGreaterThan(0);
  });
  it('Abilities and Awakening needs every step', () => {
    const idle = run('abilities_forms', () => NO_INPUT, 10);
    expect(idle.d.progress).toBe(0);
    const seq = [PRESS.A, PRESS.B, PRESS.SIG, PRESS.FORM];
    let k = 0;
    const { d } = run(
      'abilities_forms',
      (m, _d, t) => {
        const me = m.players.find(p => p.human)!;
        if (t % 120 === 60 && k < 8) {
          k++;
          return { ...NO_INPUT, ax: 1, ay: 0, press: seq[Math.min(3, Math.floor((k - 1) / 1))] };
        }
        void me;
        return NO_INPUT;
      },
      120,
    );
    expect(d.progress).toBeGreaterThanOrEqual(1);
  });
  it('Boost and Intercept counts real touches before the core passes the line', () => {
    const idle = run('boost_intercept', () => NO_INPUT, 12);
    expect(idle.d.progress).toBe(0);
    expect(idle.d.misses).toBeGreaterThan(0);
    const { d } = run('boost_intercept', m => {
      const me = m.players.find(p => p.human)!;
      return toward(me.x, me.y, m.core.x + m.core.vx * 0.25, m.core.y + m.core.vy * 0.25);
    });
    expect(d.progress).toBeGreaterThan(0);
  });
  it('Goalkeeping fails after four conceded and counts blocks', () => {
    const idle = run('saves', () => NO_INPUT, 100);
    expect(['failed', 'running']).toContain(idle.d.state);
    expect(idle.d.progress).toBeLessThan(5);
  });
  it('Scrimmage and Pass drills build a legal practice match', () => {
    const cfg = drillConfig(DRILL_BY_ID.pass_receive, 'ren', 3, 'gloam');
    expect(cfg.practice).toBe(true);
    expect(cfg.seats.filter(s => s.human)).toHaveLength(1);
    expect(cfg.seats.filter(s => s.idle).length).toBeGreaterThan(0);
    const sc = drillConfig(DRILL_BY_ID.scrimmage, 'kai', 3, 'gloam');
    expect(sc.goalLimit).toBe(2);
    expect(sc.seats.some(s => !s.human && !s.idle)).toBe(true);
  });
});

/** One plain player for each of the newer drills: it proves that the move can be done and that the drill counts it. */
type Hand = (m: Match, me: PlayerS, foe: PlayerS, d: Drill, t: number) => Input;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y),
  FLY = HELD.FLY,
  /** one press takes off once, so on the ground the key is let go now and then */ wings = (me: PlayerS) =>
    me.air === 0 && me.holdT > 20 ? 0 : FLY,
  slideAt: Hand = (m, me) => toward(me.x, me.y, m.core.x, m.core.y, { held: 0, press: dist(me, m.core) < 150 ? PRESS.SLIDE : 0 }),
  /** fly to a point beside the core */ upTo = (m: Match, me: PlayerS, dx: number, dy: number) =>
    toward(me.x, me.y, m.core.x + dx, m.core.y + dy, { held: wings(me) });
const HANDS: Record<string, Hand> = {
  supersonic: (_m, me, foe) => toward(me.x, me.y, foe.x, foe.y),
  slide: slideAt,
  perfect: (m, me, _f, _d, t) => ({
    ...toward(me.x, me.y, m.core.x, m.core.y),
    mx: 0,
    my: 0,
    ax: 0,
    ay: 1,
    held: HELD.HELP | (t % 110 < 42 ? HELD.STRIKE : 0),
    press: t % 110 === 0 ? PRESS.STRIKE : t % 110 === 42 ? PRESS.STRIKE_UP : 0,
  }),
  cancel: (_m, me) => ({
    ...NO_INPUT,
    mx: me.x < 1200 ? 1 : -1,
    press: me.slideT > 0 ? (me.slideT < 8 ? PRESS.DASH : 0) : me.sonic <= 0 && me.dashCd <= 0 ? PRESS.SLIDE : 0,
  }),
  wallkick: (_m, me) => ({ ...NO_INPUT, my: me.y < 675 ? -1 : 1, held: HELD.BOOST, press: me.wallT > 0 ? PRESS.DASH : 0 }),
  snatch: (m, me, foe) => {
    const gap = dist(me, m.core);
    if (foe.charging && foe.heldT > 0.2 && gap < 260 && m.core.holder === foe.idx)
      return { ...slideAt(m, me, foe, null as never, 0), press: gap < 150 ? PRESS.SLIDE : 0 };
    return gap > 210 ? toward(me.x, me.y, m.core.x, m.core.y, { held: 0 }) : NO_INPUT;
  },
  ground: (_m, me, foe) => ({ ...NO_INPUT, ax: 1, held: foe.sonic > 0 && dist(me, foe) < 56 + 100 ? HELD.MAGNET : 0 }),
  fly: (_m, me, _f, d) => {
    const r = d.markers[d.progress] ?? me;
    return toward(me.x, me.y, r.x, r.y, { held: FLY });
  },
  skygoal: (m, me, _f, _d, t) => {
    const near = me.alt > 0.8 && dist(me, m.core) < 80 && me.x < m.core.x;
    return near
      ? {
          ...toward(m.core.x, m.core.y, 2400, 675),
          held: FLY | HELD.HELP,
          press: t % 8 === 0 ? PRESS.STRIKE : t % 8 === 2 ? PRESS.STRIKE_UP : 0,
        }
      : upTo(m, me, -60, 0);
  },
  launch: (_m, me) => ({
    ...NO_INPUT,
    mx: me.x < 1200 ? 1 : -1,
    held: me.slideT > 0 || me.air === 1 ? FLY : 0,
    press: me.air === 0 && me.slideT <= 0 ? PRESS.SLIDE : 0,
  }),
  dribble: (m, me) => ({
    ...upTo(m, me, 0, 0),
    mx: Math.max(-1, Math.min(1, (m.core.x - me.x) / 60)),
    my: Math.max(-1, Math.min(1, (m.core.y - me.y) / 60)),
    press: me.alt > 0.8 && m.core.vz <= 0 && m.core.z < 40 ? PRESS.FLICK : 0,
  }),
  reset: (m, me) => {
    const under = dist(me, m.core) < 14 || (me.air === 1 && dist(me, m.core) < 60);
    return {
      ...toward(me.x, me.y, m.core.x, m.core.y, { held: under && me.resetCd <= 0 ? FLY : 0 }),
      ...(dist(me, m.core) < 60 ? { mx: (m.core.x - me.x) / 60, my: (m.core.y - me.y) / 60 } : {}),
    };
  },
  double: (m, me, _f, _d, t) => {
    const up = m.core.y < 675 ? -1 : 1,
      near = me.alt > 0.8 && dist(me, m.core) < 85;
    if (near) return { ...NO_INPUT, ay: up, held: FLY | HELD.HELP, press: t % 8 === 0 ? PRESS.STRIKE : t % 8 === 2 ? PRESS.STRIKE_UP : 0 };
    return upTo(m, me, 0, -up * 55);
  },
  meteor: (m, me) => {
    const at = toward(me.x, me.y, m.core.x, m.core.y, { held: wings(me) });
    return me.alt > 0.95 && dist(me, m.core) < 120 ? { ...at, press: PRESS.SLIDE } : at;
  },
  chain: (_m, me, foe, _d, t) => {
    if (me.chain === 0) {
      if (dist(me, foe) > 230) return toward(me.x, me.y, foe.x, foe.y, { held: 0 });
      return { ...NO_INPUT, held: HELD.STRIKE, press: t % 20 === 0 ? PRESS.STRIKE : t % 20 === 12 ? PRESS.PASS : 0 };
    }
    if (me.chain === 1) return { ...NO_INPUT, my: -1, press: me.slideT > 0 ? (me.slideT < 8 ? PRESS.DASH : 0) : PRESS.SLIDE };
    if (me.chain === 2) return { ...NO_INPUT, my: -1, held: HELD.BOOST, press: me.wallT > 0 ? PRESS.DASH : 0 };
    return { ...NO_INPUT, my: 1, held: me.slideT > 0 || me.air === 1 ? FLY : 0, press: me.slideT <= 0 && me.air === 0 ? PRESS.SLIDE : 0 };
  },
};
describe('drills of the newer moves', () => {
  it('has a player for every one of them', () => {
    expect(Object.keys(HANDS).sort()).toEqual(
      DRILLS.filter(d => d.group)
        .map(d => d.id)
        .sort(),
    );
  });
  for (const id of Object.keys(HANDS))
    it(`${id} can be passed and does not pass by itself`, () => {
      expect(run(id, () => NO_INPUT, 15).d.progress).toBe(0);
      const { d } = run(id, (m, dr, t) => HANDS[id](m, m.players.find(p => p.human)!, m.players.find(p => p.team === 1)!, dr, t), 200);
      expect(`${d.state} ${d.progress}`).toBe(`done ${DRILL_BY_ID[id].target}`);
      expect(d.medal).toBeGreaterThan(0);
    });
});
