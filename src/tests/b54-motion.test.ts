import { describe, expect, it } from 'vitest';
import { BodyMotion, SIGNATURE, styleFor, type MotionIn, type MotionStyle } from '../game/render/bodyMotion';
import { HAIR_STYLE } from '../game/render/hairRig';

const mi = (o: Partial<MotionIn> = {}): MotionIn => ({
  dt: 0.016,
  style: 'kai',
  vx: 0,
  vy: 0,
  maxSpeed: 250,
  dashing: false,
  dashDx: 0,
  dashDy: 0,
  casting: false,
  released: false,
  hurt: false,
  hurtDir: 1,
  alive: true,
  frozen: false,
  reduced: false,
  ...o,
});
const run = (style: MotionStyle, f: (m: BodyMotion, step: (o?: Partial<MotionIn>) => ReturnType<BodyMotion['update']>) => void) => {
  const m = new BodyMotion();
  f(m, o => m.update(mi({ style, ...o })));
};

describe('B54 form motion profiles', () => {
  it('every one of the thirteen forms resolves to its own profile, with Ashen Eclipse and Eventide Seraph no longer sharing', () => {
    const grid: ['kai' | 'ren' | 'sora' | 'vex', number][] = [
      ['kai', 0],
      ['kai', 1],
      ['kai', 2],
      ['kai', 3],
      ['ren', 0],
      ['ren', 1],
      ['ren', 2],
      ['sora', 0],
      ['sora', 1],
      ['sora', 2],
      ['vex', 0],
      ['vex', 1],
      ['vex', 2],
    ];
    const styles = grid.map(([h, f]) => styleFor(h, f));
    expect(new Set(styles).size).toBe(13);
    expect(styleFor('ren', 2)).toBe('ren_ecl');
    expect(styleFor('ren', 1)).toBe('ren_asc');
    expect(styleFor('sora', 2)).toBe('sora_ser');
    expect(styleFor('sora', 1)).toBe('sora_sov');
    for (const s of styles) {
      expect(SIGNATURE[s]).toBeDefined();
      expect(HAIR_STYLE[s], s).toBeDefined();
    }
  });
  it('Ashen Eclipse stands lower and wider than Crimson Ascendant, Eventide Seraph floats above Azure Sovereign', () => {
    let eclipse = { sx: 0, sy: 0 },
      asc = { sx: 0, sy: 0 },
      ser = { dy: 0 },
      sov = { dy: 0 };
    run('ren_ecl', (_, s) => {
      for (let i = 0; i < 60; i++) eclipse = s();
    });
    run('ren_asc', (_, s) => {
      for (let i = 0; i < 60; i++) asc = s();
    });
    run('sora_ser', (_, s) => {
      for (let i = 0; i < 60; i++) ser = s();
    });
    run('sora_sov', (_, s) => {
      for (let i = 0; i < 60; i++) sov = s();
    });
    expect(eclipse.sy).toBeLessThan(asc.sy - 0.05);
    expect(eclipse.sx).toBeGreaterThan(asc.sx + 0.03);
    expect(ser.dy).toBeLessThan(sov.dy - 3);
  });
  it('each automatic strike beat twists the hips to alternating sides and throws the body forward, then settles', () => {
    run('ren_ecl', (_, s) => {
      const peak = (beat: number) => {
        let best = 0;
        for (let i = 0; i < 12; i++) {
          const r = s({ strikeBeat: beat }).rot;
          if (Math.abs(r) > Math.abs(best)) best = r;
        }
        return best;
      };
      s();
      const first = peak(1);
      for (let i = 0; i < 80; i++) s({ strikeBeat: 1 });
      const second = peak(2);
      for (let i = 0; i < 80; i++) s({ strikeBeat: 2 });
      const third = peak(3);
      expect(Math.abs(first)).toBeGreaterThan(0.01);
      expect(Math.sign(second)).toBe(-Math.sign(first));
      expect(Math.sign(third)).toBe(Math.sign(first));
      let o = s({ strikeBeat: 3 });
      for (let i = 0; i < 200; i++) o = s({ strikeBeat: 3 });
      expect(Math.abs(o.rot)).toBeLessThan(0.02);
      expect(o.sx).toBeGreaterThan(1);
    });
  });
  it('takeoff stretches and landing squashes without gameplay input, and everything stays bounded and finite', () => {
    run('sora_sov', (_, s) => {
      s();
      let up = 1;
      for (let i = 0; i < 8; i++) up = Math.max(up, s({ flying: true }).sy);
      expect(up).toBeGreaterThan(1.001);
      for (let i = 0; i < 120; i++) s({ flying: true });
      let down = 1;
      for (let i = 0; i < 8; i++) down = Math.min(down, s({ flying: false }).sy);
      expect(down).toBeLessThan(0.999);
    });
    for (const style of Object.keys(SIGNATURE) as MotionStyle[])
      run(style, (_, s) => {
        for (let i = 0; i < 400; i++) {
          const o = s({
            vx: (i % 80) * 5 - 200,
            dashing: i % 97 < 8,
            hurt: i % 131 === 0,
            strikeBeat: Math.floor(i / 11),
            facing: 1,
            flying: i % 160 > 80,
          });
          for (const v of [o.rot, o.sx, o.sy, o.dy]) expect(Number.isFinite(v)).toBe(true);
          expect(Math.abs(o.rot)).toBeLessThan(0.5);
          expect(o.sx).toBeGreaterThan(0.7);
          expect(o.sx).toBeLessThan(1.3);
          expect(o.sy).toBeGreaterThan(0.7);
          expect(o.sy).toBeLessThan(1.3);
        }
      });
  });
  it('reduced effects halve the new posture and a frozen or dead hero is identity (cinematics, transforms, results)', () => {
    let full = 0,
      calm = 0;
    run('ren_ecl', (_, s) => {
      for (let i = 0; i < 60; i++) full = s().sy;
    });
    run('ren_ecl', (_, s) => {
      for (let i = 0; i < 60; i++) calm = s({ reduced: true }).sy;
    });
    expect(1 - calm).toBeLessThan(1 - full);
    run('ren_ecl', m => {
      expect(m.update(mi({ style: 'ren_ecl', frozen: true, strikeBeat: 4 }))).toEqual({ rot: 0, sx: 1, sy: 1, dy: 0 });
      expect(m.update(mi({ style: 'ren_ecl', alive: false })).rot).toBe(0);
    });
  });
});
