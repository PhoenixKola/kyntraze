import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { HeroView, type ClipInfo } from '../../tactics/presentation/views';

vi.mock('phaser', () => ({
  default: { Filters: { Controller: class {} }, BlendModes: { ADD: 1 }, TintModes: { ADD: 1, MULTIPLY: 0 }, WEBGL: 2 },
}));

/* A battle waits on hero clips (the victory pose before the result screen): every clip it awaits must settle. */
type Fn = (...a: unknown[]) => void;
function fakeHero(clips: Record<string, Partial<ClipInfo>>) {
  const on = new Map<string, Fn[]>(),
    once = new Map<string, Fn[]>();
  const spr = {
    on(e: string, f: Fn) {
      on.set(e, [...(on.get(e) ?? []), f]);
      return spr;
    },
    once(e: string, f: Fn) {
      once.set(e, [...(once.get(e) ?? []), f]);
      return spr;
    },
    off(e: string, f?: Fn) {
      for (const m of [on, once]) m.set(e, f ? (m.get(e) ?? []).filter(x => x !== f) : []);
      return spr;
    },
    setTexture() {
      return spr;
    },
    setOrigin() {
      return spr;
    },
    play() {
      return spr;
    },
    emit(e: string, ...a: unknown[]) {
      for (const f of on.get(e) ?? []) f(...a);
      const o = once.get(e) ?? [];
      once.set(e, []);
      for (const f of o) f(...a);
    },
  };
  const full = Object.fromEntries(
    Object.entries(clips).map(([k, c]) => [k, { frames: 16, fps: 10, loop: false, fw: 1, fh: 1, ox: 0, oy: 0, events: {}, ...c }]),
  );
  const h = Object.create(HeroView.prototype) as HeroView;
  Object.assign(h, { spr, form: 0, hero: 'x', clips: [full], speed: () => 1, scene: { textures: { exists: () => true } } });
  return { h, spr };
}
const settled = async (p: Promise<void>) => {
  let done = false;
  void p.then(() => {
    done = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  return done;
};

describe('hero clips settle', () => {
  it("a looping clip played once settles after one cycle (Astra's victory pose loops)", async () => {
    const { h, spr } = fakeHero({ Idle: { loop: true }, Victory: { loop: true } });
    const p = h.play('Victory', { fps: 12 });
    for (let i = 1; i <= 16; i++) spr.emit('animationupdate', null, { index: i });
    expect(await settled(p)).toBe(false);
    spr.emit('animationrepeat');
    expect(await settled(p)).toBe(true);
  });
  it("a stop frame past a fallback clip's end stops on its last frame", async () => {
    const { h, spr } = fakeHero({ Idle: { loop: true, frames: 8 } });
    const p = h.play('Uppercut', { stopAt: 11, fps: 20 });
    for (let i = 1; i <= 8; i++) spr.emit('animationupdate', null, { index: i });
    expect(await settled(p)).toBe(true);
  });
  it('a one-shot clip settles on completion, an explicit loop at once', async () => {
    const a = fakeHero({ Idle: { loop: true }, Victory: {} });
    const p = a.h.play('Victory');
    a.spr.emit('animationcomplete');
    expect(await settled(p)).toBe(true);
    const b = fakeHero({ Idle: { loop: true } });
    expect(await settled(b.h.play('Idle', { loop: true }))).toBe(true);
  });
  it('the victory pose cannot hold the result screen', () => {
    const src = readFileSync('src/tactics/presentation/battle/Outcomes.ts', 'utf8').replace(/\s+/g, '');
    expect(src).toMatch(/banner\('VICTORY'.{0,400}Promise\.race\(\[this\.scene\.wait\(\d+\),Promise\.all\(up\.map\(h=>h\.play\(/);
  });
});
