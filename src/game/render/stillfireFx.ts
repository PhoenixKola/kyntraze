import { ApexEvents } from './stillfire/ApexEvents';
import { ApexBeams } from './stillfire/ApexBeams';
import { rnd, ST } from './stillfire/shared';
import { clamp01, smooth } from '../../core/Math';
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import type { HandAnchor } from '../../assets/kaiAnimation';
import type { Facing } from '../../assets/kaiTiming';
import { FxPool } from './fxPool';
import { Ink } from './kai/ink';
import { KX, ensureKaiTextures } from './kai/kaiTex';
import { reversalSense } from './kai/projection';
import { drawRim } from './kai/projView';
import { filaments, hash } from './kai/kaiDraw';
import { transKey } from './kai/transcendKai';

/** B13 Stillfire Apex art (ImageGen, art/characters/kai/form-iii/fx-scripts); the manifest lists what exists and anything missing is skipped. Pass B keeps only the hover shadow and the reveal rocks from it. */
export const F3_FX_MANIFEST_KEY = 'f3fx-manifest';
export const F3_FX_MANIFEST_URL = '/art/fx/kai-form3/manifest.json';
export const f3fxKey = (n: string) => `f3fx-${n}`;
/** Pass B: the only kai-form3 sprites ApexFx still draws (the rest of the set stays on disk, no longer loaded) */
export const F3_FX_USED: ReadonlySet<string> = new Set(['shadow_soft', 'rock_a', 'rock_b', 'rock_c']);
export const f3fxUrl = (n: string) => `/art/fx/kai-form3/${n}.png`;
const ROCK = 0xc4ccd8;
const pick = <T>(a: readonly T[]) => a[(rnd() * a.length) | 0];

export interface ApexCtx {
  dt: number;
  state: GameState;
  hero: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  facing: Facing;
  reduced: boolean;
  crowded: boolean;
  /** Form III art is on screen (visual form f3, alive), the Kai sprite moved this frame, the dash is running, and the on-screen fist anchor of the current frame (Beam / Sphere clips). */
  f3: boolean;
  moving: boolean;
  speed: number;
  dashing: boolean;
  hand: HandAnchor | null;
  events: readonly string[];
}
interface Ghost {
  spr: Phaser.GameObjects.Sprite;
  age: number;
  life: number;
  a0: number;
}
/** One Silver Rift beam (main release or a chain follow-up): sim origin, direction, the real ray length and half width, how long the sim keeps it firing. */
export interface Beam {
  id: number;
  cast: number;
  chain: boolean;
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  len: number;
  hw: number;
  age: number;
  fire: number;
  close: number;
  hop: number;
}

/** Stillfire Apex, "absolute precision": a dark void veil behind Kai and a thin front corona instead of a pale cloud, Silver Rift as a sliced seam of space with truthful hops, Instinct Reversal as asymmetric crescent cuts on the real strikes.
 *  One owner per Apex event (KaiKitFx no longer draws rift / reversal pops). Pure render state driven by dt; it reads the sim and never writes it. No full-screen flash. */
export class ApexFx {
  readonly events = new ApexEvents(this);
  readonly rays = new ApexBeams(this);
  private readonly pool: FxPool;
  private readonly back: Ink;
  readonly front: Ink;
  readonly floor: Ink;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly cool: Phaser.GameObjects.Rectangle;
  private readonly shadow: Phaser.GameObjects.Image | null;
  private ghosts: Ghost[] = [];
  private ghostFree: Phaser.GameObjects.Sprite[] = [];
  beams: Beam[] = [];
  clock = 0;
  private level = 0;
  private lastEvent = 0;
  private zoomMul = 1;
  hitstop = 0;
  dimA = 0;
  private coolA = 0;
  private dirX = 0;
  private dirY = 0;
  private moteClock = 0;
  private rockClock = 1;
  private dashWas = false;
  tierSeen = 0;
  snap = 0;
  prevX = NaN;
  prevY = NaN;
  sense = 0;
  constructor(readonly scene: Phaser.Scene) {
    ensureKaiTextures(scene);
    this.pool = new FxPool(scene, 150);
    this.back = new Ink(scene, 9.55, 24);
    this.front = new Ink(scene, 10.95, 90);
    this.floor = new Ink(scene, 3.45, 60);
    this.dim = scene.add
      .rectangle(0, 0, 4000, 3000, 0x070a12, 1)
      .setScrollFactor(0)
      .setDepth(8.9)
      .setAlpha(0)
      .setVisible(false)
      .setOrigin(0.5);
    this.cool = scene.add
      .rectangle(0, 0, 4000, 3000, 0x93a3b8, 1)
      .setScrollFactor(0)
      .setDepth(8.95)
      .setAlpha(0)
      .setVisible(false)
      .setOrigin(0.5);
    this.shadow = this.has('shadow_soft') ? scene.add.image(0, 0, f3fxKey('shadow_soft')).setDepth(3.8).setVisible(false) : null;
  }
  private has(n: string) {
    return this.scene.textures.exists(f3fxKey(n));
  }
  /** Camera factor of the reveal and a pending visual hit-stop (ms, skipped sim ticks). */
  cameraZoom() {
    return this.zoomMul;
  }
  takeHitstop() {
    const h = this.hitstop;
    this.hitstop = 0;
    return h;
  }
  get flashing() {
    return false;
  }
  /** 1 normally; the dash briefly vanishes Kai (the afterimage stays behind). */
  heroAlphaMul = 1;

  fx(
    key: string,
    x: number,
    y: number,
    o: {
      depth?: number;
      life: number;
      blend?: 'add' | 'normal';
      tint?: number;
      vx?: number;
      vy?: number;
      ay?: number;
      s0?: number;
      s1?: number;
      a0?: number;
      a1?: number;
      rot?: number;
      spin?: number;
      delay?: number;
      ox?: number;
      oy?: number;
      sy?: number;
      fadeIn?: number;
    },
  ) {
    this.pool.spawn({ key, x, y, depth: o.depth ?? 11, blend: o.blend ?? 'add', tint: o.tint ?? ST.hot, ...o });
  }
  /** a thin floor rim at a true radius (rimM is 124 px) */
  rim(x: number, y: number, r0: number, r1: number, life: number, tint = ST.hot, a = 0.8, depth = 3.7, delay = 0) {
    this.fx(KX.rimM, x, y, { depth, life, tint, s0: r0 / 124, s1: r1 / 124, a0: a, a1: 0, delay });
  }
  /** a sprite copy of Kai's current frame left behind: silver (add) or a negative silhouette (ink, normal blend) */
  ghost(hero: Phaser.GameObjects.Sprite, life: number, a: number, x: number, y: number, negative = false) {
    if (this.ghosts.length >= 6) return;
    const spr = (
      this.ghostFree.pop()?.setTexture(hero.texture.key, hero.frame.name).setPosition(x, y).setVisible(true) ??
      this.scene.add.sprite(x, y, hero.texture.key, hero.frame.name)
    )
      .setOrigin(hero.originX, hero.originY)
      .setScale(hero.scaleX, hero.scaleY)
      .setFlipX(hero.flipX)
      .setDepth(9.4)
      .setBlendMode(negative ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD)
      .setTint(negative ? ST.shadow : ST.deep)
      .setAlpha(negative ? a : a * 0.7); // silver afterimages stay a cool translucent blue, never a solid white figure
    spr.setTintMode(Phaser.TintModes.FILL);
    this.ghosts.push({ spr, age: 0, life, a0: a });
  }
  floatRocks(x: number, y: number, n: number, spread: number, life = 1.6) {
    for (let i = 0; i < n; i++) {
      const k = pick(['rock_a', 'rock_b', 'rock_c']);
      if (!this.has(k)) return;
      this.pool.spawn({
        key: f3fxKey(k),
        x: x + (rnd() - 0.5) * spread,
        y: y + (rnd() - 0.5) * 8,
        depth: pick([4.3, 11.5]),
        life: life * (0.7 + rnd() * 0.6),
        blend: 'normal',
        tint: ROCK,
        vy: -(14 + rnd() * 26),
        vx: (rnd() - 0.5) * 14,
        s0: 0.55,
        s1: 0.5,
        a0: 1,
        a1: 0,
        spin: (rnd() - 0.5) * 2.2,
        rot: rnd() * 6,
        fadeIn: 0.15,
      });
    }
  }

  update(c: ApexCtx) {
    const { dt, state: s, hero } = c;
    const cin = s.cinema && s.cinema.to === 3 ? s.cinema : null;
    if (dt > 0) this.clock += dt;
    const k = hero.scaleX / 0.5,
      bodyY = c.y - 40 * k,
      offY = c.y - s.player.y;
    const reduced = c.reduced;
    this.back.begin();
    this.front.begin();
    this.floor.begin();
    for (const ev of s.abilityEvents) {
      if (ev.id <= this.lastEvent) continue;
      this.lastEvent = ev.id;
      this.events.onEvent(ev, c, k, bodyY, offY);
    }
    this.prevX = c.x;
    this.prevY = c.y;
    // ---- cinematic (the run is frozen; this is purely presentation): a local dim, a cool cast and a slow push-in; the omen draws light inward
    let dimT = 0,
      coolT = 0,
      zoomT = 1;
    if (cin) {
      const t = cin.t,
        tailT = Math.max(0, cin.dur - t);
      const peakDim = cin.first ? 0.42 : 0.22,
        peakCool = cin.first ? 0.08 : 0.04,
        peakZoom = cin.first ? 1.42 : 1.12;
      const k2 = Math.min(smooth(t / (cin.first ? 0.7 : 0.3)), smooth(tailT / (cin.first ? 0.8 : 0.35)));
      dimT = reduced ? peakDim * 0.5 * k2 : peakDim * k2;
      coolT = reduced ? 0 : peakCool * k2;
      zoomT = reduced ? 1 : 1 + (peakZoom - 1) * smooth(t / (cin.first ? 1.6 : 0.5)) * smooth(tailT / (cin.first ? 0.8 : 0.35));
      if (cin.first && !cin.committed && t > 0.5 && this.moteClock <= 0) {
        this.moteClock = 0.05 * (reduced ? 2 : 1);
        for (let i = 0; i < 2; i++) {
          const a = rnd() * 6.283,
            r = 70 + rnd() * 50;
          this.fx(KX.spark, c.x + Math.cos(a) * r * k, bodyY + Math.sin(a) * r * k * 0.7, {
            life: 0.55,
            tint: ST.hot,
            vx: -Math.cos(a) * r * 1.8,
            vy: -Math.sin(a) * r * 1.3,
            s0: 0.5,
            s1: 0.12,
            a0: 0.9,
            a1: 0,
          });
        }
      }
      if (cin.t > 1.1 && !cin.committed && this.rockClock <= 0) {
        this.rockClock = 0.16;
        this.floatRocks(c.x, c.y, 1, 46 * k, 1.8);
      }
      if (!cin.committed) {
        const u = clamp01(cin.t / Math.max(0.2, cin.commitAt));
        this.back.size(KX.glow, c.x, bodyY, 90 * k, 140 * k, { tint: ST.shadow, a: 0.5 * u, blend: 'normal' });
        filaments(this.front, c.x, bodyY, 90 * k, reduced ? 3 : 8, this.clock, ST.mid, 0.7 * u, 10.95, 1.2, 1.2);
      }
      if (!cin.committed) {
        // Pass D5, The Absolute Stillness: thin light converges into a dark vertical fracture seam through the body; silver fragments hang still around him (first reveal)
        const u = clamp01(cin.t / Math.max(0.2, cin.commitAt)),
          su = cin.first ? smooth(u) : clamp01(1 - (cin.commitAt - cin.t) / 0.3),
          H = 200 * k,
          seam = this.scene.textures.exists(transKey('seam')) ? transKey('seam') : KX.seam;
        if (su > 0.01) {
          this.back.size(seam, c.x, bodyY - 6 * k, H * (0.35 + 0.65 * su), (10 + 12 * su) * k, {
            rot: -Math.PI / 2,
            blend: 'normal',
            a: 0.9 * su,
          });
          this.back.size(KX.edge, c.x, bodyY - 6 * k, H * (0.3 + 0.6 * su), 2.5 * k, { rot: -Math.PI / 2, tint: ST.core, a: 0.55 * su });
        }
        if (cin.first && !reduced)
          for (let j = 0; j < 9; j++) {
            const a = (j / 9) * 6.283 + 0.25 * Math.sin(this.clock * 0.35 + j),
              r = (58 + 14 * hash(j + 3)) * k,
              fx = c.x + Math.cos(a) * r,
              fy = bodyY + Math.sin(a) * r * 0.55 - 4 * Math.sin(this.clock * 0.8 + j) * k;
            (Math.sin(a) > 0 ? this.front : this.back).img(KX.shard, fx, fy, {
              blend: 'normal',
              tint: 0xdfe8ff,
              sx: (0.22 + 0.08 * hash(j)) * k,
              rot: a + this.clock * 0.15,
              a: 0.85 * smooth(u * 1.4),
            });
          }
      }
    }
    this.moteClock -= dt;
    this.rockClock -= dt;
    if (!cin && !reduced && s.cast?.kind === 'reversal') coolT = Math.max(coolT, 0.07);
    this.dimA += ((dimT || (this.dimA > 0.26 ? this.dimA : 0)) - this.dimA) * Math.min(1, dt * 7);
    if (!cin && this.dimA < 0.26) this.dimA += (0 - this.dimA) * Math.min(1, dt * 7);
    this.coolA += (coolT - this.coolA) * Math.min(1, dt * 6);
    this.zoomMul += (zoomT - this.zoomMul) * Math.min(1, dt * (cin ? 9 : 5));
    if (Math.abs(this.zoomMul - 1) < 0.0005 && !cin) this.zoomMul = 1;
    this.dim.setVisible(this.dimA > 0.01).setAlpha(this.dimA);
    this.cool.setVisible(this.coolA > 0.01).setAlpha(this.coolA);

    // ---- hover shadow (collision stays on the ground; the sprite art is lifted)
    const show = c.f3 || !!cin;
    if (this.shadow) {
      const lift = cin ? smooth((cin.t - cin.commitAt * 0.35) / Math.max(0.2, cin.commitAt * 0.65)) : 1;
      this.shadow
        .setVisible(show)
        .setPosition(Math.round(c.x), Math.round(c.y + 2))
        .setScale((0.62 - 0.12 * lift + 0.015 * Math.sin(this.clock * 1.6)) * k, (0.3 - 0.05 * lift) * k)
        .setAlpha(0.42 + 0.18 * (1 - lift) + 0.04 * this.level);
    }
    // ---- aura level: idle < glide < charge < release < dash; fast attack, slow decay
    const cast = s.cast,
      charging = cast?.kind === 'rift' && !cast.released,
      releasing = (cast?.kind === 'rift' && !!cast.released) || cast?.kind === 'reversal';
    const target = !show
      ? 0
      : c.dashing
        ? 1
        : charging
          ? 0.55 + 0.45 * clamp01((cast?.t ?? 0) / 1.5)
          : releasing
            ? 0.85
            : c.moving
              ? 0.42 + 0.22 * clamp01(c.speed / 300)
              : 0.26;
    this.level += (target - this.level) * Math.min(1, dt * (target > this.level ? 8 : 2.2));
    const dxi = s.player.vx,
      dyi = s.player.vy,
      sp = Math.hypot(dxi, dyi);
    if (sp > 20) {
      const tx = dxi / sp,
        ty = dyi / sp;
      this.dirX += (tx - this.dirX) * Math.min(1, dt * 9);
      this.dirY += (ty - this.dirY) * Math.min(1, dt * 9);
    } else {
      this.dirX *= 1 - Math.min(1, dt * 6);
      this.dirY *= 1 - Math.min(1, dt * 6);
    }
    // ---- dash: the body vanishes for a beat, a faint silver afterimage stays at the departure point
    if (c.dashing && !this.dashWas && c.f3) {
      this.ghost(hero, 0.45, 0.5, c.x, c.y);
      this.rim(c.x, c.y, 14, 44, 0.35, ST.mid, 0.6);
    }
    if (!c.dashing && this.dashWas && c.f3) this.rim(c.x, c.y, 46, 18, 0.4, ST.hot, 0.55);
    this.dashWas = c.dashing;
    this.heroAlphaMul = c.dashing && c.f3 ? 0.22 : 1;

    // ---- Silver Rift charge: a black-silver slit in the palm, two platinum crescents circling it, threads converging; the exact tiered lane on the floor
    this.snap = Math.max(0, this.snap - dt * 5);
    if (charging && cast) this.rays.riftCharge(s, cast, c, k, offY, reduced);
    else if (!charging) this.tierSeen = 0;
    // ---- Instinct Reversal: while the chain runs, the real reach as a restrained rim and a small cue on each foe it can still strike
    if (cast?.kind === 'reversal' && !cast.released && this.sense > 0) {
      const v = reversalSense(s);
      drawRim(this.floor, v, ST, 0.32, this.clock, 3.45, false);
      for (const t of v.targets.slice(0, 6)) this.floor.size(KX.rimS, t.x, t.y, (t.r + 8) * 2, (t.r + 8) * 2, { tint: ST.hot, a: 0.45 });
    }
    // ---- Silver Rift beams
    for (let i = this.beams.length - 1; i >= 0; i--) if (!this.rays.drawBeam(this.beams[i], c, dt, offY, reduced)) this.beams.splice(i, 1);
    // ---- ghosts
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.age += dt;
      if (g.age >= g.life) {
        g.spr.setVisible(false);
        this.ghostFree.push(g.spr);
        this.ghosts.splice(i, 1);
        continue;
      }
      g.spr.setAlpha(g.a0 * (1 - g.age / g.life) ** 1.4);
    }
    this.pool.update(dt);
    this.back.end();
    this.front.end();
    this.floor.end();
  }
  clear() {
    this.pool.clear();
    for (const g of this.ghosts) {
      g.spr.setVisible(false);
      this.ghostFree.push(g.spr);
    }
    this.ghosts = [];
    this.beams = [];
    this.back.clear();
    this.front.clear();
    this.floor.clear();
    this.dim.setVisible(false);
    this.cool.setVisible(false);
    this.zoomMul = 1;
    this.dimA = 0;
    this.coolA = 0;
    this.shadow?.setVisible(false);
  }
  destroy() {
    this.clear();
    this.pool.destroy();
    this.back.destroy();
    this.front.destroy();
    this.floor.destroy();
    this.dim.destroy();
    this.cool.destroy();
    this.shadow?.destroy();
    this.ghostFree.forEach(g => g.destroy());
    this.ghostFree = [];
  }
}
