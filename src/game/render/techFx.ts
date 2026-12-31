/** The Technique cards' pictures: a silver-blue set of its own, so a card's work never looks like one of the hero's abilities. It only reads the sim. */
import type Phaser from 'phaser';
import { TECH } from '../../content/techniques';
import type { AbilityEvent } from '../../sim/abilityEvents';
import type { GameState } from '../../sim/GameState';
import { FxPool } from './fxPool';
import { ensureKaiTextures, KX } from './kai/kaiTex';

const HOT = 0xeaf0ff,
  MID = 0x93abff,
  GOLD = 0xffe2a0,
  TEAL = 0x7ff0e2,
  RED = 0xff7a72;

export class TechFx {
  private cur = -1;
  private readonly pool: FxPool;
  private ring: { img: Phaser.GameObjects.Image; at: number } | null = null;
  constructor(private readonly scene: Phaser.Scene) {
    ensureKaiTextures(scene);
    this.pool = new FxPool(scene, 90);
  }
  private wave(x: number, y: number, radius: number, tint: number, life = 0.42, delay = 0) {
    const base = { x, y: y + 6, blend: 'add' as const, tint, life, delay, sy: 0.62, a1: 0 };
    this.pool.spawn({ key: KX.shock, ...base, depth: 4.4, s0: 0.1, s1: this.fit(KX.shock, radius), a0: 0.75 });
    this.pool.spawn({ key: KX.rimL, ...base, depth: 4.42, s0: 0.15, s1: this.fit(KX.rimL, radius), a0: 1 });
  }
  private fit(key: string, radius: number) {
    return (radius * 2) / Math.max(1, this.scene.textures.get(key).getSourceImage().width);
  }
  private sparks(x: number, y: number, tint: number, n: number, speed: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + n;
      this.pool.spawn({
        key: KX.spark,
        x: x + Math.cos(a) * 8,
        y: y + Math.sin(a) * 6,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed * 0.75,
        rot: a,
        depth: 11.2,
        blend: 'add',
        tint,
        life: 0.34,
        s0: 0.6,
        s1: 0.12,
        a0: 1,
        a1: 0,
      });
    }
  }
  private show(e: AbilityEvent, reduced: boolean) {
    const n = e.n ?? 0,
      { x, y } = e,
      body = y - 26,
      many = reduced ? 3 : 7;
    switch (e.kind) {
      case 'tech:cut': {
        const a = n / 100 + 0.5;
        for (const [tint, sx, sy] of [
          [MID, 1.25, 0.5],
          [HOT, 0.95, 0.24],
        ] as const)
          this.pool.spawn({
            key: KX.streak,
            x,
            y: body,
            rot: a,
            depth: 11.1,
            blend: 'add',
            tint,
            life: 0.24,
            s0: sx * 0.6,
            s1: sx,
            sy,
            a0: 1,
            a1: 0,
          });
        this.sparks(x, body, HOT, reduced ? 2 : 4, 190);
        break;
      }
      case 'tech:follow':
        this.pool.spawn({ key: KX.shock, x, y: body, depth: 11.05, blend: 'add', tint: GOLD, life: 0.3, s0: 0.2, s1: 0.62, a0: 1, a1: 0 });
        this.sparks(x, body, GOLD, many, 260);
        break;
      case 'tech:read':
        this.pool.spawn({
          key: KX.ticks,
          x,
          y: y + 4,
          depth: 4.5,
          blend: 'add',
          tint: HOT,
          life: 0.6,
          spin: -6,
          s0: 0.75,
          s1: 0.35,
          a0: 1,
          a1: 0,
        });
        this.wave(x, y, 90, MID, 0.4);
        break;
      case 'tech:finish':
        for (const a of [-0.9, 0.9])
          this.pool.spawn({
            key: KX.streak,
            x,
            y: body,
            rot: a,
            depth: 11.3,
            blend: 'add',
            tint: HOT,
            life: 0.3,
            s0: 0.5,
            s1: 1.15,
            sy: 0.32,
            a0: 1,
            a1: 0,
          });
        this.sparks(x, body, MID, many, 220);
        break;
      case 'tech:burst': {
        const k = 1 + (n - 1) * 0.14;
        this.pool.spawn({
          key: KX.glow,
          x,
          y: body + 12,
          depth: 10.6,
          blend: 'add',
          tint: n > 1 ? GOLD : MID,
          life: 0.28,
          s0: 0.3,
          s1: 1.1 * k,
          a0: 0.9,
          a1: 0,
        });
        this.pool.spawn({
          key: KX.spark,
          x,
          y: body + 8,
          depth: 11.2,
          blend: 'add',
          tint: HOT,
          life: 0.3,
          s0: 1.9 * k,
          s1: 0.4,
          spin: 3,
          a0: 1,
          a1: 0,
        });
        this.wave(x, y, TECH.chain.radius, n > 1 ? GOLD : MID, 0.36);
        this.sparks(x, body + 8, HOT, many, 240 * k);
        break;
      }
      case 'tech:graze':
        this.sparks(x, y, HOT, reduced ? 2 : 5, 170);
        this.pool.spawn({ key: KX.streak, x, y, depth: 11.1, blend: 'add', tint: MID, life: 0.2, s0: 0.4, s1: 0.7, sy: 0.3, a0: 1, a1: 0 });
        break;
      case 'tech:cadence':
        for (let i = 0; i < n; i++)
          this.pool.spawn({
            key: KX.rimM,
            x,
            y: y + 6,
            depth: 4.4,
            blend: 'add',
            tint: i === 3 ? GOLD : MID,
            life: 0.34,
            delay: i * 0.07,
            s0: 0.2,
            s1: 0.42 + i * 0.13,
            sy: 0.62,
            a0: 0.75,
            a1: 0,
          });
        break;
      case 'tech:breath':
        this.wave(x, y, n, HOT, 0.4);
        this.wave(x, y, n * 0.8, MID, 0.5, 0.06);
        this.pool.spawn({ key: KX.glow, x, y: y - 10, depth: 10.6, blend: 'add', tint: MID, life: 0.26, s0: 0.5, s1: 1.4, a0: 0.8, a1: 0 });
        this.sparks(x, y - 10, HOT, many + 2, 300);
        if (!reduced) this.scene.cameras.main.shake(110, 0.0026);
        break;
      case 'tech:breath_ready':
        this.pool.spawn({
          key: KX.rimM,
          x,
          y: y + 6,
          depth: 4.4,
          blend: 'add',
          tint: HOT,
          life: 0.3,
          s0: 0.75,
          s1: 0.36,
          sy: 0.62,
          a0: 0,
          a1: 1,
        });
        break;
      case 'tech:harvest':
        this.wave(x, y, n, TEAL, 0.5);
        this.wave(x, y, n * 0.72, HOT, 0.42, 0.05);
        for (let i = 0; i < (reduced ? 4 : 10); i++) {
          const a = (i / (reduced ? 4 : 10)) * Math.PI * 2;
          this.pool.spawn({
            key: KX.shard,
            x: x + Math.cos(a) * 24,
            y: y - 12 + Math.sin(a) * 16,
            vx: Math.cos(a) * 330,
            vy: Math.sin(a) * 210,
            rot: a + Math.PI / 2,
            depth: 10.9,
            blend: 'add',
            tint: TEAL,
            life: 0.42,
            s0: 0.9,
            s1: 0.35,
            a0: 1,
            a1: 0,
          });
        }
        break;
      case 'tech:clean':
        this.pool.spawn({
          key: KX.rimM,
          x,
          y: y + 6,
          depth: 4.4,
          blend: 'add',
          tint: HOT,
          life: 0.5,
          s0: 0.3,
          s1: 0.5 + n * 0.05,
          sy: 0.62,
          a0: 0.9,
          a1: 0,
        });
        this.sparks(x, body, HOT, Math.min(many, n + 1), 120);
        break;
      case 'tech:broken':
        this.sparks(x, body, RED, many, 210);
        break;
    }
  }
  update(s: GameState, dt: number, reduced: boolean) {
    const running = s.phase === 'running';
    if (this.cur < 0) this.cur = s.abilityEvents.reduce((m, e) => Math.max(m, e.id), 0);
    for (const e of s.abilityEvents) {
      if (e.id <= this.cur) continue;
      this.cur = e.id;
      if (running && e.kind.startsWith('tech:')) this.show(e, reduced);
    }
    this.breath(s, running, reduced);
    this.pool.update(running ? dt : 0);
  }
  /** a held breath closes in around the feet while the fighter stands still, and stays lit until it is spent */
  private breath(s: GameState, running: boolean, reduced: boolean) {
    const k = running && s.mods.heldBreath > 0 ? (s.hx.tc?.still ?? 0) / TECH.breath.secs : 0;
    if (k <= 0) {
      this.ring?.img.setVisible(false);
      return;
    }
    this.ring ??= { img: this.scene.add.image(0, 0, KX.rimM).setDepth(4.41).setBlendMode('ADD'), at: 0 };
    const full = k >= 1,
      size = this.fit(KX.rimM, full ? 40 : 74 - 34 * k) * (full && !reduced ? 1 + 0.05 * Math.sin(s.time * 9) : 1);
    this.ring.img
      .setVisible(true)
      .setPosition(s.player.x, s.player.y + 8)
      .setScale(size, size * 0.6)
      .setTint(full ? HOT : MID)
      .setAlpha(full ? 0.95 : 0.25 + 0.45 * k);
  }
  destroy() {
    this.pool.destroy();
    this.ring?.img.destroy();
    this.ring = null;
  }
}
