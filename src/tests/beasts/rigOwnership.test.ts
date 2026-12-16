import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import RIGS from '../../beasts/content/rigs.json';
import { SPECIES } from '../../beasts/content/species';

/* P06 M7: the shared creature renderer owns its GPU objects. A recording WebGL2 stand-in counts every object created and deleted; the module is
   driven through its public surface (leases, prewarm, stats) with browser globals stubbed, so ownership is checked without a browser. */
const live = new Set<object>(); let made = 0, lost = 0;
const gl = new Proxy({} as Record<string | symbol, unknown>, {
  get(_t, k) {
    if (typeof k !== 'string') return undefined;
    if (k.startsWith('create')) return () => { const o = { k }; live.add(o); made++; return o; };
    if (k.startsWith('delete')) return (o: object) => { live.delete(o); };
    if (k === 'getProgramParameter') return () => true;
    if (k === 'getExtension') return () => ({ loseContext: () => { lost++; } });
    if (k === 'isContextLost') return () => false;
    if (k === 'getAttribLocation') return () => 0;
    if (/^[A-Z_0-9]+$/.test(k)) return 1;
    return () => ({});
  },
});
const ctx2d = { drawImage() {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) };
class Img { naturalWidth = 200; naturalHeight = 160; decoding = ''; onload: (() => void) | null = null; onerror: (() => void) | null = null;
  set src(u: string) { setTimeout(() => (u.includes('missing') ? this.onerror?.() : this.onload?.()), 0); } }
type Mod = typeof import('../../beasts/rig/RigCreature');
let m: Mod;
const flush = () => new Promise(r => setTimeout(r, 5));
const rigged = SPECIES.filter(s => (RIGS as Record<string, unknown>)[s.art ?? s.id]).map(s => s.id);

beforeAll(async () => {
  const g = globalThis as Record<string, unknown>;
  g.window = { requestIdleCallback: (f: () => void) => { f(); return 0; } };
  g.document = { createElement: () => ({ width: 0, height: 0, addEventListener() {}, getContext: (t: string) => (t === 'webgl2' ? gl : ctx2d) }) };
  g.Image = Img; g.performance = performance;
  m = await import('../../beasts/rig/RigCreature');
});
afterAll(() => { const g = globalThis as Record<string, unknown>; delete g.window; delete g.document; delete g.Image; });

describe('creature renderer ownership (P06 M7)', () => {
  it('builds only while a host holds a lease, caps live meshes and frees every GPU object when the last lease is returned', async () => {
    expect(rigged.length).toBeGreaterThan(m.MAX_BUILT + 2);
    m.prewarm(rigged.slice(0, 3).map(id => ({ id, url: `/sp/${id}.webp` }))); await flush();
    expect(m.rigStats()).toMatchObject({ leases: 0, context: false, built: 0 });   // no host: nothing is built
    const a = m.acquireRigs(), b = m.acquireRigs();
    m.prewarm(rigged.slice(0, m.MAX_BUILT + 3).map(id => ({ id, url: `/sp/${id}.webp` }))); await flush();
    const s = m.rigStats(); expect(s).toMatchObject({ leases: 2, context: true, built: m.MAX_BUILT });
    // per mesh: VAO, 3 buffers, texture
    const perMesh = 5; expect(live.size).toBe(m.MAX_BUILT * perMesh + 1);   // the meshes kept plus the program; evicted meshes and the shaders are already deleted
    a(); a(); expect(m.rigStats().leases).toBe(1); expect(m.rigStats().built).toBe(m.MAX_BUILT);   // a second release of one lease is a no-op
    b(); const after = m.rigStats();
    expect(after).toMatchObject({ leases: 0, context: false, built: 0, images: 0, decoded: 0 });
    expect([...live]).toEqual([]); expect(lost).toBe(1); expect(made).toBeGreaterThan(m.MAX_BUILT * perMesh);
  });
  it('drops prewarm work cancelled by its host and retries a picture whose first load failed', async () => {
    const r = m.acquireRigs(); const cancel = m.prewarm([{ id: rigged[0], url: '/sp/one.webp' }]); cancel(); await flush();
    expect(m.rigStats().built).toBe(0);
    m.prewarm([{ id: rigged[1], url: '/sp/missing.webp' }]); await flush(); expect(m.rigStats().images).toBe(1);   // the good picture stays cached, the rejection is not
    r(); expect(m.rigStats()).toMatchObject({ leases: 0, built: 0 });
  });
});
