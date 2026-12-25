import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { packPath, parsePackIndex } from '../../assets/packIndex';
import { pngHeader, webpSize } from '../../characters/png.node';

const PUB = join(process.cwd(), 'public'),
  INDEX = join(PUB, 'art/packs/index.json'),
  LOCK = join(process.cwd(), 'scripts/art/packs.lock.json');
type Pack = { dir: string; pages: string[]; entries: Record<string, number[]> };

describe('P06 load packs: index contract', () => {
  it('maps loader URLs to relative asset paths', () => {
    expect(packPath('/art/b22/a.png', 'http://h/')).toBe('art/b22/a.png');
    expect(packPath('art/b22/a.png?v=2', 'http://h/')).toBe('art/b22/a.png');
    expect(packPath('http://h/art/b22/a.png', 'http://h/')).toBe('art/b22/a.png');
    expect(packPath('file:///app/dist/art/x.png', 'file:///app/dist/')).toBe('art/x.png');
  });
  it('parses valid entries and ignores malformed ones', () => {
    const look = parsePackIndex({
      version: 1,
      packs: {
        b22: {
          dir: 'art/b22/',
          pages: ['art/packs/b22-0.webp'],
          entries: { 'a.png': [0, 0, 0, 10, 12], 'b.png': [3, 0, 0, 1, 1], 'c.png': [0, -1, 0, 1, 1], 'd.png': [0, 0, 0, 0, 4] },
        },
      },
    });
    expect(look('art/b22/a.png')).toEqual({ page: 'art/packs/b22-0.webp', x: 0, y: 0, w: 10, h: 12 });
    for (const u of ['art/b22/b.png', 'art/b22/c.png', 'art/b22/d.png', 'art/b22/z.png']) expect(look(u)).toBeNull();
    expect(parsePackIndex({ version: 2, packs: {} })('art/b22/a.png')).toBeNull();
    expect(parsePackIndex(null)('x')).toBeNull();
  });
  it('skips unsafe paths, bad rectangles and files listed twice, so those files load loose (P07 M1)', () => {
    const ok = [0, 0, 0, 4, 4];
    const look = parsePackIndex({
      version: 1,
      packs: {
        good: {
          dir: 'art/b22/',
          pages: ['art/packs/b22-0.webp', '../evil.webp', 'https://x.test/art/packs/a.webp', 'art/packs/../../a.webp', 'art/packs/a.png'],
          entries: {
            'a.png': ok,
            'p1.png': [1, 0, 0, 4, 4],
            'p2.png': [2, 0, 0, 4, 4],
            'p3.png': [3, 0, 0, 4, 4],
            'p4.png': [4, 0, 0, 4, 4],
            'big.png': [0, 16380, 0, 10, 4],
            'six.png': [0, 0, 0, 4, 4, 9],
            'frac.png': [0, 0.5, 0, 4, 4],
            '..png': ok,
            'dup.png': ok,
          },
        },
        twin: { dir: 'art/b22/', pages: ['art/packs/b22-1.webp'], entries: { 'dup.png': ok } },
        up: { dir: 'art/../secret/', pages: ['art/packs/s-0.webp'], entries: { 'a.png': ok } },
        abs: { dir: '/etc/', pages: ['art/packs/s-0.webp'], entries: { 'a.png': ok } },
        slash: { dir: 'art/fx', pages: ['art/packs/s-0.webp'], entries: { 'a.png': ok } },
      },
    });
    expect(look('art/b22/a.png')).toEqual({ page: 'art/packs/b22-0.webp', x: 0, y: 0, w: 4, h: 4 });
    for (const u of ['p1', 'p2', 'p3', 'p4', 'big', 'six', 'frac', 'dup']
      .map(n => `art/b22/${n}.png`)
      .concat(['art/b22/..png', 'art/../secret/a.png', '/etc/a.png', 'etc/a.png', 'art/fxa.png']))
      expect(look(u), u).toBeNull();
  });
});

describe.runIf(existsSync(INDEX))('P06 load packs: shipped packs agree with the loose files', () => {
  const index = JSON.parse(readFileSync(INDEX, 'utf8')) as { version: number; packs: Record<string, Pack> };
  const lock = JSON.parse(readFileSync(LOCK, 'utf8')) as Record<string, Record<string, string>>;
  it('every pack is current (source hashes match: run scripts/art/packs.py build after changing a packed file)', () => {
    const stale: string[] = [];
    for (const [name, p] of Object.entries(index.packs))
      for (const f of Object.keys(p.entries)) {
        const u = p.dir + f,
          src = join(PUB, u);
        if (!existsSync(src) || createHash('sha1').update(readFileSync(src)).digest('hex').slice(0, 16) !== lock[name]?.[u]) stale.push(u);
      }
    expect(stale).toEqual([]);
  }, 180_000);
  it('the shipped index passes the runtime validation for every file (P07 M1)', () => {
    const look = parsePackIndex(index),
      missing: string[] = [];
    for (const p of Object.values(index.packs)) for (const f of Object.keys(p.entries)) if (!look(p.dir + f)) missing.push(p.dir + f);
    expect(missing).toEqual([]);
  });
  it('every rectangle lies on its page and has the loose file size', () => {
    const bad: string[] = [];
    for (const p of Object.values(index.packs)) {
      const sizes = p.pages.map(pg => webpSize(new Uint8Array(readFileSync(join(PUB, pg)))));
      for (const [f, [i, x, y, w, h]] of Object.entries(p.entries)) {
        const hd = pngHeader(new Uint8Array(readFileSync(join(PUB, p.dir + f)))),
          s = sizes[i];
        if (!hd || hd.width !== w || hd.height !== h || !s || x + w > s.width || y + h > s.height) bad.push(p.dir + f);
      }
    }
    expect(bad).toEqual([]);
  }, 30_000); // reads every loose file from disk: slow on a busy machine
});
