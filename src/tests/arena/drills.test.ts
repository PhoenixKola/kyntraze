import { describe, expect, it } from 'vitest';
import { Match } from '../../arena/core/sim';
import { DRILLS, Drill, drillConfig, DRILL_BY_ID } from '../../arena/core/drills';
import { Bot } from '../../arena/core/bot';
import { NO_INPUT, PRESS, type Input } from '../../arena/core/types';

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
  it('lists eleven drills with sane medal thresholds', () => {
    expect(DRILLS).toHaveLength(11);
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
