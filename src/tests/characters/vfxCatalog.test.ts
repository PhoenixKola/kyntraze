import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { CRISP_RULE, CUT_RULE, VFX_GROUPS, vfxEdgeExempt, vfxGroupOf } from '../../presentation/vfxCatalog';
import { decodePng, pngHeader } from '../../characters/png.node';

const PUB = join(process.cwd(), 'public');
const walk = (rel: string): string[] => {
  const abs = join(PUB, rel);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).flatMap(n =>
    statSync(join(abs, n)).isDirectory() ? walk(posix.join(rel, n)) : /\.(png|webp)$/.test(n) ? [posix.join(rel, n)] : [],
  );
};
/** every effect image the catalogue must cover */
const FILES = [
  ...walk('art/fx'),
  ...walk('art/enemies/fx'),
  ...walk('art/bosses/fx'),
  ...walk('art/fam').filter(p => p.startsWith('art/fam/fuse_')),
];
const src = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
const longestRun = (v: boolean[]) => {
  let best = 0,
    cur = 0;
  for (const x of v) {
    cur = x ? cur + 1 : 0;
    if (cur > best) best = cur;
  }
  return best;
};

/** border cuts of a decoded image: sides where >= CUT_RULE.run consecutive edge pixels are drawn brighter than CUT_RULE.level */
export function borderCuts(w: number, h: number, d: Uint8Array): string[] {
  const lit = (x: number, y: number) => {
    const o = (y * w + x) * 4;
    return (Math.max(d[o], d[o + 1], d[o + 2]) * d[o + 3]) / 255 > CUT_RULE.level;
  };
  const sides: [string, boolean[]][] = [
    ['top', Array.from({ length: w }, (_, x) => lit(x, 0))],
    ['bottom', Array.from({ length: w }, (_, x) => lit(x, h - 1))],
    ['left', Array.from({ length: h }, (_, y) => lit(0, y))],
    ['right', Array.from({ length: h }, (_, y) => lit(w - 1, y))],
  ];
  return sides.filter(([, v]) => longestRun(v) >= CUT_RULE.run).map(([s]) => s);
}
/** pixel art by measurement: few partially transparent pixels, or a tiny image */
export function isCrisp(w: number, h: number, d: Uint8Array, hasAlpha: boolean): boolean {
  if (Math.min(w, h) < CRISP_RULE.minSide) return true;
  if (!hasAlpha) return false;
  let drawn = 0,
    partial = 0;
  for (let i = 3; i < d.length; i += 4)
    if (d[i]) {
      drawn++;
      if (d[i] > 16 && d[i] < 240) partial++;
    }
  return drawn > 0 && partial / drawn < CRISP_RULE.partialShare;
}

describe('P06 VFX catalogue', () => {
  it('every shipped effect image belongs to exactly one group, and every group owns art', () => {
    expect(FILES.length).toBeGreaterThan(1000);
    const orphans = FILES.filter(f => !vfxGroupOf(f));
    expect(orphans, 'effect images outside the catalogue').toEqual([]);
    const used = new Set(FILES.map(f => vfxGroupOf(f)!.id));
    expect(
      VFX_GROUPS.filter(g => !used.has(g.id)).map(g => g.id),
      'groups with no art',
    ).toEqual([]);
    expect(new Set(VFX_GROUPS.map(g => g.id)).size).toBe(VFX_GROUPS.length);
  });

  it('every consumer exists and points at its group; additive groups are drawn additively', () => {
    for (const g of VFX_GROUPS) {
      expect(g.consumers.length, g.id).toBeGreaterThan(0);
      for (const c of g.consumers) {
        expect(existsSync(join(process.cwd(), c)), `${g.id}: ${c}`).toBe(true);
        const s = src(c),
          hit = g.roots.some(r => {
            const bare = r.replace(/^art\//, ''),
              parent = bare.replace(/[^/]*\/?$/, ''),
              leaf = bare.split('/').filter(Boolean).pop()!.replace(/[-_]$/, '');
            return (
              s.includes(bare) ||
              s.includes(`${bare.replace(/\/$/, '')}'`) ||
              (parent.length > 3 && s.includes(parent)) ||
              s.includes(`'${leaf}'`) ||
              s.includes(`${leaf}-\${`)
            );
          });
        expect(hit, `${g.id}: ${c} does not reference ${g.roots[0]}`).toBe(true);
      }
      if (g.blend === 'add')
        expect(
          g.consumers.some(c => /BlendModes\.ADD|\bADD\b|'add'|additive/.test(src(c))),
          `${g.id} declared additive`,
        ).toBe(true);
    }
  });

  it('soft effect art never runs into its image edge (no hard cut lines)', () => {
    const bad: string[] = [];
    for (const f of FILES) {
      if (!f.endsWith('.png')) continue; // WebP (companion fusion) is cut and faded by scripts/art/fx_edge_fade.py --alpha
      const g = vfxGroupOf(f)!,
        name = posix.basename(f);
      if (vfxEdgeExempt(g, name)) continue;
      const buf = readFileSync(join(PUB, f)),
        h = pngHeader(buf)!,
        img = decodePng(buf);
      if (isCrisp(img.width, img.height, img.data, h.type === 4 || h.type === 6 || h.type === 3)) continue;
      const cuts = borderCuts(img.width, img.height, img.data);
      if (cuts.length) bad.push(`${f} (${g.id}): cut at ${cuts.join(', ')}`);
    }
    expect(bad).toEqual([]);
  }, 180_000);

  it('the border rule finds a cut and ignores a faded edge (fixture)', () => {
    const w = 80,
      h = 80,
      mk = (edge: number) => {
        const d = new Uint8Array(w * h * 4);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const o = (y * w + x) * 4,
              v = x < edge ? 0 : 200;
            d[o] = v;
            d[o + 3] = x === 0 ? (edge ? 0 : 200) : 200;
          }
        return d;
      };
    expect(borderCuts(w, h, mk(0))).toContain('left');
    expect(borderCuts(w, h, mk(8))).not.toContain('left');
    const soft = new Uint8Array(w * h * 4).map((_, i) => (i % 4 === 3 ? 128 : 0));
    expect(isCrisp(w, h, soft, true)).toBe(false);
    expect(isCrisp(20, 20, soft, true)).toBe(true);
  });
});
