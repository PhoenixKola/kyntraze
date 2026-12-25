import { describe, expect, it } from 'vitest';
import { Locomotion, STRIDE, type ClipSet } from '../../nexus/world/locomotion';

const SET: ClipSet = {
  Idle: { frames: 6, fps: 6 },
  Run: { frames: 8, fps: 12 },
  Walk: { frames: 8, fps: 9 },
  Greet: { frames: 10, fps: 10 },
};
const NO_WALK: ClipSet = { Idle: SET.Idle, Run: SET.Run };

function walk(l: Locomotion, from: number, steps: number, v: number, set: ClipSet | null = SET, sprint = false, dt = 1 / 60) {
  let x = from;
  let p = l.update(dt, [x, 400], 'east', v, sprint, set);
  for (let i = 0; i < steps; i++) {
    x += v * dt;
    p = l.update(dt, [x, 400], 'east', v, sprint, set);
  }
  return { x, p };
}

describe('city locomotion', () => {
  it('rests in Idle and cycles idle frames on its own clock', () => {
    const l = new Locomotion();
    l.reset([0, 0]);
    const a = l.update(0.1, [0, 0], 'south', 0, false, SET);
    const b = l.update(0.3, [0, 0], 'south', 0, false, SET);
    expect(a.clip).toBe('Idle');
    expect(b.clip).toBe('Idle');
    expect(b.frame).not.toBe(a.frame);
  });

  it('starts, then walks with Walk, and the cycle follows distance, not time', () => {
    const l = new Locomotion();
    l.reset([0, 400]);
    const { p } = walk(l, 0, 30, 190);
    expect(p.state).toBe('walk');
    expect(p.clip).toBe('Walk');
    // the same distance covered slowly or quickly lands on the same frame (feet do not slide)
    const slow = new Locomotion();
    slow.reset([0, 400]);
    const fast = new Locomotion();
    fast.reset([0, 400]);
    const s = walk(slow, 0, 120, 60, SET, false, 1 / 60),
      f = walk(fast, 0, 40, 180, SET, false, 1 / 60);
    expect(Math.round(s.x)).toBe(Math.round(f.x));
    expect(s.p.frame).toBe(f.p.frame);
  });

  it('one Walk cycle spans one stride', () => {
    const l = new Locomotion();
    l.reset([0, 400]);
    let x = 0;
    l.update(1 / 60, [x, 400], 'east', 190, false, SET);
    const seen = new Set<number>();
    const step = STRIDE.Walk / 64;
    for (let i = 0; i < 64; i++) {
      x += step;
      seen.add(l.update(1 / 60, [x, 400], 'east', 190, false, SET).frame);
    }
    expect(seen.size).toBe(8);
  });

  it('sprinting switches to Run and back to Walk when released', () => {
    const l = new Locomotion();
    l.reset([0, 400]);
    let r = walk(l, 0, 30, 400, SET, true);
    expect(r.p.state).toBe('run');
    expect(r.p.clip).toBe('Run');
    r = walk(l, r.x, 10, 190, SET, false);
    expect(r.p.state).toBe('walk');
    expect(r.p.clip).toBe('Walk');
  });

  it('a hero without Walk steps with Run at the walking speed', () => {
    const l = new Locomotion();
    l.reset([0, 400]);
    const { p } = walk(l, 0, 30, 190, NO_WALK);
    expect(p.clip).toBe('Run');
  });

  it('stopping settles on a contact frame, then rests', () => {
    const l = new Locomotion();
    l.reset([0, 400]);
    const { x } = walk(l, 0, 37, 190);
    const s = l.update(1 / 60, [x, 400], 'east', 0, false, SET);
    expect(s.state).toBe('settle');
    expect([0, 4]).toContain(s.frame);
    let p = s;
    for (let i = 0; i < 30; i++) p = l.update(1 / 60, [x, 400], 'east', 0, false, SET);
    expect(p.state).toBe('idle');
    expect(p.clip).toBe('Idle');
  });

  it('turning in place holds a brief turn pose', () => {
    const l = new Locomotion();
    l.reset([0, 0]);
    l.update(0.1, [0, 0], 'south', 0, false, SET);
    expect(l.update(0.02, [0, 0], 'west', 0, false, SET).state).toBe('turn');
    let p = l.update(0.2, [0, 0], 'west', 0, false, SET);
    p = l.update(0.02, [0, 0], 'west', 0, false, SET);
    expect(p.state).toBe('idle');
  });

  it('greets once from rest, never while walking, and walking interrupts the greet', () => {
    const l = new Locomotion();
    l.reset([0, 400]);
    l.update(0.1, [0, 400], 'south', 0, false, SET);
    l.greet(SET);
    const g = l.update(0.05, [0, 400], 'south', 0, false, SET);
    expect(g.clip).toBe('Greet');
    let p = g;
    for (let i = 0; i < 20; i++) p = l.update(0.1, [0, 400], 'south', 0, false, SET);
    expect(p.state).toBe('idle');
    const w = walk(l, 0, 20, 190);
    l.greet(SET);
    expect(l.state).toBe('walk');
    l.update(0.1, [w.x, 400], 'east', 0, false, SET);
    l.greet(SET);
    const again = l.update(0.05, [w.x, 400], 'east', 0, false, SET);
    expect(again.clip).toBe('Greet');
    expect(walk(l, w.x, 2, 190).p.state).toBe('start');
  });

  it('reset clears held motion and does not count the jump as a step', () => {
    const l = new Locomotion();
    const { x } = walk(l, 0, 30, 190);
    l.reset([900, 100]);
    const p = l.update(1 / 60, [900, 100], 'east', 0, false, SET);
    expect(x).toBeGreaterThan(0);
    expect(p.state).toBe('idle');
  });

  it('works without any clip set yet (images still loading)', () => {
    const l = new Locomotion();
    expect(l.update(0.1, [0, 0], 'south', 0, false, null)).toEqual({ clip: 'Idle', frame: 0, state: 'idle' });
  });
});
