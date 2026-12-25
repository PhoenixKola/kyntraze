import { describe, expect, it } from 'vitest';
import { MotionSampler } from '../../game/render/motionSample';
import { FLIGHT, FlightPresenter, flightTick, landEvent, type FlightSource } from '../../presentation/rush/flightPresentation';
import { flightClip, type FlyClipInfo } from '../../assets/flightClips';
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG } from '../../sim/RunConfig';

const still = () => new MotionSampler().view;
const step = (fp: FlightPresenter, o: Partial<Parameters<FlightPresenter['update']>[0]>) =>
  fp.update({ dt: 1 / 60, flyT: 0, air: 0, pending: 0, landed: null, motion: still(), alive: true, reduced: false, ...o });

describe('P03 motion sample', () => {
  it('measures travel from position deltas, flags a dash, and treats a jump as a teleport instead of a huge speed', () => {
    const m = new MotionSampler();
    for (let i = 0; i <= 30; i++) m.update(100 + i * 5, 100, 1 / 60);
    expect(m.view.speed).toBeGreaterThan(250);
    expect(m.view.kind).toBe('travel');
    m.update(260, 100, 1 / 60, true);
    expect(m.view.kind).toBe('dash');
    m.update(900, 100, 1 / 60);
    expect(m.view.kind).toBe('teleport');
    expect(m.view.speed).toBe(0);
  });
  it('reports a signed turn rate while circling and none while going straight', () => {
    const m = new MotionSampler();
    for (let i = 0; i < 90; i++) {
      const a = i * 0.06;
      m.update(500 + Math.cos(a) * 120, 500 + Math.sin(a) * 120, 1 / 60);
    }
    expect(Math.abs(m.view.turn)).toBeGreaterThan(2);
    const s = new MotionSampler();
    for (let i = 0; i < 60; i++) s.update(i * 5, 0, 1 / 60);
    expect(Math.abs(s.view.turn)).toBeLessThan(0.05);
  });
});

describe('P03 flight presentation', () => {
  it('gather only while an accepted lift is pending, a launch on the first airborne frame, then hover and cruise from the measured speed', () => {
    const fp = new FlightPresenter();
    expect(step(fp, { pending: 0.5 }).phase).toBe('gather');
    expect(fp.view.lift).toBeLessThan(0);
    const v = step(fp, { flyT: 0.01, air: 0.05 });
    expect(v.phase).toBe('rise');
    expect(v.launch).toBe(true);
    let u = v;
    for (let i = 0; i < 6; i++) u = step(fp, { flyT: 0.02 + i / 60, air: 0.2 });
    expect(u.lift).toBeGreaterThan(0.4); // a real launch: clearly airborne within 0.1 s, well ahead of the sim's eased air
    let w = v;
    for (let i = 0; i < 40; i++) w = step(fp, { flyT: 0.02 + i / 60, air: 0.9 });
    expect(w.phase).toBe('hover');
    expect(w.launch).toBe(false);
    const m = new MotionSampler();
    for (let i = 0; i < 20; i++) m.update(i * 6, 0, 1 / 60);
    for (let i = 0; i < 10; i++) w = step(fp, { flyT: 1, air: 1, motion: m.view });
    expect(w.phase).toBe('cruise');
    expect(w.lean).toBeGreaterThan(0.1);
    expect(w.shadow).toBeLessThan(1);
  });
  it('a slam drops to the contact within the drop time (never lagging the damage) and fires contact once; a safe landing settles and fires touchdown once', () => {
    for (const dive of [true, false]) {
      const fp = new FlightPresenter();
      for (let i = 0; i < 60; i++) step(fp, { flyT: 0.5 + i / 60, air: 1 });
      let contact = 0,
        touch = 0,
        t = 0;
      let v = step(fp, { landed: { dive } });
      expect(v.phase).toBe(dive ? 'slam' : 'land');
      for (let i = 0; i < 60; i++) {
        if (v.contact) contact++;
        if (v.touchdown) touch++;
        if (v.lift > 0) t += 1 / 60;
        v = step(fp, {});
      }
      expect(contact).toBe(dive ? 1 : 0);
      expect(touch).toBe(dive ? 0 : 1);
      expect(t).toBeLessThanOrEqual((dive ? FLIGHT.slamDrop : FLIGHT.landDrop) + 1 / 30);
      expect(v.phase).toBe('ground');
    }
  });
  it('death ends flight at once with no lingering lift; resync starts airborne without a launch', () => {
    const fp = new FlightPresenter();
    for (let i = 0; i < 30; i++) step(fp, { flyT: 0.5, air: 1 });
    const d = step(fp, { flyT: 0.5, air: 1, alive: false });
    expect(d.lift).toBe(0);
    expect(d.phase).toBe('ground');
    const r = new FlightPresenter();
    r.resync(1, 1);
    expect(r.view.airborne).toBe(true);
    expect(step(r, { flyT: 1.1, air: 1 }).launch).toBe(false);
  });
  it("reads the slam bit of every hero's land event (Kai, Ren, Sora, Vex, Astra) and only events newer than the last one consumed", () => {
    for (const kind of ['fly_land', 'ren_fly_land', 'sora_fly_land', 'vex_fly_land', 'astra:fly_land']) {
      expect(landEvent([{ id: 5, kind, n: 1 | (2 << 1) }], 0)).toEqual({ dive: true, id: 5 });
      expect(landEvent([{ id: 5, kind, n: 2 << 1 }], 0)?.dive).toBe(false);
      expect(landEvent([{ id: 5, kind, n: 1 }], 5)).toBeNull();
    }
  });
});

describe('P03 flight in the real simulation', () => {
  it("a real Kai Cometheart flight: gather appears only after the toggle is accepted, launch, cruise, and a real slam reads as slam; Astra Dominion's safe landing reads as a landing (it used to read as a slam)", () => {
    for (const [hero, form] of [
      ['kai', 2],
      ['astra', 1],
    ] as const) {
      const sim = new Simulation(5, 'gloam', true, true, { ...NO_CONFIG, hero, heroForm: true });
      const s = sim.state;
      s.spawnTimer = 1e9;
      s.player.form = form;
      s.player.drive = 100;
      if (hero === 'kai') s.cometUnlocked = true;
      const fp = new FlightPresenter(),
        seen = { id: 0 },
        m = new MotionSampler(),
        phases = new Set<string>();
      let contact = 0,
        touch = 0;
      const tick = (inp: object) => {
        sim.step(1 / 60, { x: 0, y: 0, dash: false, q: false, f: false, ...inp } as never);
        m.update(s.player.x, s.player.y, 1 / 60);
        const v = flightTick(fp, s as unknown as FlightSource, m.view, 1 / 60, false, seen);
        phases.add(v.phase);
        if (v.contact) contact++;
        if (v.touchdown) touch++;
        return v;
      };
      tick({ flyToggle: true });
      for (let i = 0; i < 70; i++) tick({ x: 1 });
      expect(s.player.flyT).toBeGreaterThan(0.5); // a long flight: the landing will be a slam
      tick({ flyToggle: true });
      for (let i = 0; i < 40; i++) tick({});
      expect(phases.has('gather')).toBe(true);
      expect(phases.has('rise')).toBe(true);
      expect(phases.has('cruise') || phases.has('hover')).toBe(true);
      expect(phases.has('slam')).toBe(true);
      expect(contact).toBe(1);
      for (let i = 0; i < 260; i++) tick({}); // cooldown
      tick({ flyToggle: true });
      for (let i = 0; i < 22; i++) tick({});
      tick({ flyToggle: true });
      for (let i = 0; i < 40; i++) tick({}); // a short hop: lands under slamMinT, no slam
      expect(touch).toBe(1);
    }
  });
});

describe('P03 flight clip mapping', () => {
  const A = (frames: number, fps: number, loop: boolean, events: Record<string, number> = {}): FlyClipInfo => ({
    frames,
    fps,
    loop,
    events,
  });
  const set: Record<string, FlyClipInfo> = {
    FlyRise: A(10, 18, false, { release: 3 }),
    FlyHover: A(8, 8, true),
    FlyCruise: A(6, 10, true),
    FlySlam: A(11, 20, false, { impact: 2 }),
    FlyLand: A(8, 18, false, { touchdown: 1 }),
    FlyCast: A(6, 10, true),
  };
  const info = (c: string) => set[c];
  const view = (phase: string, t: number) => ({ ...new FlightPresenter().view, phase, t }) as never;
  it('gather plays the coil, rise starts at the release, slam reaches its impact frame exactly when the drop ends, landing its touchdown frame', () => {
    expect(flightClip(view('gather', 0.27), info, false, 0)).toEqual({ clip: 'FlyRise', frame: 2 });
    expect(flightClip(view('rise', 0), info, false, 0)!.frame).toBe(3);
    expect(flightClip(view('slam', FLIGHT.slamDrop), info, false, 0)!.frame).toBe(2);
    expect(flightClip(view('land', FLIGHT.landDrop), info, false, 0)!.frame).toBe(1);
  });
  it('a cruise with a lead-in plays it once, then loops only the rest', () => {
    const lead = (c: string) => (c === 'FlyCruise' ? A(8, 10, true, { loop_start: 2 }) : undefined),
      at = (n: number) => flightClip(view('cruise', n / 10 + 0.01), lead, false, 99)!.frame;
    expect([0, 1, 2, 7, 8, 9, 14].map(at)).toEqual([0, 1, 2, 7, 2, 3, 2]);
  });
  it('a missing bank falls back to cruise; a strike in the air uses the air-cast pose; a set without Fly clips returns null (the older mapping stays)', () => {
    expect(flightClip(view('bank', 0), info, false, 0)!.clip).toBe('FlyCruise');
    expect(flightClip(view('hover', 0), info, true, 0)!.clip).toBe('FlyCast');
    expect(flightClip(view('rise', 0), () => undefined, false, 0)).toBeNull();
    expect(flightClip(view('ground', 0), info, false, 0)).toBeNull();
  });
});
