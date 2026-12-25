/** The perfect dodge and its counters, drawn in the active form's own P03 element set (Kai's dodge and counter bursts stay in kaiCombatFx.ts). It only reads the sim.
 *  Dodge: an afterimage where the hit would have landed, a slip streak and a ring. Armed counter (every hero): a ground ring that runs out with the window.
 *  Ren: a full-circle cleave. Sora: a star bloom behind the volley. Vex: a rift seam that cuts twice. Astra: a closing well, then its collapse. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import type { AbilityEvent } from '../../sim/abilityEvents';
import { COUNTER } from '../../content/counters';
import { PDODGE } from '../../sim/perfectDodge';
import { animFolder } from '../../characters/resolve';
import { FxPool } from './fxPool';
import { P03_FX_FORMS, p03FxKey } from './flightFx';
import { KX, ensureKaiTextures } from './kai/kaiTex';

const TONE: Record<string, { hot: number; mid: number }> = {
  kai: { hot: 0xb8ecff, mid: 0x3cb6f2 },
  'kai-f1': { hot: 0xffd46a, mid: 0xff8a1e },
  'kai-f2': { hot: 0xfff1a8, mid: 0xffcf3a },
  'kai-f3': { hot: 0xe6f0ff, mid: 0xa8ccff },
  ren: { hot: 0xffc15a, mid: 0xff5a1e },
  'ren-f1': { hot: 0xff9a7a, mid: 0xff2e2a },
  'ren-f2': { hot: 0xffc890, mid: 0xff9a3c },
  sora: { hot: 0xd6fffb, mid: 0x35e0dc },
  'sora-f1': { hot: 0xcfeeff, mid: 0x4db8ff },
  'sora-f2': { hot: 0xffe6f2, mid: 0xf0b4d8 },
  vex: { hot: 0xe6d4ff, mid: 0xa070ff },
  'vex-f1': { hot: 0xe0c4ff, mid: 0x9a55ff },
  'vex-f2': { hot: 0xffffff, mid: 0xb4bcc8 },
  astra: { hot: 0xffe9b0, mid: 0xe0a040 },
  'astra-f1': { hot: 0xdffcff, mid: 0x7fe3e0 },
  'astra-f2': { hot: 0xfff0b0, mid: 0xffc94a },
};
const GROUND = new Set(['crack', 'dust', 'debris', 'scorch']),
  SEAM_LIFE = 0.34;
interface Seam {
  x: number;
  y: number;
  ang: number;
  len: number;
  t: number;
  echo: boolean;
  hot: number;
  mid: number;
}

export class DodgeFx {
  private cur = -1;
  private readonly pool: FxPool;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly floor: Phaser.GameObjects.Graphics;
  private ghosts: { spr: Phaser.GameObjects.Sprite; life: number }[] = [];
  private seams: Seam[] = [];
  private lastX = 0;
  private lastY = 0;
  constructor(private readonly scene: Phaser.Scene) {
    ensureKaiTextures(scene);
    this.pool = new FxPool(scene, 60);
    this.g = scene.add.graphics().setDepth(10.75).setBlendMode(Phaser.BlendModes.ADD);
    this.floor = scene.add.graphics().setDepth(4.45).setBlendMode(Phaser.BlendModes.ADD);
  }
  private folder(s: GameState) {
    try {
      return animFolder(s.hero, s.player.form, 'rush');
    } catch {
      return s.hero;
    }
  }
  private put(f: string, n: string, o: Omit<Parameters<FxPool['spawn']>[0], 'key'>) {
    const k = p03FxKey(f, n);
    if (P03_FX_FORMS.has(f) && this.scene.textures.exists(k)) this.pool.spawn({ key: k, blend: GROUND.has(n) ? 'normal' : 'add', ...o });
  }

  private dodge(f: string, e: AbilityEvent, s: GameState, reduced: boolean, hero?: Phaser.GameObjects.Sprite) {
    const p = s.player,
      tone = TONE[f] ?? TONE.kai,
      vx = p.x - this.lastX,
      vy = p.y - this.lastY,
      ang = Math.hypot(vx, vy) > 0.5 ? Math.atan2(vy, vx) : Math.atan2(p.aimY, p.aimX);
    if (hero?.visible)
      for (let k = 1; k <= (reduced ? 1 : 3); k++) {
        const g = this.scene.add
          .sprite(hero.x - Math.cos(ang) * 22 * k, hero.y - Math.sin(ang) * 22 * k, hero.texture.key, hero.frame.name)
          .setOrigin(hero.originX, hero.originY)
          .setScale(hero.scaleX, hero.scaleY)
          .setFlipX(hero.flipX);
        g.setDepth(9.3 - k * 0.01)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(tone.mid)
          .setAlpha(0.7 / k);
        g.tintMode = Phaser.TintModes.MULTIPLY;
        this.ghosts.push({ spr: g, life: 0.4 / k + 0.1 });
      }
    this.pool.spawn({
      key: KX.rimM,
      x: e.x,
      y: e.y + 4,
      depth: 3.75,
      blend: 'add',
      tint: tone.hot,
      life: 0.5,
      s0: 0.12,
      s1: 170 / 124,
      a0: 0.95,
      a1: 0,
    });
    this.put(f, 'shock', { x: e.x, y: e.y + 6, depth: 4.4, life: 0.4, s0: 0.2, s1: 0.8, a0: 1, a1: 0 });
    this.put(f, 'wake', { x: e.x, y: e.y - 24, depth: 9.62, life: 0.3, rot: ang, ox: 0.85, s0: 0.55, s1: 0.75, sy: 0.6, a0: 0.95, a1: 0 });
    this.put(f, 'spark', { x: e.x, y: e.y - 34, depth: 11.7, life: 0.3, s0: 0.75, s1: 0.2, a0: 1, a1: 0 });
  }
  private counter(f: string, e: AbilityEvent, s: GameState, reduced: boolean) {
    const tone = TONE[f] ?? TONE.kai,
      tx = e.tx ?? e.x,
      ty = e.ty ?? e.y,
      ang = Math.atan2(ty - e.y, tx - e.x),
      after = e.kind === 'hero_counter_after',
      shake = (ms: number, k: number) => {
        if (!reduced) this.scene.cameras.main.shake(ms, k);
      };
    switch (s.hero) {
      case 'ren': {
        const R = COUNTER.ren.radius,
          n = reduced ? 4 : 8;
        this.put(f, 'shock', { x: e.x, y: e.y + 6, depth: 4.4, life: 0.42, s0: 0.35, s1: (R * 2.2) / 256, a0: 1, a1: 0 });
        this.put(f, 'crack', { x: e.x, y: e.y + 8, depth: 3.7, life: 0.9, s0: 0.75, s1: 0.8, sy: 0.75, a0: 0.9, a1: 0 });
        for (let i = 0; i < n; i++) {
          const a = ang + (i / n) * Math.PI * 2;
          this.put(f, 'trail', {
            x: e.x + Math.cos(a) * R * 0.62,
            y: e.y - 14 + Math.sin(a) * R * 0.5,
            vx: -Math.sin(a) * 220,
            vy: Math.cos(a) * 170,
            rot: a + Math.PI / 2,
            depth: 10.7,
            delay: i * 0.012,
            life: 0.26,
            s0: 0.5,
            s1: 0.75,
            sy: 0.9,
            a0: 1,
            a1: 0,
          });
        }
        shake(150, 0.0045);
        break;
      }
      case 'sora': {
        this.put(f, 'ring', { x: e.x, y: e.y + 6, depth: 4.4, life: 0.4, s0: 0.25, s1: 0.8, a0: 1, a1: 0 });
        this.put(f, 'launch', { x: e.x, y: e.y + 10, depth: 9.2, life: 0.34, s0: 0.3, s1: 0.5, oy: 0.92, a0: 0.8, a1: 0 });
        for (let i = 0; i < (reduced ? 3 : COUNTER.sora.stars); i++) {
          const a = ang + (i / (COUNTER.sora.stars - 1) - 0.5) * 2;
          this.put(f, 'spark', {
            x: e.x + Math.cos(a) * 26,
            y: e.y - 26 + Math.sin(a) * 22,
            vx: Math.cos(a) * 190,
            vy: Math.sin(a) * 160,
            depth: 10.8,
            life: 0.32,
            s0: 0.4,
            s1: 0.1,
            a0: 1,
            a1: 0,
          });
        }
        shake(90, 0.002);
        break;
      }
      case 'vex': {
        this.seams.push({ x: e.x, y: e.y - 14, ang, len: COUNTER.vex.len, t: 0, echo: after, hot: tone.hot, mid: tone.mid });
        this.put(f, 'spark', { x: after ? e.x : tx, y: (after ? e.y : ty) - 14, depth: 10.9, life: 0.26, s0: 0.7, s1: 0.2, a0: 1, a1: 0 });
        if (after) {
          this.put(f, 'shock', { x: (e.x + tx) / 2, y: (e.y + ty) / 2 + 4, depth: 4.4, life: 0.36, s0: 0.3, s1: 0.85, a0: 0.95, a1: 0 });
          shake(130, 0.0035);
        } else shake(70, 0.002);
        break;
      }
      case 'astra': {
        const C = COUNTER.astra;
        if (!after) {
          for (let i = 0, n = reduced ? 4 : 9; i < n; i++) {
            const a = (i / n) * Math.PI * 2,
              R = C.pull * 0.85,
              v = R / C.burstAt;
            this.put(f, 'trail', {
              x: tx + Math.cos(a) * R,
              y: ty - 8 + Math.sin(a) * R * 0.6,
              vx: -Math.cos(a) * v,
              vy: -Math.sin(a) * v * 0.6,
              rot: Math.atan2(-Math.sin(a) * 0.6, -Math.cos(a)),
              depth: 10.6,
              life: C.burstAt,
              s0: 0.5,
              s1: 0.22,
              a0: 0.5,
              a1: 1,
            });
          }
          for (let k = 0; k < (reduced ? 1 : 3); k++)
            this.put(f, 'ring', {
              x: tx,
              y: ty + 4,
              depth: 4.4,
              delay: k * 0.07,
              life: C.burstAt - k * 0.07,
              s0: (C.pull * 2) / 256,
              s1: 0.15,
              a0: 0.5,
              a1: 1,
            });
          break;
        }
        this.put(f, 'shock', { x: tx, y: ty + 6, depth: 4.4, life: 0.45, s0: 0.2, s1: (C.burst * 2.2) / 256, a0: 1, a1: 0 });
        this.put(f, 'crack', { x: tx, y: ty + 8, depth: 3.7, life: 0.9, s0: 0.7, s1: 0.75, sy: 0.75, a0: 0.9, a1: 0 });
        this.put(f, 'launch', { x: tx, y: ty + 10, depth: 10.7, life: 0.36, s0: 0.4, s1: 0.75, oy: 0.92, a0: 1, a1: 0 });
        shake(150, 0.0045);
        break;
      }
    }
  }
  private drawSeam(q: Seam) {
    const u = q.t / SEAM_LIFE,
      grow = Math.min(1, u / 0.22),
      w = (q.echo ? 15 : 11) * (1 - u) ** 1.4,
      c = Math.cos(q.ang),
      n = Math.sin(q.ang),
      L = q.len * grow,
      from = q.echo ? q.len - L : 0;
    const P = (k: number, v: number) => new Phaser.Math.Vector2(q.x + c * k - n * v, q.y + n * k + c * v),
      blade = (h: number) => [P(from, 0), P(from + L * 0.35, -h), P(from + L, 0), P(from + L * 0.65, h)];
    this.g
      .fillStyle(q.mid, 0.28 * (1 - u))
      .fillPoints(blade(w * 2.6), true)
      .fillStyle(q.mid, 0.6 * (1 - u))
      .fillPoints(blade(w * 1.4), true)
      .fillStyle(q.hot, 1 - u * u)
      .fillPoints(blade(w * 0.6), true);
  }
  update(s: GameState, dt: number, reduced: boolean, hero?: Phaser.GameObjects.Sprite) {
    const running = s.phase === 'running',
      step = running ? dt : 0,
      f = this.folder(s),
      p = s.player;
    if (this.cur < 0) this.cur = s.abilityEvents.reduce((m, e) => Math.max(m, e.id), 0);
    for (const e of s.abilityEvents) {
      if (e.id <= this.cur) continue;
      this.cur = e.id;
      if (!running) continue;
      if (e.kind === 'hero_dodge') this.dodge(f, e, s, reduced, hero);
      else if (e.kind === 'hero_counter' || e.kind === 'hero_counter_after') this.counter(f, e, s, reduced);
    }
    this.lastX = p.x;
    this.lastY = p.y;
    this.g.clear();
    this.floor.clear();
    const left = s.hx.pd?.counter ?? 0;
    if (running && left > 0) {
      const tone = TONE[f] ?? TONE.kai,
        k = left / PDODGE.counter,
        R = 34,
        N = 40,
        pulse = reduced ? 1 : 0.8 + 0.2 * Math.sin(s.time * 22);
      for (const [w, c, a] of [
        [9, tone.mid, 0.25],
        [3, tone.hot, 0.95],
      ] as const) {
        this.floor.lineStyle(w, c, a * pulse).beginPath();
        for (let i = 0; i <= N; i++) {
          const a0 = -Math.PI / 2 + (i / N - 0.5) * Math.PI * 2 * k,
            x = p.x + Math.cos(a0 + Math.PI) * R,
            y = p.y + 8 + Math.sin(a0 + Math.PI) * R * 0.5;
          if (i) this.floor.lineTo(x, y);
          else this.floor.moveTo(x, y);
        }
        this.floor.strokePath();
      }
    }
    for (let i = this.seams.length - 1; i >= 0; i--) {
      const q = this.seams[i];
      q.t += step;
      if (q.t >= SEAM_LIFE) this.seams.splice(i, 1);
      else this.drawSeam(q);
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const q = this.ghosts[i];
      q.life -= step;
      if (q.life <= 0) {
        q.spr.destroy();
        this.ghosts.splice(i, 1);
      } else q.spr.setAlpha(Math.min(q.spr.alpha, q.life * 2));
    }
    this.pool.update(step);
  }
  destroy() {
    for (const q of this.ghosts) q.spr.destroy();
    this.ghosts = [];
    this.seams = [];
    this.pool.destroy();
    this.g.destroy();
    this.floor.destroy();
  }
}
