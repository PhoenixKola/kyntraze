import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import { ENEMIES } from '../../content/enemies';
import { BEAM, SPHERE } from '../../content/abilities';
import { CANNON } from '../../content/cometheart';
import { RIFT } from '../../content/stillfire';
import { CRUCIBLE } from '../../content/kaiKit';
import { addEnemy } from '../../sim/EntityRegistry';
import { blocked } from '../../sim/CollisionSystem';
import { cannonHalfWidth, startAbility } from '../../sim/AbilitySystem';
import type { Cast, GameState, InputState } from '../../sim/GameState';
import {
  DRAGONBREAKER,
  cannonLane,
  crucibleCircle,
  dragonLane,
  lanceLane,
  laneContains,
  laneCorners,
  meteorBeats,
  novaCircle,
  reversalSense,
  riftLane,
  RIFT_TIER,
} from '../../game/render/kai/projection';
import { kaiQ } from '../../sim/KaiKit';
import { startUltimate } from '../../sim/UltimateSystem';

/* Target Pass B1: Kai's target projections are the real hit footprints. Each lane / circle is compared with what the sim actually damages. */
const DT = 1 / 60;
const idle: InputState = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false };
function world(form: 0 | 1 | 2 | 3, arena: 'gloam' | 'ashen' = 'gloam') {
  const sim = new Simulation(5, arena, true),
    s = sim.state;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  s.player.attackClock = 1e9;
  s.player.hp = s.player.maxHp = 1e9;
  s.player.nextXp = 1e9;
  s.enemies.length = 0;
  s.player.form = form;
  s.player.drive = 100;
  s.player.invulnerable = 1e9;
  s.player.x = 1400;
  s.player.y = 1400;
  return { sim, s };
}
const dummy = (s: GameState, x: number, y: number, hp = 1e7) =>
  addEnemy(s, {
    kind: 'pursuer',
    x,
    y,
    hp,
    maxHp: hp,
    radius: ENEMIES.pursuer.radius,
    speed: 0,
    damage: 0,
    touchCooldown: 0,
    attackCd: 1e9,
    aimX: 1,
    aimY: 0,
  });
const cur = (s: GameState) => s.cast as Cast;
const aim = (s: GameState, x: number, y: number) => {
  s.aim.x = x;
  s.aim.y = y;
  s.aim.at = s.time;
  s.aim.src = 'pointer';
};

describe('Pass B1 · Kai target projections follow the sim footprint', () => {
  it('Fracture Lance: the lane at release is exactly the set of foes the pulses damage, including Wide Lance and the held charge', () => {
    for (const [width, holdTicks] of [
      [1, 0],
      [1.6, 30],
    ] as const) {
      const { sim, s } = world(0);
      s.mods.beamWidth = width;
      aim(s, 1, 0);
      expect(startAbility(s, 'beam')).toBe(true);
      const c = s.cast as Cast;
      let lane = lanceLane(s, c);
      let t = 0;
      while (!c.released && t < 200) {
        sim.step(DT, { ...idle, beamHeld: t < Math.round(BEAM.charge / DT) + holdTicks });
        t++;
        if (!c.released) lane = lanceLane(s, c);
      }
      lane = lanceLane(s, c);
      expect(lane.len).toBe(c.len);
      const hold = Math.min(1, (c.charge ?? 0) / BEAM.holdMax);
      expect(lane.hw).toBeCloseTo(BEAM.halfWidth * width * (1 + 0.8 * hold), 6);
      // probe foes straddling every edge (inside by 2 px / outside by 2 px)
      const R = ENEMIES.pursuer.radius,
        probes: { e: ReturnType<typeof dummy>; inside: boolean }[] = [];
      for (const along of [40, lane.len * 0.6])
        for (const sgn of [1, -1])
          for (const d of [-2, 2]) {
            const perp = sgn * (lane.hw + R + d),
              x = lane.ox + lane.dx * along - lane.dy * perp,
              y = lane.oy + lane.dy * along + lane.dx * perp;
            if (blocked(x, y, R)) continue;
            probes.push({ e: dummy(s, x, y), inside: d < 0 });
          }
      for (const p of probes) expect(laneContains(lane, p.e.x, p.e.y, p.e.radius)).toBe(p.inside);
      for (let i = 0; i < 6; i++) sim.step(DT, idle);
      for (const p of probes) expect(p.e.hp < p.e.maxHp, `probe ${p.inside ? 'inside' : 'outside'}`).toBe(p.inside);
    }
  });
  it('a wall cuts the lane where the beam stops, and the projection says so', () => {
    const { s } = world(0);
    let found = false;
    for (let y = 200; y < 2400 && !found; y += 40)
      for (let x = 200; x < 2400 && !found; x += 40) {
        if (blocked(x, y, 30) || !blocked(x + 160, y, 0)) continue;
        s.player.x = x;
        s.player.y = y;
        aim(s, 1, 0);
        s.cast = null;
        s.player.beamCooldown = 0;
        if (!startAbility(s, 'beam')) continue;
        const l = lanceLane(s, cur(s));
        expect(l.len).toBeLessThan(l.maxLen);
        expect(l.len).toBeLessThan(170);
        expect(blocked(l.ox + l.dx * (l.len + 8), l.oy + l.dy * (l.len + 8), 0)).toBe(true);
        found = true;
      }
    expect(found).toBe(true);
  });
  it('the lane turns with the aim (corners rotate rigidly)', () => {
    const { s } = world(0);
    for (const a of [0, 0.9, 2.2, -1.4, Math.PI]) {
      aim(s, Math.cos(a), Math.sin(a));
      s.cast = null;
      s.player.beamCooldown = 0;
      expect(startAbility(s, 'beam')).toBe(true);
      const l = lanceLane(s, cur(s)),
        k = laneCorners(l);
      expect(Math.hypot(k[0][0] - k[1][0], k[0][1] - k[1][1])).toBeCloseTo(2 * l.hw, 6);
      expect(Math.hypot(k[1][0] - k[2][0], k[1][1] - k[2][1])).toBeCloseTo(l.len, 6);
      expect(Math.atan2(l.dy, l.dx)).toBeCloseTo(Math.atan2(cur(s).dirY, cur(s).dirX), 9);
    }
  });
  it('Silver Rift: tier widths 13 / 20 / 30 (x Wide Lance) appear exactly at the 0.5 s / 1.15 s charge thresholds; the old 18 + 10x charge width is gone', () => {
    expect([0.2, 0.49, 0.5, 1.14, 1.15, 1.5].map(RIFT_TIER)).toEqual([0, 0, 1, 1, 2, 2]);
    const { sim, s } = world(3);
    s.mods.beamWidth = 1.25;
    aim(s, 0, 1);
    expect(startAbility(s, 'beam')).toBe(true);
    const c = s.cast as Cast;
    const seen: Record<number, number> = {};
    for (let i = 0; i < 80 && !c.released; i++) {
      sim.step(DT, { ...idle, beamHeld: true });
      if (!c.released) {
        const l = riftLane(s, c);
        seen[l.tier] = l.hw;
        expect(l.tier).toBe(RIFT_TIER(c.t));
      }
    }
    expect(seen).toEqual({ 0: 13 * 1.25, 1: 20 * 1.25, 2: 30 * 1.25 });
    const l = riftLane(s, c);
    expect(l.maxLen).toBe(RIFT.length);
  });
  it('Cometbreaker: opening width before release, the live cannonHalfWidth while firing, the full width as a separate envelope', () => {
    const { sim, s } = world(2);
    s.mods.sphereRadius = 1.2;
    aim(s, 1, 0);
    expect(startAbility(s, 'sphere')).toBe(true);
    const c = s.cast as Cast;
    let l = cannonLane(s, c);
    expect(l.hw).toBeCloseTo(CANNON.halfWidth0 * 1.2, 6);
    expect(l.hwOpen).toBeCloseTo(CANNON.halfWidth1 * 1.2, 6);
    while (!c.released) sim.step(DT, idle);
    for (let i = 0; i < 20; i++) {
      sim.step(DT, idle);
      l = cannonLane(s, c);
      expect(l.hw).toBeCloseTo(cannonHalfWidth(s, c.t - CANNON.gather), 6);
      expect(l.len).toBe(c.len);
    }
  });
  it('Dragonfang: the lane runs from where Kai started and reaches as far as the dragon head can bite (Afterburn stacks add reach)', () => {
    const { s } = world(2);
    s.mods.beamLinger = 2;
    aim(s, 1, 0);
    expect(startAbility(s, 'beam')).toBe(true);
    const l = dragonLane(s, cur(s));
    expect(l.ox).toBe(1400);
    expect(l.len).toBe(150 + 40 * 2 + 120 + 28);
  });
  it('Nova Bloom: the zone radius includes Bloom Bulk (the old marker ignored it) and matches the detonation exactly', () => {
    const { sim, s } = world(0);
    s.mods.sphereRadius = 1.3;
    const C = novaCircle(s, 1700, 1400, 0);
    expect(C.r).toBeCloseTo(SPHERE.radius * 1.3, 6);
    const R = ENEMIES.pursuer.radius,
      inn = dummy(s, 1700 + C.r + R - 2, 1400),
      out = dummy(s, 1700 + C.r + R + 2, 1400),
      mid = dummy(s, 1700, 1400);
    expect(startAbility(s, 'sphere')).toBe(true);
    const c = s.cast as Cast;
    c.tx = 1700;
    c.ty = 1400;
    for (let i = 0; i < 120 && !s.blasts.length; i++) sim.step(DT, idle);
    const b = s.blasts[0];
    expect(b.radius).toBeCloseTo(C.r, 6);
    expect(inn.hp).toBeLessThan(inn.maxHp);
    expect(mid.hp).toBeLessThan(mid.maxHp);
    expect(out.hp).toBe(out.maxHp);
  });
  it('Sunfall Crucible pre-marker uses the cast target, the Bloom Bulk radius and the expanded final radius', () => {
    const { s } = world(1);
    s.mods.sphereRadius = 1.1;
    const C = crucibleCircle(s, { tx: 10, ty: 20 } as Cast);
    expect(C).toEqual({ x: 10, y: 20, r: CRUCIBLE.radius * 1.1, finalR: CRUCIBLE.radius * 1.1 * CRUCIBLE.finalRadiusMul });
  });
  it('Instinct Reversal: reach is 280 x Bloom Bulk (not a hard-coded 280) and only strikable foes are marked', () => {
    const { s } = world(3);
    s.mods.sphereRadius = 1.2;
    const R = 280 * 1.2;
    const a = dummy(s, 1400 + 100, 1400),
      b = dummy(s, 1400 + R + 5, 1400),
      far = dummy(s, 1400 + R + 40, 1400),
      shy = dummy(s, 1400, 1400 + 80);
    shy.ai = { ...(shy.ai ?? {}), invuln: true } as never;
    const v = reversalSense(s);
    expect(v.r).toBeCloseTo(R, 6);
    expect(v.targets.map(t => t.id)).toEqual([a.id, b.id]);
    void far;
    s.enemies.length = 0;
    expect(reversalSense(s).targets).toEqual([]);
  });
  it('Meteor Drive: every beat circle predicted at the windup is where that beat lands, with its true reach (70, final 104)', () => {
    const { sim, s } = world(2);
    aim(s, 1, 0);
    expect(kaiQ(s)).toBe(true);
    const pred = meteorBeats(s, cur(s), 0);
    expect(pred.map(b => b.r)).toEqual([70, 70, 104]);
    const got: { x: number; y: number }[] = [];
    for (let i = 0; i < 120 && s.cast; i++) {
      const n0 = s.abilityEvents.length ? s.abilityEvents[s.abilityEvents.length - 1].id : 0;
      sim.step(DT, idle);
      for (const e of s.abilityEvents) if (e.id > n0 && e.kind === 'meteor_beat') got.push({ x: e.x, y: e.y });
    }
    expect(got.length).toBe(3);
    got.forEach((g, i) => {
      expect(g.x).toBeCloseTo(pred[i].x, 6);
      expect(g.y).toBeCloseTo(pred[i].y, 6);
    });
  });
  it("Celestial Dragonbreaker: every strike lands at the presenter's time and radius on the locked point, then the cannon is the 720 x 120 line from Kai", () => {
    for (const form of [0, 3] as const) {
      const { sim, s } = world(form);
      dummy(s, 1400 + 200, 1400);
      aim(s, 1, 0);
      s.b22.branches.push('seismic_impact' as never);
      s.b22.ult.unlocked = true;
      s.b22.ult.charge = 1e9;
      s.b22.ult.cd = 0;
      expect(startUltimate(s)).toBe(true);
      const a = s.b22.ult.act!;
      const n0 = s.b22.ev.length ? s.b22.ev[s.b22.ev.length - 1].id : 0;
      const strikes: { t: number; r: number; x: number; y: number }[] = [];
      let cannon: { t: number; x: number; y: number; x2: number; y2: number; w: number } | null = null;
      for (let i = 0; i < 200 && s.b22.ult.act; i++) {
        const last = s.b22.ev.length ? s.b22.ev[s.b22.ev.length - 1].id : 0;
        sim.step(DT, idle);
        for (const e of s.b22.ev)
          if (e.id > Math.max(n0, last)) {
            if (e.kind === 'ult_strike' && (e.n ?? 0) >= 30) strikes.push({ t: a.t, r: e.n!, x: e.x, y: e.y });
            if (e.kind === 'ult_cannon' && e.x2 !== undefined) cannon = { t: a.t, x: e.x, y: e.y, x2: e.x2, y2: e.y2 ?? e.y, w: e.n! };
          }
      }
      expect(strikes.map(q => q.r)).toEqual([...DRAGONBREAKER.strikeR]);
      strikes.forEach((q, i) => {
        expect(q.t).toBeGreaterThanOrEqual(DRAGONBREAKER.strikeT[i]);
        expect(q.t).toBeLessThan(DRAGONBREAKER.strikeT[i] + DT * 1.5);
        expect(q.x).toBe(a.tx);
        expect(q.y).toBe(a.ty);
      });
      expect(cannon).not.toBeNull();
      const c = cannon!;
      expect(c.t).toBeGreaterThanOrEqual(DRAGONBREAKER.cannonT);
      expect(c.w).toBe(DRAGONBREAKER.hw * 2);
      expect(Math.hypot(c.x2 - c.x, c.y2 - c.y)).toBeCloseTo(DRAGONBREAKER.len, 6);
      expect((c.x2 - c.x) / DRAGONBREAKER.len).toBeCloseTo(a.dirX, 6);
    }
  });
});
