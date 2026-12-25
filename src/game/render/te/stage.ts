/** Target Pass E: the shared, hero-neutral stage the Ren / Sora / Vex / Astra ability presenters draw on. Timed event sprites (bounded FxPool), per-frame
 *  continuous layers (Ink) and one crisp Graphics layer for true footprint edges. Pure presentation: it reads committed sim positions and event ages only. */
import Phaser from 'phaser';
import { FxPool } from '../fxPool';
import { Ink } from '../kai/ink';
import type { AbilityEvent, GameState } from '../../../sim/GameState';

/** the 3/4 ground squash every ground telegraph in the game uses */
export const ELL = 0.56;
/** depth bands: ground marks under actors, bodies behind the hero, effects over the crowd */
export const DEPTH = { ground: 3.78, groundHi: 3.9, under: 9.3, over: 10.7, top: 11.3 } as const;
export type TeHero = 'ren' | 'sora' | 'vex' | 'astra';
/** heroes whose ability visuals Pass E presenters own (the older shared views skip their moves) */
export const TE_HEROES: ReadonlySet<string> = new Set<string>(['ren', 'sora', 'vex', 'astra']);
export const teKey = (hero: TeHero, n: string) => `te-${hero}-${n}`;
export const teUrl = (hero: TeHero, n: string) => `/art/fx/te-${hero}/${n}.webp`;
export const clamp01 = (u: number) => Math.max(0, Math.min(1, u));
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 3;
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export interface SpawnOpt {
  /** world width at birth / at death (px); w1 defaults to w */
  w: number;
  w1?: number;
  life: number;
  delay?: number;
  a?: number;
  a1?: number;
  rot?: number;
  spin?: number;
  vx?: number;
  vy?: number;
  ay?: number;
  depth?: number;
  add?: boolean;
  ground?: boolean;
  sy?: number;
  ox?: number;
  oy?: number;
  fadeIn?: number;
  tint?: number;
  flipX?: boolean;
}
export interface DrawOpt {
  w: number;
  h?: number;
  a?: number;
  rot?: number;
  depth?: number;
  add?: boolean;
  ground?: boolean;
  ox?: number;
  oy?: number;
  tint?: number;
  flip?: boolean;
}

export class TeStage {
  readonly pool: FxPool;
  readonly ink: Ink;
  readonly edge: Phaser.GameObjects.Graphics;
  readonly edgeHi: Phaser.GameObjects.Graphics;
  private last = -1;
  private shakeV = 0;
  clock = 0;
  constructor(
    readonly scene: Phaser.Scene,
    readonly hero: TeHero,
    readonly mine: boolean,
    cap = 140,
  ) {
    this.pool = new FxPool(scene, cap);
    this.ink = new Ink(scene, DEPTH.over, 120);
    this.edge = scene.add.graphics().setDepth(DEPTH.groundHi);
    this.edgeHi = scene.add.graphics().setDepth(DEPTH.over).setBlendMode(Phaser.BlendModes.ADD);
  }
  key(n: string) {
    return teKey(this.hero, n);
  }
  has(n: string) {
    return this.scene.textures.exists(this.key(n));
  }
  width(n: string) {
    const k = this.key(n);
    return this.scene.textures.exists(k) ? (this.scene.textures.get(k).getSourceImage() as { width: number }).width || 1 : 1;
  }
  height(n: string) {
    const k = this.key(n);
    return this.scene.textures.exists(k) ? (this.scene.textures.get(k).getSourceImage() as { height: number }).height || 1 : 1;
  }
  /** a timed sprite sized in world px; ground plates are squashed into the floor perspective */
  fx(n: string, x: number, y: number, o: SpawnOpt) {
    const k = this.key(n);
    if (!this.scene.textures.exists(k) || o.w <= 0) return;
    const W = this.width(n);
    this.pool.spawn({
      key: k,
      x,
      y,
      depth: o.depth ?? (o.ground ? DEPTH.ground : DEPTH.over),
      life: o.life,
      delay: o.delay,
      blend: o.add === false ? 'normal' : 'add',
      s0: o.w / W,
      s1: (o.w1 ?? o.w) / W,
      sy: o.sy ?? (o.ground ? ELL : 1),
      a0: o.a ?? 1,
      a1: o.a1 ?? 0,
      rot: o.rot ?? 0,
      spin: o.spin ?? 0,
      vx: o.vx ?? 0,
      vy: o.vy ?? 0,
      ay: o.ay ?? 0,
      ox: o.ox,
      oy: o.oy,
      fadeIn: o.fadeIn ?? 0.12,
      tint: o.tint,
      flipX: o.flipX,
    });
  }
  /** a per-frame sprite sized in world px (h defaults to the texture's aspect) */
  draw(n: string, x: number, y: number, o: DrawOpt) {
    const k = this.key(n);
    if (!this.scene.textures.exists(k) || o.w <= 0.5) return null;
    const W = this.width(n),
      H = this.height(n),
      sx = o.w / W,
      sy = (o.h !== undefined ? o.h / H : sx) * (o.ground && o.h === undefined ? ELL : 1);
    return this.ink.img(k, x, y, {
      sx: sx * (o.flip ? -1 : 1),
      sy,
      rot: o.rot ?? 0,
      a: o.a ?? 1,
      blend: o.add === false ? 'normal' : 'add',
      depth: o.depth ?? (o.ground ? DEPTH.ground : DEPTH.over),
      ox: o.ox,
      oy: o.oy,
      tint: o.tint,
    });
  }
  /** a per-frame band (tile texture) from (x, y) along `rot`, `len` long and `h` thick, scrolling */
  band(
    n: string,
    x: number,
    y: number,
    rot: number,
    len: number,
    h: number,
    scroll: number,
    o: { a?: number; depth?: number; add?: boolean; tint?: number } = {},
  ) {
    return this.ink.tile(this.key(n), x, y, len, h, scroll, {
      rot,
      a: o.a ?? 1,
      blend: o.add === false ? 'normal' : 'add',
      depth: o.depth ?? DEPTH.over,
      tint: o.tint,
    });
  }
  /** a crisp true-footprint ellipse (radius r on the ground at x, y) */
  ring(x: number, y: number, r: number, col: number, a: number, w = 2, hi = false) {
    if (a > 0.01 && r > 1) (hi ? this.edgeHi : this.edge).lineStyle(w, col, a).strokeEllipse(x, y, r * 2, r * 2 * ELL);
  }
  /** a crisp partial ring: the progression front of a committed footprint (0..1 of the circumference, from the aim angle) */
  arc(x: number, y: number, r: number, from: number, frac: number, col: number, a: number, w = 2.5, hi = true) {
    if (a <= 0.01 || frac <= 0) return;
    const g = hi ? this.edgeHi : this.edge,
      n = Math.max(6, Math.ceil(48 * frac));
    g.lineStyle(w, col, a).beginPath();
    for (let i = 0; i <= n; i++) {
      const t = from + frac * Math.PI * 2 * (i / n),
        px = x + Math.cos(t) * r,
        py = y + Math.sin(t) * r * ELL;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.strokePath();
  }
  /** a crisp lane outline (true half-width hw from a to b) */
  lane(x0: number, y0: number, x1: number, y1: number, hw: number, col: number, a: number, w = 2, fill = 0, fillCol = col) {
    if (a <= 0.01) return;
    const d = Math.hypot(x1 - x0, y1 - y0) || 1,
      nx = (-(y1 - y0) / d) * hw,
      ny = ((x1 - x0) / d) * hw * ELL * 1.6;
    if (fill > 0.005)
      this.edge.fillStyle(fillCol, fill).fillPoints(
        [
          { x: x0 + nx, y: y0 + ny },
          { x: x1 + nx, y: y1 + ny },
          { x: x1 - nx, y: y1 - ny },
          { x: x0 - nx, y: y0 - ny },
        ] as Phaser.Math.Vector2[],
        true,
      );
    this.edge
      .lineStyle(w, col, a)
      .beginPath()
      .moveTo(x0 + nx, y0 + ny)
      .lineTo(x1 + nx, y1 + ny)
      .moveTo(x0 - nx, y0 - ny)
      .lineTo(x1 - nx, y1 - ny)
      .strokePath();
  }
  shake(v: number, reduced: boolean) {
    if (this.mine && !reduced) this.shakeV = Math.max(this.shakeV, v);
  }
  takeShake() {
    const v = this.shakeV;
    this.shakeV = 0;
    return v;
  }
  /** new events since the last frame; on the first frame (join, resume, form swap) past events are skipped so nothing replays */
  events(s: GameState | { abilityEvents: AbilityEvent[] }): AbilityEvent[] {
    const evs = s.abilityEvents;
    if (this.last < 0) {
      this.last = evs.length ? evs[evs.length - 1].id : 0;
      return [];
    }
    const out: AbilityEvent[] = [];
    for (const e of evs)
      if (e.id > this.last) {
        this.last = e.id;
        out.push(e);
      }
    return out;
  }
  begin(dt: number) {
    this.clock += dt;
    this.ink.begin();
    this.edge.clear();
    this.edgeHi.clear();
  }
  end(dt: number) {
    this.ink.end();
    this.pool.update(dt);
  }
  /** hero shift, death, restart, reconnect: drop every live effect at once */
  clear() {
    this.pool.clear();
    this.ink.clear();
    this.edge.clear();
    this.edgeHi.clear();
    this.shakeV = 0;
  }
  resync() {
    this.last = -1;
  }
  get live() {
    return this.pool.count + this.ink.used;
  }
  destroy() {
    this.pool.destroy();
    this.ink.destroy();
    this.edge.destroy();
    this.edgeHi.destroy();
  }
}
