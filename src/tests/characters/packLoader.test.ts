import { beforeEach, describe, expect, it, vi } from 'vitest';

/* P07 M1: the Rush pack page loader's ownership and failure paths, driven through its public surface (attachPacks + the loader file
   it queues) with Phaser replaced by the few pieces the loader uses. Covers a normal page, a rectangle outside the decoded page,
   a refused or throwing registration, a texture that already exists, a page that fails to decode, a scene that shuts down while
   its page decodes, and repeated set-up on one loader. */
vi.mock('phaser', () => {
  class File {
    loader: Loader;
    key: string;
    state = 10;
    retryAttempts = 0;
    xhrLoader: { response: unknown } | null = null;
    completed = 0;
    constructor(loader: Loader, cfg: { key: string }) {
      this.loader = loader;
      this.key = cfg.key;
    }
    onLoad() {}
    onError() {}
    onProcessComplete() {
      this.completed++;
    }
  }
  return {
    default: {
      Loader: { File, FILE_PENDING: 10, FILE_PROCESSING: 14, LOADER_SHUTDOWN: 4, LOADER_DESTROYED: 5 },
      Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    },
  };
});

type Tex = { key: string; src: { width: number; height: number } };
class TM {
  map = new Map<string, Tex>();
  refuse = new Set<string>();
  throws = new Set<string>();
  exists(k: string) {
    return this.map.has(k);
  }
  add(k: string, src: { width: number; height: number }) {
    if (this.throws.has(k)) throw new Error('boom');
    if (this.refuse.has(k) || this.map.has(k)) return null;
    const t = { key: k, src };
    this.map.set(k, t);
    return t;
  }
  addImage(k: string, src: { width: number; height: number }) {
    return this.add(k, src);
  }
  addSpriteSheet(k: string, src: { width: number; height: number }) {
    return this.add(k, src);
  }
}
class Loader {
  state = 1;
  textureManager = new TM();
  files: {
    key: string;
    completed: number;
    slices: unknown[];
    state: number;
    xhrLoader: { response: unknown } | null;
    onProcess(): void;
  }[] = [];
  loose: string[] = [];
  addFile(f: Loader['files'][number]) {
    this.files.push(f);
  }
  image(k: string, _url?: string) {
    this.loose.push(k);
    return this;
  }
  spritesheet(k: string, _url?: string) {
    this.loose.push(k);
    return this;
  }
}
class Scene {
  load = new Loader();
  textures = { exists: (k: string) => this.load.textureManager.exists(k) };
  handlers: Record<string, (() => void)[]> = {};
  events = {
    once: (e: string, f: () => void) => {
      (this.handlers[e] ??= []).push(f);
    },
  };
  emit(e: string) {
    for (const f of this.handlers[e] ?? []) f();
    this.handlers[e] = [];
  }
}

const INDEX = {
  version: 1,
  packs: {
    fx: {
      dir: 'art/fx/',
      pages: ['art/packs/fx-0.webp'],
      entries: { 'a.png': [0, 0, 0, 10, 10], 'b.png': [0, 10, 0, 10, 10], 'far.png': [0, 90, 90, 20, 20] },
    },
  },
};
let decode: { resolve: (p: unknown) => void; reject: (e: unknown) => void } | null,
  closed = 0;
const page = {
  width: 100,
  height: 100,
  close: () => {
    closed++;
  },
};
const settle = () => new Promise(r => setTimeout(r, 0));

beforeEach(() => {
  closed = 0;
  decode = null;
  const g = globalThis as Record<string, unknown>;
  g.createImageBitmap = () =>
    new Promise((resolve, reject) => {
      decode = { resolve, reject };
    });
  g.document = { baseURI: 'http://h/', createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }) };
});

async function run(scene: Scene, keys: string[], prep?: (s: Scene) => void) {
  const { attachPacks } = await import('../../game/packLoader');
  attachPacks(scene as never, INDEX);
  for (const k of keys) scene.load.image(k, `art/fx/${k}.png`);
  prep?.(scene);
  const f = scene.load.files[0];
  f.xhrLoader = { response: new Blob() };
  f.onProcess();
  return f;
}

describe('Rush pack page loader (P07 M1)', () => {
  it('registers every rectangle under its key, closes the page once and completes once', async () => {
    const s = new Scene(),
      f = await run(s, ['a', 'b']);
    decode!.resolve(page);
    await settle();
    expect([...s.load.textureManager.map.keys()]).toEqual(['a', 'b']);
    expect(s.load.textureManager.map.get('a')!.src).toMatchObject({ width: 10, height: 10 });
    expect({ closed, completed: f.completed, loose: s.load.loose }).toEqual({ closed: 1, completed: 1, loose: [] });
  });
  it('a rectangle outside the decoded page loads its own loose file; the rest of the page is used', async () => {
    const s = new Scene(),
      f = await run(s, ['a', 'far']);
    decode!.resolve(page);
    await settle();
    expect({ textures: [...s.load.textureManager.map.keys()], loose: s.load.loose, closed, completed: f.completed }).toEqual({
      textures: ['a'],
      loose: ['far'],
      closed: 1,
      completed: 1,
    });
  });
  it('a refused or throwing registration loads only that loose file, once', async () => {
    const s = new Scene(),
      f = await run(s, ['a', 'b', 'far'], sc => {
        sc.load.textureManager.refuse.add('a');
        sc.load.textureManager.throws.add('b');
      });
    decode!.resolve(page);
    await settle();
    expect(s.load.loose.sort()).toEqual(['a', 'b', 'far']);
    const t = new Scene(),
      g = await run(t, ['a', 'b'], sc => {
        sc.load.textureManager.refuse.add('a');
      });
    decode!.resolve(page);
    await settle();
    expect({ textures: [...t.load.textureManager.map.keys()], loose: t.load.loose, completed: f.completed + g.completed }).toEqual({
      textures: ['b'],
      loose: ['a'],
      completed: 2,
    });
  });
  it('a texture that already exists is left alone', async () => {
    const s = new Scene(),
      f = await run(s, ['a', 'b'], sc => {
        sc.load.textureManager.add('a', { width: 1, height: 1 });
      });
    decode!.resolve(page);
    await settle();
    expect(s.load.textureManager.map.get('a')!.src.width).toBe(1);
    expect(s.load.loose).toEqual([]);
    expect(f.completed).toBe(1);
  });
  it('a page that fails to decode falls back to every loose file exactly once', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = new Scene(),
      f = await run(s, ['a', 'b']);
    decode!.reject(new Error('corrupt'));
    await settle();
    expect(s.load.loose.sort()).toEqual(['a', 'b']);
    expect(f.completed).toBe(1);
    expect(err).toHaveBeenCalledTimes(1);
    err.mockRestore();
  });
  it('a scene that shuts down while its page decodes gets no textures, no callback and no loose requests', async () => {
    for (const end of ['shutdown', 'destroy'] as const) {
      const s = new Scene(),
        f = await run(s, ['a', 'b']);
      s.load.state = end === 'shutdown' ? 4 : 5;
      if (end === 'shutdown') s.emit('shutdown');
      else (f as unknown as { loader: unknown }).loader = null;
      decode!.resolve(page);
      await settle();
      expect({ textures: s.load.textureManager.map.size, completed: f.completed, loose: s.load.loose }).toEqual({
        textures: 0,
        completed: 0,
        loose: [],
      });
    }
    expect(closed).toBe(2); // the decoded page is still released
    const s = new Scene(),
      f = await run(s, ['a']);
    s.load.state = 4;
    decode!.reject(new Error('late'));
    await settle();
    expect({ completed: f.completed, loose: s.load.loose }).toEqual({ completed: 0, loose: [] });
  });
  it('sets up one wrapper per loader and restores the loader methods at scene shutdown', async () => {
    const { attachPacks } = await import('../../game/packLoader');
    const s = new Scene(),
      a = attachPacks(s as never, INDEX),
      b = attachPacks(s as never, INDEX);
    expect(b).toBe(a);
    s.load.image('a', 'art/fx/a.png');
    expect(a.packed()).toBe(1);
    expect(s.load.files).toHaveLength(1);
    s.emit('shutdown');
    s.load.image('b', 'art/fx/b.png');
    expect(s.load.loose).toEqual(['b']);
    expect(Object.hasOwn(s.load, 'image')).toBe(false);
    const c = attachPacks(s as never, INDEX);
    expect(c).not.toBe(a);
  });
});
