import Phaser from 'phaser';
import type { Cast, GameState } from '../../sim/GameState';
import { CHAIN, STRIKES } from '../../content/kaiKit';
import { beamOrigin } from '../../sim/AbilitySystem';
import { riftFireTime } from '../../sim/ApexSystem';
import type { Facing, HandAnchor } from '../../assets/kaiAnimation';
import { FxPool } from './fxPool';
import { Ink } from './kai/ink';
import { KX, ensureKaiTextures } from './kai/kaiTex';
import { kaiStyle } from './kai/kaiStyle';
import { reversalSense, riftLane } from './kai/projection';
import { drawLane, drawNode, drawRim } from './kai/projView';
import { bolt, filaments, hash } from './kai/kaiDraw';
import { transKey } from './kai/transcendKai';

/** B13 Stillfire Apex art (ImageGen, art/characters/kai/form-iii/fx-scripts); the manifest lists what exists and anything missing is skipped. Pass B keeps only the hover shadow and the reveal rocks from it. */
export const F3_FX_MANIFEST_KEY = 'f3fx-manifest';
export const F3_FX_MANIFEST_URL = '/art/fx/kai-form3/manifest.json';
export const f3fxKey = (n: string) => `f3fx-${n}`;
/** Pass B: the only kai-form3 sprites ApexFx still draws (the rest of the set stays on disk, no longer loaded) */
export const F3_FX_USED: ReadonlySet<string> = new Set(['shadow_soft', 'rock_a', 'rock_b', 'rock_c']);
export const f3fxUrl = (n: string) => `/art/fx/kai-form3/${n}.png`;

const ST = kaiStyle(3),
  ROCK = 0xc4ccd8;
const rnd = Math.random;
const pick = <T>(a: readonly T[]) => a[(rnd() * a.length) | 0];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (u: number) => {
  u = clamp01(u);
  return u * u * (3 - 2 * u);
};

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
interface Beam {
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
  private readonly pool: FxPool;
  private readonly back: Ink;
  private readonly front: Ink;
  private readonly floor: Ink;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly cool: Phaser.GameObjects.Rectangle;
  private readonly shadow: Phaser.GameObjects.Image | null;
  private ghosts: Ghost[] = [];
  private ghostFree: Phaser.GameObjects.Sprite[] = [];
  private beams: Beam[] = [];
  private clock = 0;
  private level = 0;
  private lastEvent = 0;
  private zoomMul = 1;
  private hitstop = 0;
  private dimA = 0;
  private coolA = 0;
  private dirX = 0;
  private dirY = 0;
  private moteClock = 0;
  private rockClock = 1;
  private dashWas = false;
  private tierSeen = 0;
  private snap = 0;
  private prevX = NaN;
  private prevY = NaN;
  private sense = 0;
  constructor(private readonly scene: Phaser.Scene) {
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

  private fx(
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
  private rim(x: number, y: number, r0: number, r1: number, life: number, tint = ST.hot, a = 0.8, depth = 3.7, delay = 0) {
    this.fx(KX.rimM, x, y, { depth, life, tint, s0: r0 / 124, s1: r1 / 124, a0: a, a1: 0, delay });
  }
  /** a sprite copy of Kai's current frame left behind: silver (add) or a negative silhouette (ink, normal blend) */
  private ghost(hero: Phaser.GameObjects.Sprite, life: number, a: number, x: number, y: number, negative = false) {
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
  /** a cut across a point: dark leading edge, bright silver tip, mirrored by beat parity (never a random rotation, never an X) */
  private cut(x: number, y: number, ang: number, size: number, beat: number, life = 0.26) {
    const flip = beat % 2 ? 1 : -1,
      rot = ang + flip * 0.42,
      s = size / 128;
    this.fx(KX.crescent, x - Math.cos(ang) * 4, y - Math.sin(ang) * 4, {
      depth: 11.25,
      life: life * 1.2,
      blend: 'normal',
      tint: ST.shadow,
      rot,
      s0: s * 0.9,
      s1: s * 1.12,
      sy: flip * 1.15,
      a0: 0.75,
      a1: 0,
    });
    this.fx(KX.crescent, x, y, { depth: 11.3, life, tint: ST.hot, rot, s0: s * 0.8, s1: s * 1.1, sy: flip, a0: 1, a1: 0 });
    this.fx(KX.crescent, x, y, {
      depth: 11.32,
      life: life * 0.6,
      tint: ST.core,
      rot,
      s0: s * 0.7,
      s1: s * 0.95,
      sy: flip * 0.55,
      a0: 1,
      a1: 0,
    });
  }
  private floatRocks(x: number, y: number, n: number, spread: number, life = 1.6) {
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

  private onEvent(ev: GameState['abilityEvents'][number], c: ApexCtx, k: number, bodyY: number, offY: number) {
    const s = c.state,
      reduced = c.reduced,
      hero = c.hero,
      n = ev.n ?? 0;
    switch (ev.kind) {
      case 'form3_start':
        this.tierSeen = 0;
        break;
      case 'form3_commit': {
        // a cold pulse passes around the body and a traveling edge runs up the silhouette; the sprite is never painted white
        this.rim(ev.x, c.y, 20, 110, 0.8, ST.mid, 0.32); // the camera is pushed in here: a faint pulse, not a hard white hoop
        {
          // the Apex signature: a void slit tears open behind Kai (ink edge, silver seam), mirrored cuts flank him, a short lens at the chest
          const H = 210 * k,
            v = -Math.PI / 2;
          this.fx(KX.seam, ev.x, c.y + 4, {
            depth: 9.5,
            life: 0.75,
            blend: 'normal',
            tint: ST.shadow,
            rot: v,
            ox: 0,
            s0: (H * 0.3) / 128,
            s1: H / 128,
            sy: 3.2,
            a0: 0.85,
            a1: 0,
          });
          this.fx(KX.seam, ev.x, c.y + 4, {
            depth: 9.52,
            life: 0.6,
            tint: ST.mid,
            rot: v,
            ox: 0,
            s0: (H * 0.3) / 128,
            s1: H / 128,
            sy: 1.4,
            a0: 0.9,
            a1: 0,
          });
          this.fx(KX.seam, ev.x, c.y + 4, {
            depth: 9.54,
            life: 0.45,
            tint: ST.core,
            rot: v,
            ox: 0,
            s0: (H * 0.3) / 128,
            s1: (H * 0.95) / 128,
            sy: 0.45,
            a0: 1,
            a1: 0,
          });
          this.cut(ev.x - 34 * k, bodyY, -Math.PI / 2 - 0.25, 120 * k, 0, 0.42);
          this.cut(ev.x + 34 * k, bodyY, -Math.PI / 2 + 0.25, 120 * k, 1, 0.42);
          this.fx(KX.lens, ev.x, bodyY - 6 * k, {
            depth: 11.4,
            life: 0.22,
            tint: ST.core,
            s0: 0.05,
            s1: 0.32 * k,
            sy: 0.5,
            a0: 0.9,
            a1: 0,
          });
          this.fx(KX.glow, ev.x, bodyY, {
            depth: 9.45,
            life: 0.9,
            blend: 'normal',
            tint: ST.shadow,
            s0: 1.6 * k,
            s1: 2.4 * k,
            sy: 1.4,
            a0: 0.45,
            a1: 0,
          });
          if (!reduced) this.floatRocks(ev.x, c.y, 5, 90 * k, 2);
        }
        this.fx(KX.seam, ev.x, c.y, {
          depth: 10.9,
          life: 0.5,
          tint: ST.core,
          rot: -Math.PI / 2,
          ox: 0,
          s0: 0.1,
          s1: (90 * k) / 128,
          sy: 0.5,
          a0: 1,
          a1: 0,
        });
        for (let i = 0; i < (reduced ? 4 : 10); i++)
          this.fx(KX.spark, ev.x + (rnd() - 0.5) * 40 * k, bodyY + (rnd() - 0.5) * 60 * k, {
            life: 0.9,
            tint: ST.core,
            vx: (rnd() - 0.5) * 70,
            vy: -20 - rnd() * 50,
            s0: 0.5,
            s1: 0.1,
            a0: 1,
            a1: 0,
          });
        break;
      }
      case 'form3_break':
        {
          const seam = this.scene.textures.exists(transKey('seam')) ? transKey('seam') : KX.seam;
          for (const sg of [-1, 1]) {
            this.fx(seam, ev.x, bodyY - 6 * k, {
              depth: 9.4,
              life: 0.7,
              blend: 'normal',
              rot: -Math.PI / 2,
              vx: sg * 70 * k,
              s0: (200 * k) / 512,
              s1: (230 * k) / 512,
              sy: 0.9,
              a0: 0.9,
              a1: 0,
            });
            this.fx(KX.edge, ev.x, bodyY - 6 * k, {
              depth: 9.42,
              life: 0.45,
              tint: ST.core,
              rot: -Math.PI / 2,
              vx: sg * 110 * k,
              s0: (180 * k) / 128,
              s1: (220 * k) / 128,
              sy: 0.5,
              a0: 0.9,
              a1: 0,
            });
          }
        } // Pass D5: the space split parts and displaces the light
        this.rim(ev.x, c.y, 30, 220, 1.0, ST.deep, 0.3);
        this.fx(KX.fracture, ev.x, c.y, { depth: 3.3, life: 1.6, blend: 'normal', tint: ST.shadow, s0: 1.2, s1: 1.3, a0: 0.5, a1: 0 });
        this.floatRocks(ev.x, c.y, reduced ? 3 : 8, 120, 2.4);
        if (!reduced) this.scene.cameras.main.shake(90, 0.0012);
        break;
      case 'rift_fire': {
        const cast = s.cast;
        if (!cast || cast.kind !== 'rift') break;
        const chain = n >= 3,
          tier = chain ? n - 3 : n,
          l = riftLane(s, cast),
          o = beamOrigin(s, cast);
        const fire = chain ? CHAIN.pulses * CHAIN.pulseEvery + 0.06 : riftFireTime(s, tier);
        for (const b of this.beams) b.close = Math.min(b.close, b.age); // the previous beam decays as the new one fires
        this.beams.push({
          id: ev.id,
          cast: cast.id,
          chain,
          ox: o.x,
          oy: o.y,
          dx: cast.dirX,
          dy: cast.dirY,
          len: cast.len,
          hw: l.hw * (chain ? 0.9 : 1),
          age: 0,
          fire,
          close: fire,
          hop: cast.chain?.hop ?? 0,
        });
        if (this.beams.length > 3) this.beams.shift();
        const h = c.hand?.m ?? { x: o.x, y: o.y + offY },
          ang = Math.atan2(cast.dirY, cast.dirX);
        this.fx(KX.lens, h.x, h.y, { depth: 11.4, life: 0.14, tint: ST.core, rot: ang, s0: 0.04, s1: 0.14, sy: 2.6, a0: 0.9, a1: 0 }); // the rift opens edge-on from the palm
        this.fx(KX.glow, h.x, h.y, { depth: 11.35, life: 0.16, tint: ST.hot, s0: 0.2, s1: 0.5 + 0.1 * tier, a0: 0.9, a1: 0 });
        break;
      }
      case 'rift_pulse': {
        // only a real hit gets a split at the end point; the first pulse of a beam is the strongest
        if (n <= 0) break;
        const b = this.beams[this.beams.length - 1];
        const ang = b ? Math.atan2(b.dy, b.dx) : 0,
          nx = -Math.sin(ang),
          ny = Math.cos(ang),
          first = !!b && b.age < 0.07;
        if (!first && rnd() < 0.5) break;
        this.fx(KX.glow, ev.x, ev.y - 16, { depth: 11.3, life: 0.14, tint: ST.core, s0: 0.15, s1: first ? 0.6 : 0.35, a0: 0.9, a1: 0 });
        if (!reduced)
          for (const sg of [1, -1])
            this.fx(KX.shard, ev.x, ev.y - 16, {
              depth: 11.3,
              life: 0.22,
              tint: ST.hot,
              rot: Math.atan2(ny * sg, nx * sg) + 0.3 * sg,
              ox: 0,
              s0: 0.6,
              s1: first ? 1.4 : 0.9,
              a0: 1,
              a1: 0,
            });
        break;
      }
      case 'rift_hop': {
        // source: a negative silhouette collapses along the direction; a thin incision toward the real destination (chain.dests[hop]); arrival: a split-ring folds inward
        const cast = s.cast,
          d = cast?.kind === 'rift' ? cast.chain?.dests[n] : undefined;
        if (!d) break;
        const sx = ev.x,
          sy = ev.y + offY,
          dx = d.x,
          dy = d.y + offY,
          L = Math.hypot(dx - sx, dy - sy),
          a = Math.atan2(dy - sy, dx - sx);
        this.ghost(hero, 0.32, 0.55, sx, sy, true);
        this.fx(KX.seam, sx, sy - 30 * k, {
          depth: 10.1,
          life: 0.3,
          blend: 'normal',
          tint: ST.shadow,
          rot: a,
          ox: 0,
          s0: L / 128,
          s1: L / 128,
          sy: 0.45,
          a0: 0.7,
          a1: 0,
        });
        this.fx(KX.seam, sx, sy - 30 * k, {
          depth: 10.15,
          life: 0.18,
          tint: ST.hot,
          rot: a,
          ox: 0,
          s0: L / 128,
          s1: L / 128,
          sy: 0.14,
          a0: 0.9,
          a1: 0,
        });
        for (const sg of [1, -1])
          this.fx(KX.crescent, dx, dy - 2, {
            depth: 3.8,
            life: 0.3,
            tint: ST.hot,
            rot: a + (sg > 0 ? 0 : Math.PI),
            s0: 0.55,
            s1: 0.22,
            sy: 0.5,
            a0: 0.9,
            a1: 0,
          });
        this.fx(KX.glow, dx, dy - 34 * k, { depth: 11.2, life: 0.2, tint: ST.mid, s0: 0.4, s1: 0.9, a0: 0.7, a1: 0 });
        break;
      }
      case 'rift_end': {
        const b = this.beams[this.beams.length - 1];
        if (b && b.chain && b.cast === s.cast?.id) this.rim(s.player.x, c.y, 10, 46, 0.4, ST.core, 0.8);
        break;
      } // the chain is over: a crisp local cap
      case 'reversal_start': {
        // the read: a thin sense pulse traces the real reach (or a quiet fizzle when nothing is in reach)
        const R = reversalSense(s).r;
        if (n > 0) {
          this.rim(ev.x, ev.y, R * 0.6, R, 0.45, ST.hot, 0.7, 3.75);
          this.sense = 1;
          if (!reduced) this.dimA = Math.max(this.dimA, 0.14);
        } else this.fx(KX.glow, ev.x, bodyY, { life: 0.3, tint: ST.deep, s0: 0.3, s1: 0.7, a0: 0.6, a1: 0 });
        break;
      }
      case 'reversal_hit': {
        // contact: an asymmetric cut on the real hit point, oriented by the approach and mirrored by the beat; two short ghosts at most
        const tx = ev.x,
          ty = ev.y - 22 * k,
          has = Number.isFinite(this.prevX),
          sx = has ? this.prevX : tx - 40,
          sy = has ? this.prevY - 30 * k : ty,
          a = Math.atan2(ty - sy, tx - sx);
        this.cut(tx, ty, a, 110 + 10 * Math.min(4, n), n);
        this.fx(KX.glow, tx, ty, { depth: 11.2, life: 0.14, tint: ST.core, s0: 0.15, s1: 0.5, a0: 0.9, a1: 0 });
        if (!reduced)
          for (let i = 0; i < 3; i++) {
            const ra = a + (hash(ev.id * 5 + i) - 0.5) * 1.4;
            this.fx(KX.shard, tx, ty, { depth: 11.25, life: 0.24, tint: ST.hot, rot: ra, ox: 0, s0: 0.4, s1: 1.1, a0: 1, a1: 0 });
          }
        if (has) {
          this.ghost(hero, 0.3, 0.4, this.prevX, this.prevY);
          const L = Math.hypot(tx - sx, ty - sy);
          this.fx(KX.streak, sx, sy, {
            depth: 10.2,
            life: 0.16,
            tint: ST.mid,
            rot: a,
            ox: 0,
            s0: L / 64,
            s1: L / 64,
            sy: 0.6,
            a0: 0.7,
            a1: 0,
          });
        }
        if (!reduced) this.hitstop = Math.max(this.hitstop, 35);
        break;
      }
      case 'reversal_flash': {
        // the finishing flash on the true finish radius: three converging cuts, a lens closing then a clean ring
        const R = STRIKES.finishRadius * s.mods.sphereRadius,
          fx = ev.x,
          fy = ev.y - 22 * k,
          base = hash(ev.id) * 6.28;
        for (let i = 0; i < 3; i++)
          this.cut(fx + Math.cos(base + i * 2.2) * 10, fy + Math.sin(base + i * 2.2) * 10, base + i * 2.2 + Math.PI, 120, i, 0.3);
        this.fx(KX.lens, fx, fy, { depth: 11.3, life: 0.2, tint: ST.core, s0: 0.5, s1: 0.1, a0: 0.3, a1: 1 });
        this.rim(ev.x, ev.y, 8, R, 0.4, ST.core, 0.9, 3.8, 0.12);
        this.fx(KX.fracture, ev.x, ev.y, {
          depth: 3.3,
          life: 1.0,
          blend: 'normal',
          tint: ST.shadow,
          s0: R / 128,
          s1: R / 128,
          a0: 0.5,
          a1: 0,
          rot: ev.id,
          delay: 0.12,
        });
        if (!reduced) this.hitstop = Math.max(this.hitstop, 70);
        break;
      }
      case 'reversal_end':
        this.sense = 0;
        if (n > 0) this.rim(ev.x, c.y, 50, 22, 0.35, ST.hot, 0.6);
        break; // the outline settles (empty casts already fizzled at the start)
      case 'evasion': {
        const ox = ev.x,
          oy = ev.y + offY,
          L = Math.hypot(c.x - ox, c.y - oy);
        this.ghost(hero, 0.4, 0.45, ox, oy);
        this.rim(ox, oy, 12, 40, 0.35, ST.mid, 0.7);
        if (L > 4)
          this.fx(KX.streak, ox, oy - 30 * k, {
            depth: 10.2,
            life: 0.2,
            tint: ST.hot,
            rot: Math.atan2(c.y - oy, c.x - ox),
            ox: 0,
            s0: L / 64,
            s1: L / 64,
            sy: 0.8,
            a0: 0.8,
            a1: 0,
          });
        break;
      }
      case 'finisher3': {
        // the silent boss finisher: a staggered constellation of cuts, then one clean ring; no screen flash
        this.hitstop = Math.max(this.hitstop, reduced ? 0 : 150);
        const fy = ev.y + offY - 30 * k;
        for (let i = 0; i < (reduced ? 3 : 7); i++) {
          const a = hash(ev.id + i) * 6.28;
          this.fx(KX.crescent, ev.x + Math.cos(a) * 30, fy + Math.sin(a) * 22, {
            depth: 11.4,
            life: 0.26,
            tint: ST.hot,
            rot: a + 1.4,
            s0: 0.6,
            s1: 1,
            sy: i % 2 ? 1 : -1,
            a0: 1,
            a1: 0,
            delay: 0.18 + i * 0.04,
          });
        }
        this.rim(ev.x, ev.y + offY, 20, 230, 1.1, ST.core, 0.8, 3.8, 0.5);
        this.fx(KX.lens, ev.x, fy, { depth: 11.5, life: 0.8, tint: ST.hot, s0: 0.2, s1: 2.2, a0: 0.8, a1: 0, delay: 0.5 });
        for (let i = 0; i < (reduced ? 6 : 14); i++) {
          const a = rnd() * 6.283;
          this.fx(KX.spark, ev.x, fy, {
            depth: 11.6,
            life: 1.1,
            tint: ST.core,
            vx: Math.cos(a) * (40 + rnd() * 90),
            vy: Math.sin(a) * (30 + rnd() * 60) - 30,
            s0: 0.6,
            s1: 0.1,
            a0: 1,
            a1: 0,
            delay: 0.5 + rnd() * 0.1,
          });
        }
        this.ghost(hero, 0.55, 0.5, ev.x + 26, fy + 40 * k);
        this.dimA = Math.max(this.dimA, reduced ? 0 : 0.25);
        break;
      }
      default:
        break;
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
      this.onEvent(ev, c, k, bodyY, offY);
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
    if (charging && cast) this.riftCharge(s, cast, c, k, offY, reduced);
    else if (!charging) this.tierSeen = 0;
    // ---- Instinct Reversal: while the chain runs, the real reach as a restrained rim and a small cue on each foe it can still strike
    if (cast?.kind === 'reversal' && !cast.released && this.sense > 0) {
      const v = reversalSense(s);
      drawRim(this.floor, v, ST, 0.32, this.clock, 3.45, false);
      for (const t of v.targets.slice(0, 6)) this.floor.size(KX.rimS, t.x, t.y, (t.r + 8) * 2, (t.r + 8) * 2, { tint: ST.hot, a: 0.45 });
    }
    // ---- Silver Rift beams
    for (let i = this.beams.length - 1; i >= 0; i--) if (!this.drawBeam(this.beams[i], c, dt, offY, reduced)) this.beams.splice(i, 1);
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
  /** The Stillfire body: a darker translucent void veil behind Kai (negative space) and a thin front corona of short rising strands and points that ignite and go out. No pale cloud, no floor reticle. */
  private riftCharge(s: GameState, cast: Cast, c: ApexCtx, k: number, offY: number, reduced: boolean) {
    const l = riftLane(s, cast),
      o = c.hand?.m ?? { x: l.ox, y: l.oy + offY },
      ch = clamp01(cast.t / 1.5),
      tier = l.tier,
      ang = Math.atan2(cast.dirY, cast.dirX),
      ready = tier >= 2;
    if (tier > this.tierSeen) {
      this.tierSeen = tier;
      this.snap = 1;
    }
    drawLane(this.floor, l, { style: ST, clock: this.clock, reduced, charge: ch, ready, depth: 3.45, alpha: 0.85 });
    drawNode(this.front, o.x, o.y, {
      style: ST,
      clock: this.clock,
      reduced,
      charge: ch,
      ready,
      tier,
      tiers: 2,
      depth: cast.face === 'north' ? 9.5 : 11.1,
      nodeScale: 0.55,
    });
    filaments(this.front, o.x, o.y, 46 * k, reduced ? 2 : 5, this.clock, ST.mid, 0.8, 11.05, 2.0);
    const slit = (10 + 8 * ch + 3 * tier) * k;
    this.front.size(KX.seam, o.x, o.y, slit, 5, { rot: ang + Math.PI / 2, tint: ST.shadow, a: 0.95, blend: 'normal', depth: 11.12 });
    this.front.size(KX.seam, o.x, o.y, slit * 0.8, 1.6, { rot: ang + Math.PI / 2, tint: ST.core, a: 1, depth: 11.13 });
    const R = (13 - 2 * tier) * k;
    for (let i = 0; i < 2; i++) {
      const a = this.clock * (6 + 2 * tier) + i * Math.PI;
      this.front.size(KX.crescent, o.x + Math.cos(a) * R, o.y + Math.sin(a) * R * 0.8, 16 * k, 7 * k, {
        rot: a + Math.PI / 2,
        tint: ST.hot,
        a: 0.9,
        depth: 11.12,
      });
    }
    if (this.snap > 0) {
      const r = (10 + 26 * this.snap) * k;
      this.front.size(KX.rimS, o.x, o.y, r * 2, r * 2, { tint: ST.core, a: 0.8 * this.snap, depth: 11.14 });
    }
  }
  /** A rift beam (Target C3): a full-bodied incision exactly the sim's half width along the real ray. A dark shell holds the volume, a lavender-steel body with lit
   *  shoulders fills ~70-90% of the width, two rolling plasma filaments with a dark split run in a ~50% core, edge lines and flow bands roll at their own rates.
   *  Ignition opens a dark seam into the body; the end point gets a pressure cap; on close the body collapses to a thin incision from the tail. Nothing bright lies
   *  outside the true width; the only exterior light is a faint non-damaging floor glow. Returns false once it has faded. */
  private drawBeam(b: Beam, c: ApexCtx, dt: number, offY: number, reduced: boolean) {
    b.age += dt;
    const tail = 0.18;
    if (b.age > b.close + tail) return false;
    const open = smooth(b.age / 0.08),
      closing = b.age > b.close,
      shut = closing ? 1 - (b.age - b.close) / tail : 1,
      env = Math.min(open, shut),
      ang = Math.atan2(b.dy, b.dx),
      front = 10.6;
    const cur = c.state.cast,
      live = cur?.kind === 'rift' && cur.id === b.cast && b === this.beams[this.beams.length - 1];
    const h = live && c.hand ? c.hand.m : { x: b.ox, y: b.oy + offY },
      ex = b.ox + b.dx * b.len,
      ey = b.oy + offY + b.dy * b.len,
      len = Math.max(6, (ex - h.x) * b.dx + (ey - h.y) * b.dy);
    const hw = b.hw * (0.55 + 0.45 * open) * (closing ? 0.18 + 0.82 * smooth(shut) : 1),
      w = hw * 2;
    const cut = closing ? (1 - shut) * 0.9 * len : 0,
      sx = h.x + b.dx * cut,
      sy = h.y + b.dy * cut,
      L = len - cut,
      nx = -b.dy,
      ny = b.dx,
      ck = this.clock;
    const ignite = clamp01(1 - b.age / 0.09); // the first instants: the dark seam is wider than the light, then the light takes the body
    // exterior: faint floor light only (never a hard edge, never on the hit width's outside as a bright line)
    this.floor.size(KX.glow, h.x + (b.dx * len) / 2, h.y + (b.dy * len) / 2 + 26, len * 1.05, hw * 3, {
      rot: ang,
      tint: ST.deep,
      a: 0.3 * env,
    });
    // volume
    this.front.tile(KX.riftShell, sx, sy, L, w, 0, { rot: ang, tint: ST.shadow, a: 0.9 * env, blend: 'normal', depth: front });
    this.front.tile(KX.riftBody, sx, sy, L, w * (1 - 0.35 * ignite), -ck * 420, {
      rot: ang,
      tint: ST.mid,
      a: 0.95 * env * (1 - 0.5 * ignite),
      depth: front + 0.005,
    });
    if (!reduced) {
      this.front.tile(KX.flow, sx, sy, L, w * 0.86, -ck * 1300, { rot: ang, tint: ST.hot, a: 0.38 * env, depth: front + 0.006 });
      this.front.tile(KX.flow, sx, sy, L, w * 0.56, -ck * 760, { rot: ang + 0.0001, tint: ST.core, a: 0.22 * env, depth: front + 0.007 });
    }
    const cw = w * (0.5 + 0.06 * Math.sin(ck * 9 + b.id));
    this.front.tile(KX.riftCore, sx, sy, L, cw, -ck * 980, { rot: ang, tint: ST.core, a: env, depth: front + 0.008 });
    this.front.tile(KX.riftSplit, sx, sy, L, cw, -ck * 980, {
      rot: ang,
      tint: ST.deep,
      a: 0.85 * env,
      blend: 'normal',
      depth: front + 0.0085,
    });
    // shoulders: two fine lit lines just inside the true edge, rolling forward
    for (const sg of [1, -1]) {
      const o = sg * (hw - Math.max(1.5, hw * 0.12));
      this.front.tile(KX.edge, sx + nx * o, sy + ny * o, L, Math.max(4, hw * 0.3), -ck * (sg > 0 ? 520 : 610), {
        rot: ang,
        tint: ST.hot,
        a: 0.75 * env,
        depth: front + 0.009,
      });
    }
    // ignition seam: ink-violet slit that the light opens around
    if (ignite > 0.02 || b.age < 0.2) {
      const seamA = clamp01(1 - b.age / 0.2) * env;
      this.front.tile(KX.film, sx, sy, L, Math.max(2, hw * (0.18 + 0.5 * ignite)), 0, {
        rot: ang,
        tint: ST.shadow,
        a: 0.9 * seamA,
        blend: 'normal',
        depth: front + 0.0095,
      });
    }
    // crawling arcs stay inside the width
    if (!reduced) {
      const n = 2 + Math.min(3, b.hop);
      for (let i = 0; i < n; i++) {
        const q = Math.floor(ck * 22) + i * 977 + b.id,
          u0 = hash(q) * 0.7,
          u1 = Math.min(1, u0 + 0.18 + hash(q + 3) * 0.25),
          off = (hash(q + 7) - 0.5) * hw * 0.9;
        bolt(
          this.front,
          sx + b.dx * L * u0 + nx * off,
          sy + b.dy * L * u0 + ny * off,
          sx + b.dx * L * u1 + nx * off * 0.4,
          sy + b.dy * L * u1 + ny * off * 0.4,
          q,
          5,
          hw * 0.25,
          1.6,
          ST.core,
          0.7 * env,
          front + 0.01,
          ST.hot,
        );
      }
    }
    // the palm: a compact bright root, no bigger than the body
    this.front.size(KX.glow, sx, sy, w * 1.7, w * 1.5, { tint: ST.hot, a: 0.75 * env, depth: front + 0.05 });
    this.front.size(KX.gate, sx + b.dx * hw * 0.35, sy + b.dy * hw * 0.35, hw * 0.9, w * 1.1, {
      rot: ang,
      tint: ST.core,
      a: 0.7 * env,
      depth: front + 0.05,
    });
    // the end point: a pressure cap facing back along the ray at the real (wall-clipped) end, with short split fragments while the body is full
    this.front.size(KX.gate, ex - b.dx * hw * 0.5, ey - b.dy * hw * 0.5, hw * 1.1, w * 1.15, {
      rot: ang + Math.PI,
      tint: ST.core,
      a: 0.85 * env,
      depth: front + 0.05,
    });
    this.front.size(KX.glow, ex, ey, w * 1.2, w * 1.2, { tint: ST.core, a: 0.45 * env, depth: front + 0.05 });
    if (!reduced && env > 0.5)
      for (let i = 0; i < 3; i++) {
        const q = Math.floor(ck * 14) + i * 31 + b.id,
          ra = ang + Math.PI + (hash(q) - 0.5) * 2.2;
        this.front.size(KX.shard, ex + Math.cos(ra) * hw * 0.3, ey + Math.sin(ra) * hw * 0.3, hw * (0.5 + hash(q + 1) * 0.5), 3, {
          rot: ra,
          ox: 0,
          tint: ST.hot,
          a: 0.8 * env,
          depth: front + 0.06,
        });
      }
    return true;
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
