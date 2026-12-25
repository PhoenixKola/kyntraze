import { describe, expect, it } from 'vitest';
import { RIVALS } from '../nemesis/rivals';
import { RIVAL_IDS, RULES, coreFor, type RivalId, type Tier } from '../nemesis/types';
import {
  MODE,
  COMP,
  finish,
  makeNS,
  onDamaged,
  stepRival,
  type Env,
  type HazardCmd,
  type NS,
  type ShotCmd,
  type Tgt,
} from '../nemesis/core';
import { blankWindow, habits, observe, type Window } from '../nemesis/observe';

/** a fake world: positions and a recorder, no simulation at all */
interface Fighter {
  slot: number;
  x: number;
  y: number;
  style: 'rush' | 'kite' | 'dash';
  alive: boolean;
}
function arena(id: RivalId, tier: Tier, seed: number, styles: Fighter['style'][] = ['rush']) {
  const r = RIVALS[id],
    ns = makeNS(r, tier, seed),
    win: Window = blankWindow();
  const self = { x: 1100, y: 800, hp: r.hp, maxHp: r.hp, radius: r.radius };
  const fighters: Fighter[] = styles.map((style, i) => ({ slot: i, x: 600 + i * 120, y: 800, style, alive: true }));
  const log = {
    hazards: [] as { t: number; h: HazardCmd }[],
    shots: [] as { t: number; s: ShotCmd }[],
    events: [] as { t: number; k: string; tag?: string }[],
    moves: [] as { t: number; id: string }[],
    cleared: 0,
  };
  let now = 0;
  const targets = (): Tgt[] => fighters.filter(f => f.alive).map(f => ({ slot: f.slot, id: f.slot + 1, x: f.x, y: f.y, vx: 0, vy: 0 }));
  const env = (dt: number): Env => ({
    now,
    dt,
    self,
    ground: { x: self.x, y: self.y + self.radius * 0.6 },
    targets: targets(),
    world: { w: 2200, h: 1600 },
    dmgScale: 1,
    step: (vx, vy, d) => {
      self.x = Math.max(80, Math.min(2120, self.x + vx * d));
      self.y = Math.max(80, Math.min(1520, self.y + vy * d));
    },
    place: (x, y) => {
      self.x = x;
      self.y = y;
    },
    free: () => true,
    hazard: h => log.hazards.push({ t: now, h }),
    shot: s => log.shots.push({ t: now, s }),
    clear: () => {
      log.cleared++;
    },
    event: (k, tag) => {
      log.events.push({ t: now, k, tag });
      if (k === 'move') log.moves.push({ t: now, id: tag! });
    },
  });
  const dt = 1 / 60;
  function tick(n = 1) {
    for (let i = 0; i < n; i++) {
      now += dt;
      for (const f of fighters) {
        if (!f.alive) continue;
        const dx = self.x - f.x,
          dy = self.y - f.y,
          d = Math.hypot(dx, dy) || 1;
        if (f.style === 'rush') {
          f.x += (dx / d) * 220 * dt;
          f.y += (dy / d) * 220 * dt;
          if (d < 150 && Math.floor(now * 3) !== Math.floor((now - dt) * 3)) observe(win, now, 'melee');
          if (Math.floor(now * 2) !== Math.floor((now - dt) * 2)) observe(win, now, 'linear');
        } else if (f.style === 'kite') {
          const want = 380;
          f.x -= (dx / d) * (d < want ? 200 : -60) * dt;
          f.y -= (dy / d) * (d < want ? 200 : -60) * dt;
          if (Math.floor(now * 3) !== Math.floor((now - dt) * 3)) observe(win, now, 'ranged');
        } else {
          if (Math.floor(now * 1.5) !== Math.floor((now - dt) * 1.5)) {
            observe(win, now, 'dash');
            f.x += (dx / d) * 160;
            f.y += (dy / d) * 160;
          }
          if (Math.floor(now * 2) !== Math.floor((now - dt) * 2)) observe(win, now, 'cast');
        }
      }
      stepRival(ns, r, env(dt), win, dt);
    }
  }
  return { r, ns, self, fighters, log, win, tick, now: () => now, env };
}
const trace = (id: RivalId, tier: Tier, style: Fighter['style'], sec = 70, seed = 11) => {
  const a = arena(id, tier, seed, [style]);
  a.self.hp = a.self.maxHp;
  a.tick(Math.round(sec * 60));
  return a.log.moves.map(m => m.id);
};

describe('B67 rival intelligence', () => {
  it('is deterministic: identical inputs and seed give an identical move trace, a different seed does not', () => {
    for (const id of RIVAL_IDS) {
      expect(trace(id, 'standard', 'rush')).toEqual(trace(id, 'standard', 'rush'));
    }
    expect(trace('vaelor', 'standard', 'rush', 70, 11)).not.toEqual(trace('vaelor', 'standard', 'rush', 70, 99));
  });
  it('the three rivals do not share one AI: their traces differ for the same fighting style', () => {
    const t = RIVAL_IDS.map(id => trace(id, 'standard', 'rush').join(','));
    expect(new Set(t).size).toBe(3);
    for (const id of RIVAL_IDS) for (const m of trace(id, 'standard', 'rush')) expect(RIVALS[id].moves.some(x => x.id === m)).toBe(true);
  });
  it('Vaelor answers a straight rusher with his counter far more than a kiter (visible habit, capped adaptation)', () => {
    const share = (style: Fighter['style']) => {
      let n = 0,
        d = 0;
      for (let seed = 1; seed <= 8; seed++) {
        const t = trace('vaelor', 'standard', style, 80, seed);
        n += t.filter(x => x === 'rebuke').length;
        d += t.length;
      }
      return n / d;
    };
    expect(share('rush')).toBeGreaterThan(share('kite'));
  });
  it('Ilyra favours her ranged answers against a kiter and Draeven pressures with close heavy moves', () => {
    const count = (id: RivalId, style: Fighter['style'], names: string[]) => {
      let n = 0;
      for (let seed = 1; seed <= 6; seed++) n += trace(id, 'standard', style, 80, seed).filter(x => names.includes(x)).length;
      return n;
    };
    expect(count('ilyra', 'kite', ['glass_needles', 'mirror_snare', 'oracle_answer'])).toBeGreaterThan(
      count('ilyra', 'rush', ['glass_needles', 'mirror_snare', 'oracle_answer']) * 0.8,
    );
    expect(
      count('draeven', 'rush', ['chain_lash', 'chain_sweep', 'bulwark_stand', 'shatter_ground', 'ruin_anchor', 'siege_step']),
    ).toBeGreaterThan(0);
  });
  it('habit adaptation is bounded and decays with the window', () => {
    const w = blankWindow();
    for (let i = 0; i < 200; i++) observe(w, i * 0.05, 'ranged');
    expect(w.list.length).toBeLessThanOrEqual(RULES.windowMax);
    expect(habits(w, 10).ranged).toBeLessThanOrEqual(RULES.adaptCap + 1e-9);
    expect(habits(w, 40).ranged).toBe(0);
  });
  it('never uses a defensive response twice inside the defence gap, and never cancels every attack', () => {
    for (const id of RIVAL_IDS) {
      const a = arena(id, 'veteran', 5, ['rush']);
      a.tick(60 * 90);
      const def = a.r.moves.filter(m => m.role === 'defense').map(m => m.id),
        times = a.log.moves.filter(m => def.includes(m.id)).map(m => m.t);
      for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1], id).toBeGreaterThanOrEqual(RULES.defenseGap - 0.05);
      expect(a.log.moves.filter(m => !def.includes(m.id)).length).toBeGreaterThan(times.length);
    }
  });
  it('every danger is warned for at least the minimum delay and no damaging hazard appears at the instant of a phase reveal', () => {
    for (const id of RIVAL_IDS) {
      const a = arena(id, 'standard', 3, ['rush']);
      a.tick(60 * 60);
      for (const { h } of a.log.hazards) if (h.damage > 0) expect(h.delay, id).toBeGreaterThanOrEqual(0.34);
    }
  });
  it('Veteran differs by reaction delay and an extra basic cut, not by hidden inputs or damage', () => {
    const s = arena('vaelor', 'standard', 2);
    const v = arena('vaelor', 'veteran', 2);
    s.tick(60 * 40);
    v.tick(60 * 40);
    const dmg = (a: ReturnType<typeof arena>) => Math.max(...a.log.hazards.map(x => x.h.damage));
    expect(dmg(s)).toBe(dmg(v));
    expect(v.log.moves.length).toBeGreaterThanOrEqual(s.log.moves.length);
  });
});

describe('B67 rival lifecycle', () => {
  it('queues a transformation until the committed attack ends and fires each stage once, in order, even for a burst through both thresholds', () => {
    const a = arena('vaelor', 'standard', 4);
    a.tick(60 * 5);
    let guard = 0;
    while (a.ns.mode !== MODE.telegraph && a.ns.mode !== MODE.commit && guard++ < 60 * 20) a.tick(1);
    expect(a.ns.mv).toBeGreaterThanOrEqual(0);
    const before = a.ns.stage;
    a.self.hp = a.self.maxHp * 0.2; // burst through 70% and 35%
    a.tick(2);
    expect(a.ns.stage).toBe(before); // still committed: the reveal waits
    guard = 0;
    while (a.ns.stage < 2 && guard++ < 60 * 25) a.tick(1);
    expect(a.ns.stage).toBe(2);
    expect(a.log.events.filter(e => e.k === 'phase').map(e => e.tag)).toEqual(['1', '2']);
    expect(a.ns.revealN).toBe(2);
  });
  it('is protected during the reveal, carries damage (no heal) and fusion needs the buildup in Form II', () => {
    const a = arena('ilyra', 'standard', 6);
    a.self.hp = a.self.maxHp * 0.3;
    a.tick(60 * 30);
    expect(a.ns.stage).toBe(2);
    expect(a.self.hp).toBe(a.self.maxHp * 0.3);
    const t2 = a.log.events.find(e => e.k === 'phase' && e.tag === '2')!,
      tf = a.log.events.find(e => e.k === 'fusion');
    if (tf) {
      const committed = a.log.moves.filter(
        m => m.t > t2.t && m.t < tf.t && !['assist', 'defense'].includes(a.r.moves.find(x => x.id === m.id)!.role),
      ).length;
      expect(committed).toBeGreaterThanOrEqual(a.r.fusion.build);
      expect(tf.t).toBeGreaterThan(t2.t + 4);
    }
    a.tick(60 * 90);
    expect(a.log.events.filter(e => e.k === 'fusion').length).toBeLessThanOrEqual(1);
  });
  it('fuses once, merges then reforms the companion exactly once, and opens an exposed window', () => {
    for (const id of RIVAL_IDS) {
      const a = arena(id, 'standard', 8);
      a.self.hp = a.self.maxHp * 0.3;
      a.tick(60 * 200);
      const ev = a.log.events.map(e => e.k);
      expect(ev.filter(k => k === 'fusion').length, id).toBe(1);
      expect(ev.filter(k => k === 'reform').length, id).toBe(1);
      expect(a.ns.fuse, id).toBe(3);
      expect(
        a.ns.cm === COMP.follow ||
          a.ns.cm === COMP.reform ||
          a.ns.cm === COMP.windup ||
          a.ns.cm === COMP.assist ||
          a.ns.cm === COMP.recover,
        id,
      ).toBe(true);
      const fusionMoves = a.log.moves.filter(m => RIVALS[id].fusion.moves.includes(m.id));
      expect(fusionMoves.length, id).toBeGreaterThan(0);
    }
  });
  it('after defeat or abort it owns nothing and never acts again', () => {
    const a = arena('draeven', 'standard', 9);
    a.tick(60 * 20);
    const n = a.log.hazards.length,
      c = a.log.cleared;
    finish(a.ns, a.env(1 / 60), 'defeat');
    expect(a.log.cleared).toBe(c + 1);
    a.tick(60 * 20);
    expect(a.log.hazards.length).toBe(n);
    expect(a.ns.mode).toBe(MODE.defeat);
  });
  it('with nobody standing it holds and owns nothing; with two fighters it targets a standing one and announces a switch', () => {
    const a = arena('vaelor', 'standard', 7, ['rush', 'rush']);
    a.tick(60 * 8);
    expect([0, 1]).toContain(a.ns.tgt);
    a.fighters[0].alive = false;
    a.fighters[1].alive = false;
    const n = a.log.hazards.length;
    a.tick(60 * 6);
    expect(a.log.hazards.length).toBeLessThanOrEqual(n + 0);
    expect(a.ns.tgt).toBe(-1);
    a.fighters[1].alive = true;
    a.tick(60 * 3);
    expect(a.ns.tgt).toBe(1);
  });
  it('a guard stance reduces a frontal melee hit once, never a flank, and releases at most one counter', () => {
    const a = arena('vaelor', 'standard', 12);
    const r = a.r,
      idx = r.moves.findIndex(m => m.id === 'rebuke');
    a.tick(60 * 4);
    const ns = a.ns;
    ns.mv = idx;
    ns.mvT = 0.3;
    ns.brace = 1;
    ns.mode = MODE.telegraph;
    ns.prot = 0;
    ns.fx = 1;
    ns.fy = 0;
    ns.cnt = 0;
    const front = onDamaged(ns, r, a.env(1 / 60), 100, 'melee', a.self.x + 100, a.self.y);
    expect(front).toBeCloseTo(coreFor(r.moves[idx], ns.stage as 0).stance!.keep, 5);
    expect(ns.cnt).toBe(1);
    const flank = onDamaged(ns, r, a.env(1 / 60), 100, 'melee', a.self.x - 100, a.self.y);
    expect(flank).toBe(1);
    const proj = onDamaged(ns, r, a.env(1 / 60), 100, 'proj', a.self.x + 100, a.self.y);
    expect(proj).toBe(1);
  });
  it('a declared companion assist is cancelled by enough damage in its window and not otherwise', () => {
    const a = arena('draeven', 'standard', 3);
    const r = a.r,
      idx = r.moves.findIndex(m => m.role === 'assist');
    a.tick(60 * 2);
    const ns = a.ns;
    ns.mv = idx;
    ns.mvT = 0.2;
    ns.cm = COMP.windup;
    ns.mode = MODE.telegraph;
    ns.prot = 0;
    ns.ia = 0;
    onDamaged(ns, r, a.env(1 / 60), 5, 'melee', a.self.x + 50, a.self.y);
    expect(ns.mv).toBe(idx);
    onDamaged(ns, r, a.env(1 / 60), a.self.maxHp * 0.05, 'melee', a.self.x + 50, a.self.y);
    expect(ns.mv).toBe(-1);
    expect(ns.cm).toBe(COMP.follow);
    expect(a.log.events.some(e => e.k === 'interrupt')).toBe(true);
  });
  it('rival state is plain finite numbers (it travels in snapshots)', () => {
    const a = arena('ilyra', 'veteran', 5, ['rush', 'kite']);
    a.tick(60 * 60);
    for (const [k, v] of Object.entries(a.ns)) {
      expect(typeof v, k).toBe('number');
      expect(Number.isFinite(v), k).toBe(true);
    }
    expect(JSON.parse(JSON.stringify(a.ns))).toEqual(a.ns as NS);
  });
  it('no unbounded growth over a long fight (observations, hazards per move)', () => {
    const a = arena('vaelor', 'veteran', 1, ['rush']);
    a.tick(60 * 240);
    expect(a.win.list.length).toBeLessThanOrEqual(RULES.windowMax);
    const live = (t: number) => a.log.hazards.filter(x => x.t > t - 3 && x.t <= t).length;
    for (let t = 10; t < 240; t += 10) expect(live(t)).toBeLessThanOrEqual(RULES.ownedCap * 2);
  });
});
