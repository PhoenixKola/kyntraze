import { describe, expect, it } from 'vitest';
import { correction, parseAccess, SEEN, SIGHTS } from '../core/access';

const lin = (hex: string) =>
  [1, 3, 5].map(i => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
const mul = (m: readonly (readonly number[])[], v: number[]) =>
  m.map(r =>
    Math.min(
      1,
      Math.max(
        0,
        r.reduce((t, x, i) => t + x * v[i], 0),
      ),
    ),
  );
/** CIE Lab, so a distance means what an eye sees */
const lab = (v: number[]) => {
  const [x, y, z] = [
    [0.4124, 0.3576, 0.1805, 0.9505],
    [0.2126, 0.7152, 0.0722, 1],
    [0.0193, 0.1192, 0.9505, 1.089],
  ].map(m => {
    const t = (m[0] * v[0] + m[1] * v[1] + m[2] * v[2]) / m[3];
    return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  });
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const gap = (p: number[], q: number[]) => {
  const b = lab(q);
  return Math.hypot(...lab(p).map((x, i) => x - b[i]));
};

describe('colour-blind colours', () => {
  const kinds = SIGHTS.filter(s => s !== 'off');
  it('leaves white, grey and black alone', () => {
    for (const k of kinds) for (const g of [0, 0.4, 1]) for (const c of mul(correction(k), [g, g, g])) expect(c).toBeCloseTo(g, 4);
  });
  it.each([
    ['protan', '#ff5d55', '#6fe08c'],
    ['deutan', '#ff5d55', '#6fe08c'],
    ['deutan', '#d8434f', '#7a8f2e'],
    ['protan', '#d8434f', '#7a8f2e'],
    ['tritan', '#58d6ff', '#6fe08c'],
  ] as const)('%s: %s and %s are easier to tell apart than before', (kind, a, b) => {
    const see = (h: string, fix: boolean) => mul(SEEN[kind], fix ? mul(correction(kind), lin(h)) : lin(h));
    expect(gap(see(a, true), see(b, true))).toBeGreaterThan(gap(see(a, false), see(b, false)));
  });
});
it('reads its save and repairs what it does not know', () => {
  expect(parseAccess('{"v":1,"largeText":true,"sight":"deutan"}')).toEqual({ v: 1, largeText: true, sight: 'deutan' });
  expect(parseAccess('{"v":1,"largeText":"yes","sight":"x"}')).toEqual({ v: 1, largeText: false, sight: 'off' });
  expect(parseAccess('null')).toBeNull();
  expect(parseAccess('{"v":2}')).toBeNull();
});
