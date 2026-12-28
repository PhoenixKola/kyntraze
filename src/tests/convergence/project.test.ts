import { existsSync, readFileSync } from 'node:fs';
import { flat } from '../sourceText';
import { describe, expect, it } from 'vitest';
import { CELLS, NEAR_CELLS, mirror } from '../../convergence/core/hex';
import { Projection } from '../../convergence/presentation/project';

const SIZES = [
  [1920, 1080],
  [1366, 768],
  [1280, 720],
  [960, 540],
  [854, 480],
  [2560, 1080],
  [3440, 1440],
] as const;
const insets = (_w: number, h: number) => ({ top: Math.max(44, h * 0.07), bottom: Math.max(120, h * 0.23), left: 0, right: 0 });
describe('projection', () => {
  for (const [w, h] of SIZES)
    it(`maps every cell centre back to itself at ${w}x${h}, upright and flipped`, () => {
      for (const flip of [false, true]) {
        const p = new Projection({ w, h }, insets(w, h), flip);
        for (let id = 0; id < CELLS; id++) {
          const c = p.cell(id);
          expect(c.x).toBeGreaterThan(0);
          expect(c.x).toBeLessThan(w);
          expect(c.y).toBeGreaterThan(0);
          expect(c.y).toBeLessThan(h);
          expect(p.cellAt(c.x, c.y), `cell ${id} ${w}x${h} flip ${flip}`).toBe(id);
        }
      }
    });
  it('keeps the board clear of the bottom dock and the top bar', () => {
    for (const [w, h] of SIZES) {
      const i = insets(w, h),
        p = new Projection({ w, h }, i);
      for (const id of [...Array(CELLS).keys()])
        for (const k of p.corners(id)) {
          expect(k.y).toBeLessThanOrEqual(h - i.bottom + 2);
          expect(k.y).toBeGreaterThanOrEqual(i.top - 2);
        }
    }
  });
  it('finds a unit by its body, which stands higher than its cell, and nothing on an empty spot', () => {
    for (const [w, h] of SIZES) {
      const p = new Projection({ w, h }, insets(w, h)),
        [a, b] = [NEAR_CELLS[0], NEAR_CELLS.at(-1)!],
        at = p.cell(a);
      expect(p.unitAt([a, b], at.x, at.y)).toBe(a);
      expect(p.unitAt([a, b], at.x, at.y - at.s * 0.9), `${w}x${h}`).toBe(a);
      expect(p.unitAt([b], at.x, at.y)).toBe(-1);
      expect(p.unitAt([], at.x, at.y)).toBe(-1);
    }
  });
  it('the flipped view shows a cell where its mirror was', () => {
    const a = new Projection({ w: 1280, h: 720 }, insets(1280, 720)),
      b = new Projection({ w: 1280, h: 720 }, insets(1280, 720), true);
    for (const id of NEAR_CELLS) {
      expect(Math.abs(a.cell(id).x - b.cell(mirror(id)).x)).toBeLessThan(0.5);
      expect(Math.abs(a.cell(id).y - b.cell(mirror(id)).y)).toBeLessThan(0.5);
    }
  });
  it('every point inside a cell belongs to that cell, right up to its edge', () => {
    for (const flip of [false, true]) {
      const p = new Projection({ w: 1280, h: 720 }, insets(1280, 720), flip);
      for (let id = 0; id < CELLS; id++)
        for (const k of p.corners(id, 0.96)) expect(p.cellAt(k.x, k.y), `cell ${id} flip ${flip}`).toBe(id);
    }
  });
  it.skipIf(!existsSync('art/convergence/board/build.py'))('the painted boards are warped with the same tilt and depth', () => {
    const pick = (file: string, re: RegExp) => flat(readFileSync(file, 'utf8')).match(re)?.slice(1, 3).map(Number);
    expect(pick('art/convergence/board/build.py', /TILT, FAR, BX = ([\d.]+), ([\d.]+)/)).toEqual(
      pick('src/convergence/presentation/project.ts', /TILT = ([\d.]+), FAR = ([\d.]+)/),
    );
  });
  it('points outside the board hit nothing', () => {
    const p = new Projection({ w: 1280, h: 720 }, insets(1280, 720));
    expect(p.cellAt(2, 2)).toBe(-1);
    expect(p.cellAt(1278, 300)).toBe(-1);
  });
});
