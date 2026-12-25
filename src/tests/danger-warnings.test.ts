import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({
  default: {
    Math: {
      Vector2: class {
        constructor(
          public x: number,
          public y: number,
        ) {}
      },
    },
    BlendModes: { ADD: 1, NORMAL: 0 },
  },
}));
import { DANGER, dodgeBeat, teleBurst, teleCircle, teleCone, teleLane, type TeleLayers, type TeleLook } from '../game/render/teleDraw';

interface Stroke {
  color: number;
  width: number;
  alpha: number;
  pts: { x: number; y: number }[];
}
/** a Graphics stand-in that records every stroke with the line style it was drawn in */
function pen() {
  const strokes: Stroke[] = [];
  let st = { color: 0, width: 0, alpha: 0 },
    path: { x: number; y: number }[] = [];
  const add = (pts: { x: number; y: number }[]) => {
    strokes.push({ ...st, pts });
  };
  const g: Record<string, unknown> = {
    lineStyle: (width: number, color: number, alpha: number) => {
      st = { color, width, alpha };
      return g;
    },
    fillStyle: () => g,
    fillPoints: () => g,
    fillEllipse: () => g,
    fillCircle: () => g,
    fillTriangle: () => g,
    fillPath: () => g,
    closePath: () => g,
    beginPath: () => {
      path = [];
      return g;
    },
    moveTo: (x: number, y: number) => {
      path.push({ x, y });
      return g;
    },
    lineTo: (x: number, y: number) => {
      path.push({ x, y });
      return g;
    },
    arc: (x: number, y: number, r: number, a: number, b: number) => {
      path.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }, { x: x + Math.cos(b) * r, y: y + Math.sin(b) * r });
      return g;
    },
    strokePath: () => {
      add(path);
      return g;
    },
    strokePoints: (p: { x: number; y: number }[]) => {
      add(p);
      return g;
    },
    strokeEllipse: (x: number, y: number, w: number, h: number) => {
      add([
        { x: x - w / 2, y },
        { x: x + w / 2, y },
        { x, y: y - h / 2 },
        { x, y: y + h / 2 },
      ]);
      return g;
    },
    lineBetween: (a: number, b: number, c: number, d: number) => {
      add([
        { x: a, y: b },
        { x: c, y: d },
      ]);
      return g;
    },
  };
  return { g, strokes };
}
const layers = () => {
  const base = pen(),
    glow = pen(),
    top = pen();
  return { T: { base: base.g, glow: glow.g, top: top.g } as unknown as TeleLayers, base: base.strokes, top: top.strokes };
};
const look = (o: Partial<TeleLook> = {}): TeleLook => ({ c: 0xb18cff, prog: 0.5, fired: false, flash: 0, clock: 0, left: 0.5, ...o });
const SHAPES: [string, (T: TeleLayers, L: TeleLook) => void][] = [
  ['circle', (T, L) => teleCircle(T, 0, 0, 80, L)],
  ['cone', (T, L) => teleCone(T, 0, 0, 0.4, 1.5, 120, L)],
  ['lane', (T, L) => teleLane(T, 0, 0, 0.3, 200, 40, L)],
  ['lunge', (T, L) => teleLane(T, 0, 0, 0, 90, 28, { ...L, tip: true })],
  ['shot', (T, L) => teleLane(T, 0, 0, 0, 420, 16, { ...L, tip: true, thin: true })],
];

describe('danger warnings share one look', () => {
  it('the dodge beat is silent until the last moments and full at the hit', () => {
    expect(dodgeBeat(undefined)).toBe(0);
    expect(dodgeBeat(0.5)).toBe(0);
    expect(dodgeBeat(0.1)).toBeCloseTo(0.5);
    expect(dodgeBeat(0)).toBe(1);
    expect(dodgeBeat(-1)).toBe(1);
  });
  it.each(SHAPES)('%s: a red rim in normal blend whatever the attack colour, and a copy above the fighters', (_n, draw) => {
    const L = layers();
    draw(L.T, look());
    expect(L.base.some(s => s.color === DANGER && s.alpha > 0.7)).toBe(true);
    expect(L.top.some(s => s.color === DANGER)).toBe(true);
    expect(L.base.some(s => s.color === 0xffffff)).toBe(false);
  });
  it.each(SHAPES)('%s: the rim turns white for the dodge beat, and an attack still tracking gives none', (_n, draw) => {
    const late = layers();
    draw(late.T, look({ prog: 0.95, left: 0.05 }));
    expect(late.base.some(s => s.color === 0xffffff && s.alpha > 0.6)).toBe(true);
    const tracking = layers();
    draw(tracking.T, look({ prog: 0.95, left: undefined }));
    expect(tracking.base.some(s => s.color === 0xffffff)).toBe(false);
  });
  it('a marker that deals no damage never wears the danger rim', () => {
    const L = layers();
    teleCircle(L.T, 0, 0, 80, look({ harmless: true, left: 0.01 }));
    expect([...L.base, ...L.top].some(s => s.color === DANGER || s.color === 0xffffff)).toBe(false);
  });
  it('the rim sits exactly on the hit edge', () => {
    const c = layers();
    teleCircle(c.T, 10, 20, 80, look());
    const rim = c.base.find(s => s.color === DANGER)!;
    expect(Math.max(...rim.pts.map(p => p.x))).toBe(90);
    const l = layers();
    teleLane(l.T, 0, 0, 0, 200, 40, look());
    const lr = l.base.find(s => s.color === DANGER)!;
    expect(Math.max(...lr.pts.map(p => p.x))).toBe(200);
    expect(Math.max(...lr.pts.map(p => p.y))).toBe(20);
  });
  it('a burst leaves its openings open: no red arc inside a gap', () => {
    const L = layers(),
      gap = 1,
      half = 0.4;
    teleBurst(L.T, 0, 0, 150, [gap], half, look());
    const red = L.base.filter(s => s.color === DANGER);
    expect(red.length).toBeGreaterThan(40);
    for (const s of red) {
      const a = Math.atan2((s.pts[0].y + s.pts[1].y) / 2, (s.pts[0].x + s.pts[1].x) / 2);
      expect(Math.abs(a - gap)).toBeGreaterThanOrEqual(half);
    }
  });
});
