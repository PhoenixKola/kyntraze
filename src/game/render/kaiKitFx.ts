import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import { CRUCIBLE, METEOR, RISE, SCATTER } from '../../content/kaiKit';
import { KAI_GROUND_DY } from '../../assets/kaiAnimation';
import { kaiTextureKey, clipFrame, type KaiManifests } from '../../assets/kaiAnimation';
import { FxPool } from './fxPool';
import { Ink } from './kai/ink';
import { KX, ensureKaiTextures } from './kai/kaiTex';
import { kaiStyle } from './kai/kaiStyle';
import { crucibleCircle, meteorBeats } from './kai/projection';
import { drawArea } from './kai/projView';
import { hash } from './kai/kaiDraw';
import { punchOrigin } from '../../sim/AbilitySystem';

/** Pass B: only the Echo glyph is still drawn from the kaikit set (the rest stays on disk, no longer loaded) */
export const KK_FX = ['glyph'] as const;
export const kkKey = (n: string) => `kk-${n}`;
export const kkUrl = (n: string) => `/art/kaikit/${n}.png`;
const SILVER = 0xcfd8ff,
  LAV = 0xb9a8ff;

/** Presentation of the reworked Kai kit. Reads only sim state (hx.kk, abilityEvents, cast, the chain); never changes it. Sprites are the ImageGen sheets under art/kaikit; Graphics is used only for cheap telegraph strokes and bars. */
export class KaiKitFx {
  private g: Phaser.GameObjects.Graphics;
  private lastEvent = 0;
  private clone: Phaser.GameObjects.Sprite | null = null;
  private cloneGlow: Phaser.GameObjects.Sprite | null = null;
  private cloneGlyph: Phaser.GameObjects.Image | null = null;
  private cloneT = 0;
  private sigil: Phaser.GameObjects.Image | null = null;
  private tele: Phaser.GameObjects.Image[] = [];
  private beam: Phaser.GameObjects.Image | null = null;
  private readonly floor: Ink;
  private readonly front: Ink;
  private readonly vfx: FxPool;
  private clock = 0;
  private zone: { x: number; y: number; r: number; finalR: number; life: number } | null = null;
  private lastPulse = -9;
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly f3?: KaiManifests,
  ) {
    this.g = scene.add.graphics().setDepth(3.6);
    ensureKaiTextures(scene);
    this.floor = new Ink(scene, 3.45, 90);
    this.front = new Ink(scene, 10.9, 90);
    this.vfx = new FxPool(scene, 160);
  }
  private fx(
    key: string,
    x: number,
    y: number,
    o: {
      depth?: number;
      life: number;
      tint: number;
      s0?: number;
      s1?: number;
      sy?: number;
      a0?: number;
      a1?: number;
      rot?: number;
      spin?: number;
      vx?: number;
      vy?: number;
      ay?: number;
      delay?: number;
      ox?: number;
      oy?: number;
      blend?: 'add' | 'normal';
      fadeIn?: number;
    },
  ) {
    this.vfx.spawn({ key, x, y, depth: o.depth ?? 11, blend: o.blend ?? 'add', ...o });
  }
  /** One Meteor Drive beat: a comet streak along the body's real advance, then (only on a real hit) a contact flare, a raking claw and thrown sparks; the heavy last beat drops a falling star and opens a shock on the true final reach. */
  private meteorBeat(ev: GameState['abilityEvents'][number], reduced: boolean) {
    const st = kaiStyle(2),
      n = ev.n ?? 0,
      last = n >= 100,
      hit = (last ? n - 100 : n) > 0,
      sx = ev.tx ?? ev.x,
      sy = ev.ty ?? ev.y,
      a = Math.atan2(ev.y - sy, ev.x - sx),
      L = Math.hypot(ev.x - sx, ev.y - sy) + 24,
      mid = -30,
      b = ev.b ?? 0;
    this.fx(KX.streak, sx, sy + mid, {
      life: 0.22,
      tint: st.mid,
      rot: a,
      ox: 0,
      s0: L / 64,
      s1: L / 64,
      sy: last ? 4 : 2.6,
      a0: 0.9,
      a1: 0,
    });
    this.fx(KX.streak, sx, sy + mid, { life: 0.16, tint: st.core, rot: a, ox: 0, s0: L / 64, s1: L / 64, sy: 1, a0: 1, a1: 0 });
    if (hit) {
      this.fx(KX.glow, ev.x, ev.y + mid, { life: 0.16, tint: st.core, s0: 0.4, s1: last ? 1.5 : 0.95, a0: 1, a1: 0, depth: 11.6 });
      this.fx(KX.claw, ev.x, ev.y + mid, {
        life: 0.22,
        tint: st.hot,
        rot: a + Math.PI / 2 + (b % 2 ? 0.35 : -0.35),
        s0: last ? 1.1 : 0.75,
        s1: last ? 1.5 : 1.0,
        a0: 1,
        a1: 0,
        depth: 11.6,
      });
      if (!reduced)
        for (let i = 0; i < (last ? 9 : 4); i++) {
          const t = a + (hash(ev.id * 7 + i) - 0.5) * 1.8,
            v = 220 + hash(ev.id + i * 3) * 160;
          this.fx(KX.spark, ev.x, ev.y + mid, {
            life: 0.3,
            tint: i % 2 ? st.hot : st.core,
            vx: Math.cos(t) * v,
            vy: Math.sin(t) * v - 40,
            ay: 300,
            s0: 0.5,
            s1: 0.1,
            a0: 1,
            a1: 0,
          });
        }
    } else this.fx(KX.crescent, ev.x, ev.y + mid, { life: 0.18, tint: st.mid, rot: a, s0: 0.5, s1: 0.7, a0: 0.5, a1: 0 }); // whiff: a swipe of air, no impact
    if (last) {
      const R = METEOR.finalReach;
      this.fx(KX.shock, ev.x, ev.y, { life: 0.45, tint: st.hot, s0: 0.2, s1: R / 124, a0: 1, a1: 0.1, depth: 3.8, delay: 0.05 });
      this.fx(KX.fracture, ev.x, ev.y, {
        life: 1.3,
        tint: st.shadow,
        blend: 'normal',
        s0: R / 128,
        s1: R / 128,
        a0: 0.55,
        a1: 0,
        depth: 3.3,
        rot: ev.id,
      });
      this.fx(KX.fracture, ev.x, ev.y, { life: 0.6, tint: st.mid, s0: R / 128, s1: R / 128, a0: 0.8, a1: 0, depth: 3.32, rot: ev.id });
      this.fx(KX.glow, ev.x, ev.y - 10, { life: 0.3, tint: st.hot, s0: 0.6, s1: 1.8, a0: 0.8, a1: 0, delay: 0.05 });
    }
  }
  /** One Rising Flare eruption on a real pillar: a dark cracked root, an orange core column, a cream inner flame, twisting tongues, rising embers and a pressure ring on the true radius. Later pillars in the wave stand a little taller. */
  private erupt(x: number, y: number, r: number, n: number, hits: number, reduced: boolean) {
    const st = kaiStyle(1),
      h = 1 + 0.12 * Math.min(4, n),
      f = r / 56;
    this.fx(KX.fracture, x, y, {
      depth: 3.3,
      life: 1.3,
      tint: st.shadow,
      blend: 'normal',
      s0: (r * 1.2) / 128,
      s1: (r * 1.25) / 128,
      a0: 0.65,
      a1: 0,
      rot: n * 1.7,
    });
    this.fx(KX.fracture, x, y, {
      depth: 3.32,
      life: 0.8,
      tint: st.mid,
      s0: (r * 1.2) / 128,
      s1: (r * 1.25) / 128,
      a0: 0.8,
      a1: 0,
      rot: n * 1.7,
    });
    this.fx(KX.shock, x, y, { depth: 3.5, life: 0.3, tint: st.hot, s0: 0.2, s1: r / 124, a0: 0.9, a1: 0 });
    this.fx(KX.glow, x, y - 10, { depth: 10.7, life: 0.3, tint: st.core, s0: 0.6 * f, s1: 1.4 * f, a0: 0.9, a1: 0 });
    // the column: three nested flames (dark-red body, orange core, cream heart), wide at the root
    this.fx(KX.flame, x, y + 8, {
      depth: 10.75,
      life: 0.55,
      tint: st.deep,
      oy: 0.97,
      s0: 1.5 * f,
      s1: 1.9 * f,
      sy: 1.05 * h,
      a0: 0.9,
      a1: 0,
    });
    this.fx(KX.flame, x, y + 6, {
      depth: 10.8,
      life: 0.45,
      tint: st.mid,
      oy: 0.97,
      s0: 1.15 * f,
      s1: 1.45 * f,
      sy: 1.15 * h,
      a0: 1,
      a1: 0,
    });
    this.fx(KX.flame, x, y + 4, {
      depth: 10.85,
      life: 0.34,
      tint: st.core,
      oy: 0.97,
      s0: 0.55 * f,
      s1: 0.7 * f,
      sy: 1.35 * h,
      a0: 1,
      a1: 0,
    });
    // tongues that peel off and rise, twisting, instead of a static fan
    for (let i = 0; i < (reduced ? 3 : 9); i++) {
      const side = i % 2 ? 1 : -1,
        off = (hash(n * 7 + i) - 0.5) * r * 1.1;
      this.fx(KX.flame, x + off, y + 2 - hash(i + n) * 14, {
        depth: 10.82,
        life: 0.3 + hash(n + i) * 0.25,
        tint: i % 3 ? st.mid : st.hot,
        oy: 0.9,
        rot: side * 0.12,
        spin: side * 1.4,
        vy: -(170 + 140 * hash(i * 5 + n)),
        vx: side * 20,
        s0: (0.35 + 0.25 * hash(i + 9)) * f,
        s1: 0.12 * f,
        sy: 1.1,
        a0: 0.95,
        a1: 0,
        delay: 0.025 * i,
      });
    }
    if (!reduced)
      for (let i = 0; i < 8; i++)
        this.fx(KX.spark, x + (Math.random() - 0.5) * r, y - Math.random() * 30, {
          depth: 10.9,
          life: 0.6 + Math.random() * 0.5,
          tint: i % 2 ? st.hot : st.accent,
          vy: -(120 + Math.random() * 160),
          vx: (Math.random() - 0.5) * 40,
          s0: 0.5,
          s1: 0.1,
          a0: 1,
          a1: 0,
          delay: 0.05,
        });
    if (hits && !reduced)
      this.fx(KX.fracture, x, y, {
        depth: 3.34,
        life: 1.6,
        tint: 0x2a1a14,
        blend: 'normal',
        s0: (r * 0.8) / 128,
        s1: (r * 0.8) / 128,
        a0: 0.35,
        a1: 0,
        delay: 0.3,
        fadeIn: 0.2,
        rot: n,
      }); // ash falloff behind the wave
  }
  private has(n: string) {
    return this.scene.textures.exists(kkKey(n));
  }
  update(dt: number, s: GameState, reduced: boolean, scale = 1) {
    this.g.clear();
    const k = s.hx.kk,
      p = s.player,
      gy = KAI_GROUND_DY;
    for (const ev of s.abilityEvents) {
      if (ev.id <= this.lastEvent) continue;
      this.lastEvent = ev.id;
      switch (ev.kind) {
        case 'scatter_fire': {
          const st = kaiStyle(1),
            c = s.cast,
            ang = c ? Math.atan2(c.dirY, c.dirX) : 0;
          this.fx(KX.glow, ev.x, ev.y, { depth: 11.3, life: 0.1, tint: st.hot, s0: 0.15, s1: 0.32, a0: 1, a1: 0 });
          this.fx(KX.petal, ev.x, ev.y, {
            depth: 11.3,
            life: 0.1,
            tint: st.core,
            rot: ang,
            ox: 0.1,
            s0: 0.25,
            s1: 0.5,
            sy: 0.7,
            a0: 1,
            a1: 0,
          });
          break;
        } // alternating hand blasts
        case 'scatter_blast': {
          const st = kaiStyle(1),
            R = SCATTER.blast * (s.player.qRadius / 132);
          this.fx(KX.glow, ev.x, ev.y, { depth: 11.2, life: 0.16, tint: st.core, s0: 0.2, s1: (R * 1.1) / 64, a0: 0.9, a1: 0 });
          this.fx(KX.shock, ev.x, ev.y, { depth: 11.1, life: 0.22, tint: st.mid, s0: 0.1, s1: R / 124, a0: 0.9, a1: 0 });
          if (!reduced)
            for (let i = 0; i < 4; i++) {
              const a = Math.random() * 6.28;
              this.fx(KX.spark, ev.x, ev.y, {
                depth: 11.2,
                life: 0.25,
                tint: st.hot,
                vx: Math.cos(a) * 150,
                vy: Math.sin(a) * 150 - 40,
                s0: 0.4,
                s1: 0.1,
                a0: 1,
                a1: 0,
              });
            }
          break;
        }
        case 'flare_pillar': {
          const pl = k?.pillars.find(q => Math.abs(q.x - ev.x) < 1 && Math.abs(q.y - ev.y) < 1);
          this.erupt(ev.x, ev.y, pl?.r ?? RISE.radius * s.mods.beamWidth, pl ? k!.pillars.indexOf(pl) : 0, ev.n ?? 0, reduced);
          if (!reduced) this.scene.cameras.main.shake(60, 0.0012);
          break;
        }
        case 'crucible_cast':
          break;
        case 'crucible_pulse': {
          const z = this.zone;
          if (z) {
            const st = kaiStyle(1);
            this.fx(KX.shock, z.x, z.y, { depth: 3.6, life: 0.42, tint: st.hot, s0: 0.15, s1: z.r / 124, a0: 0.95, a1: 0.1 });
            this.fx(KX.glow, z.x, z.y, {
              depth: 3.55,
              life: 0.4,
              tint: st.mid,
              s0: (z.r * 0.4) / 64,
              s1: (z.r * 1.1) / 64,
              a0: 0.5,
              a1: 0,
            });
            this.lastPulse = this.clock;
          }
          if (!reduced) this.scene.cameras.main.shake(50, 0.0011);
          break;
        }
        case 'crucible_final': {
          const z = this.zone ?? {
              x: ev.x,
              y: ev.y,
              r: CRUCIBLE.radius,
              finalR: CRUCIBLE.radius * CRUCIBLE.finalRadiusMul,
              life: CRUCIBLE.life,
            },
            st = kaiStyle(1),
            F = z.finalR,
            f = F / 155;
          this.fx(KX.glow, z.x, z.y - 20, { depth: 10.9, life: 0.25, tint: st.core, s0: 1.0 * f, s1: 2.6 * f, a0: 1, a1: 0 });
          this.fx(KX.flame, z.x, z.y + 10, {
            depth: 10.8,
            life: 0.9,
            tint: st.deep,
            oy: 0.97,
            s0: 2.0 * f,
            s1: 2.6 * f,
            sy: 1.5,
            a0: 0.9,
            a1: 0,
          });
          this.fx(KX.flame, z.x, z.y + 8, {
            depth: 10.85,
            life: 0.75,
            tint: st.mid,
            oy: 0.97,
            s0: 1.5 * f,
            s1: 2.0 * f,
            sy: 1.75,
            a0: 1,
            a1: 0,
          });
          this.fx(KX.flame, z.x, z.y + 6, {
            depth: 10.9,
            life: 0.55,
            tint: st.core,
            oy: 0.97,
            s0: 0.6 * f,
            s1: 0.8 * f,
            sy: 2.1,
            a0: 1,
            a1: 0,
          });
          for (let i = 0; i < (reduced ? 4 : 10); i++) {
            const a = (i / 10) * 6.283,
              px = z.x + Math.cos(a) * F * 0.62,
              py = z.y + Math.sin(a) * F * 0.62;
            this.fx(KX.flame, px, py + 4, {
              depth: py > z.y ? 10.95 : 10.7,
              life: 0.55 + 0.2 * hash(i),
              tint: i % 2 ? st.hot : st.mid,
              oy: 0.97,
              rot: Math.cos(a) * 0.5,
              spin: -Math.cos(a) * 0.8,
              s0: 0.5 * f,
              s1: 0.8 * f,
              sy: 1.8,
              a0: 0.9,
              a1: 0,
              delay: 0.04 + 0.015 * i,
            });
          } // curving flame walls
          this.fx(KX.shock, z.x, z.y, { depth: 3.65, life: 0.5, tint: st.hot, s0: 0.2, s1: F / 124, a0: 1, a1: 0.1 });
          this.fx(KX.shock, z.x, z.y, { depth: 3.6, life: 0.7, tint: st.deep, s0: 0.2, s1: (F * 0.9) / 124, a0: 0.6, a1: 0, delay: 0.1 });
          this.fx(KX.fracture, z.x, z.y, {
            depth: 3.3,
            life: 2.2,
            tint: st.shadow,
            blend: 'normal',
            s0: (F * 1.0) / 128,
            s1: (F * 1.05) / 128,
            a0: 0.7,
            a1: 0,
          });
          this.fx(KX.fracture, z.x, z.y, { depth: 3.32, life: 1.4, tint: st.mid, s0: F / 128, s1: (F * 1.05) / 128, a0: 0.8, a1: 0 }); // cooling fractures
          if (!reduced)
            for (let i = 0; i < 18; i++) {
              const a = Math.random() * 6.28,
                r = Math.random() * F * 0.8;
              this.fx(KX.spark, z.x + Math.cos(a) * r, z.y + Math.sin(a) * r, {
                depth: 10.95,
                life: 0.8 + Math.random() * 0.6,
                tint: i % 3 ? st.hot : st.accent,
                vy: -(140 + Math.random() * 200),
                vx: (Math.random() - 0.5) * 60,
                s0: 0.6,
                s1: 0.1,
                a0: 1,
                a1: 0,
                delay: 0.05,
              });
            }
          if (!reduced) this.scene.cameras.main.shake(180, 0.0034);
          this.zone = null;
          break;
        }
        case 'meteor_beat':
          this.meteorBeat(ev, reduced);
          break; // the hit-stop and camera kick stay with b32Fx's impact director
        case 'surge_start':
          break; // Surge Step: compression and pressure wake live in b32Fx; the boots ring is drawn below
        case 'clone_spawn':
        case 'clone_end': {
          // a spatial seam folds open into the copy (and closes over it at the end)
          const st = kaiStyle(3),
            open = ev.kind === 'clone_spawn',
            fy = ev.y + gy;
          this.fx(KX.seam, ev.x, fy - 40, {
            depth: 10.95,
            life: 0.32,
            blend: 'normal',
            tint: st.shadow,
            rot: Math.PI / 2,
            s0: open ? 0.15 : 0.9,
            s1: open ? 0.9 : 0.1,
            sy: 1.6,
            a0: 0.8,
            a1: 0,
          });
          this.fx(KX.seam, ev.x, fy - 40, {
            depth: 10.96,
            life: 0.26,
            tint: LAV,
            rot: Math.PI / 2,
            s0: open ? 0.15 : 0.9,
            s1: open ? 0.85 : 0.1,
            sy: 0.5,
            a0: 1,
            a1: 0,
          });
          this.fx(KX.rimM, ev.x, ev.y, { depth: 3.7, life: 0.4, tint: LAV, s0: open ? 0.1 : 0.45, s1: open ? 0.45 : 0.1, a0: 0.8, a1: 0 });
          break;
        }
        default:
          break;
      }
    }
    if (!k) {
      this.hideAll();
      this.floor.clear();
      this.front.clear();
      this.vfx.update(dt);
      return;
    }
    this.clock += dt;
    this.floor.begin();
    this.front.begin();
    // scatter shots: compact plasma core, dark shell, a warm streaking tail (follows the real KShot)
    const sst = kaiStyle(1);
    for (const sh of k.shots) {
      const ang = sh.ang;
      this.front.size(KX.wedge, sh.x, sh.y, 46, 12, { rot: ang + Math.PI, ox: 0, oy: 0.5, tint: sst.mid, a: 0.85, depth: 11.35 });
      this.front.size(KX.orb, sh.x, sh.y, 17, 15, { rot: ang, tint: sst.deep, a: 0.95, blend: 'normal', depth: 11.38 });
      this.front.size(KX.glow, sh.x, sh.y, 20, 17, { rot: ang, tint: sst.hot, a: 1, depth: 11.4 });
      this.front.size(KX.glow, sh.x, sh.y, 8, 8, { tint: sst.core, a: 1, depth: 11.41 });
    }
    // Meteor Drive: the beats still to come as their true strike circles (the heavy last one fully lit, each closing in as it is about to land) on the drive path from Kai's feet
    const mc = s.cast?.kind === 'meteor' ? s.cast : null;
    if (mc) {
      const st = kaiStyle(2),
        beats = meteorBeats(s, mc, k.meteorBeat),
        wu = Math.min(1, mc.t / METEOR.windup);
      if (beats.length) {
        const e = beats[beats.length - 1],
          L = Math.hypot(e.x - p.x, e.y - p.y),
          ang = Math.atan2(e.y - p.y, e.x - p.x);
        if (L > 8) {
          this.floor.tile(KX.film, p.x, p.y, L, 26, 0, { rot: ang, tint: st.shadow, a: 0.3, blend: 'normal' });
          if (!reduced) this.floor.tile(KX.flow, p.x, p.y, L, 18, -this.clock * 420, { rot: ang, tint: st.mid, a: 0.35 + 0.35 * wu });
          this.floor.size(KX.wedge, p.x, p.y, L, 16, { rot: ang, ox: 0, oy: 0.5, tint: st.hot, a: 0.4 * wu });
        }
      }
      if (mc.t < METEOR.windup) {
        const u = mc.t / METEOR.windup,
          hx = p.x - mc.dirX * 6,
          hy = p.y - 30;
        this.front.size(KX.glow, hx, hy, 30 + 40 * u, 30 + 40 * u, { tint: st.mid, a: 0.5 + 0.4 * u });
        this.front.size(KX.spiral, hx, hy, 34 + 30 * u, 34 + 30 * u, { rot: -this.clock * 9, tint: st.hot, a: 0.5 + 0.4 * u });
      } // wind-up: the body coils, light drawn into the core
      beats.forEach((b, j) => {
        const at = METEOR.windup + b.beat * METEOR.beatEvery + (b.last ? METEOR.finalPause : 0),
          close = Math.max(0, Math.min(1, 1 - (at - mc.t) / 0.3));
        drawArea(this.floor, b, {
          style: st,
          clock: this.clock + j,
          reduced,
          prog: b.last ? wu : Math.min(1, wu * (1.3 + 0.3 * j)),
          alpha: b.last ? 1 : j === 0 ? 0.85 : 0.6,
          accents: b.last,
          center: b.last,
          closing: close,
          depth: 3.45,
        });
      });
    }
    // Rising Flare: a narrow molten channel to the last legal pillar, a solar seal on each pending pillar (true radius); each seal cracks bright just before its real eruption
    const rd = k.riseDir,
      pend = k.pillars.filter(pl => !pl.fired);
    if (pend.length && rd) {
      const st = kaiStyle(1),
        last = pend[pend.length - 1],
        ox = rd.ox,
        oy = rd.oy,
        L = Math.hypot(last.x - ox, last.y - oy),
        ang = Math.atan2(last.y - oy, last.x - ox);
      if (L > 4) {
        this.floor.tile(KX.film, ox, oy, L, 22, 0, { rot: ang, tint: st.shadow, a: 0.35, blend: 'normal' });
        this.floor.tile(KX.flow, ox, oy, L, 14, -this.clock * 260, { rot: ang, tint: st.mid, a: 0.7 });
        this.floor.tile(KX.bolt, ox, oy, L, 3, 0, { rot: ang, tint: st.hot, a: 0.6 });
      }
      for (const pl of pend) {
        const lead = Math.max(0, Math.min(1, 1 - (pl.at - s.time) / (RISE.windup + 0.4))),
          crack = Math.max(0, 1 - (pl.at - s.time) / 0.12),
          sc = pl.r / 120;
        this.floor.img(KX.disc, pl.x, pl.y, { sx: pl.r / 128, tint: st.shadow, a: 0.4, blend: 'normal' });
        this.floor.img(KX.seal, pl.x, pl.y, {
          sx: sc,
          rot: hash(pl.id) * 6.28 + this.clock * 0.4,
          tint: crack > 0 ? st.core : st.mid,
          a: 0.35 + 0.45 * lead + 0.2 * crack,
        });
        if (crack > 0) this.floor.img(KX.fracture, pl.x, pl.y, { sx: (pl.r * crack) / 128, rot: pl.id, tint: st.hot, a: 0.9 * crack });
      }
    }
    // Sunfall Crucible: the wind-up marks the real zone (segmented boundary, dark etch, radial seams) while an ember travels from the hand to it
    const cc = s.cast?.kind === 'crucible' && !s.cast.released ? s.cast : null;
    if (cc) {
      const st = kaiStyle(1),
        C = crucibleCircle(s, cc),
        u = Math.min(1, cc.t / CRUCIBLE.windup),
        sc = C.r / 248,
        h = punchOrigin(s, cc);
      this.floor.img(KX.disc, C.x, C.y, { sx: C.r / 128, tint: st.shadow, a: 0.3 + 0.2 * u, blend: 'normal' });
      this.floor.img(KX.furnace, C.x, C.y, { sx: sc, rot: this.clock * 0.25, tint: st.mid, a: 0.35 + 0.45 * u });
      this.floor.img(KX.rimL, C.x, C.y, { sx: C.r / 250, tint: st.hot, a: 0.5 + 0.4 * u });
      const e = u * u,
        ex = h.x + (C.x - h.x) * e,
        ey = h.y + (C.y - h.y) * e - Math.sin(Math.PI * e) * 70;
      this.front.size(KX.glow, h.x, h.y, 26 + 20 * u, 26 + 20 * u, { tint: st.hot, a: 0.8 * (1 - e) });
      this.front.size(KX.glow, ex, ey, 22, 22, { tint: st.core, a: 0.9 });
      this.front.size(KX.glow, ex, ey, 50, 50, { tint: st.mid, a: 0.6 });
    }
    // active furnace: dark etch, a rotating collar, low convection, small rising flame arcs; seams flare after each real pulse and suck inward just before the final
    const z = k.crucible;
    if (z) {
      this.zone = { x: z.x, y: z.y, r: z.r, finalR: z.finalR, life: z.life };
      const st = kaiStyle(1),
        sinceP = this.clock - this.lastPulse,
        hot = Math.max(0, 1 - sinceP / 0.45),
        tail = Math.max(0, 1 - (z.life - z.t) / 0.35),
        suck = 1 - 0.18 * tail * tail,
        sc = (z.r * suck) / 248;
      this.floor.img(KX.disc, z.x, z.y, { sx: z.r / 128, tint: st.shadow, a: 0.45, blend: 'normal' });
      this.floor.img(KX.disc, z.x, z.y, { sx: z.r / 128, tint: st.deep, a: 0.35 + 0.3 * hot + 0.3 * tail });
      this.floor.img(KX.furnace, z.x, z.y, {
        sx: sc,
        rot: this.clock * 0.6,
        tint: hot > 0.3 || tail > 0.5 ? st.hot : st.mid,
        a: 0.55 + 0.4 * Math.max(hot, tail),
      });
      this.floor.img(KX.arcs, z.x, z.y, { sx: (z.r * 0.36) / 120, rot: -this.clock * 2.2, tint: st.hot, a: 0.7 });
      this.floor.img(KX.rimL, z.x, z.y, { sx: z.r / 250, tint: st.hot, a: 0.8 });
      if (!reduced)
        for (let i = 0; i < 6; i++) {
          const ph = (this.clock * 0.9 + i / 6) % 1,
            a = hash(i * 13 + Math.floor(this.clock * 0.9 + i / 6)) * 6.28,
            rr = (0.25 + 0.6 * hash(i * 7 + Math.floor(this.clock * 0.9 + i / 6))) * z.r,
            px = z.x + Math.cos(a) * rr,
            py = z.y + Math.sin(a) * rr;
          this.front.size(KX.flame, px, py + 4, 14, 30 + 20 * hot, {
            oy: 0.97,
            tint: i % 2 ? st.mid : st.hot,
            a: 0.75 * Math.sin(Math.PI * ph),
            depth: py > z.y ? 10.95 : 10.65,
          });
        }
      if (tail > 0) this.floor.img(KX.shock, z.x, z.y, { sx: (z.r * (1 - 0.7 * tail)) / 124, tint: st.core, a: 0.8 * tail }); // compression ring before the eruption
    }
    // Surge Step: a smooth pressure rim at the boots while the buff is live (it breathes faster in the last 1.2 s)
    if (k.surge > 0 && p.form === 0) {
      const st = kaiStyle(0),
        soon = k.surge < 1.2,
        br = 0.5 + 0.5 * Math.sin(s.time * (soon ? 18 : 6));
      this.floor.size(KX.rimS, p.x, p.y + gy + 2, 60, 22, { tint: st.hot, a: 0.45 + 0.35 * br });
      this.floor.size(KX.glow, p.x, p.y + gy + 2, 70, 24, { tint: st.mid, a: 0.3 });
    }
    // silver echo
    this.updateClone(dt, s, reduced, scale);
    this.vfx.update(dt);
    this.floor.end();
    this.front.end();
    // silver rift follow-up beams
    // Silver Rift chain beams and the Reversal reach are drawn by ApexFx (one owner per Apex event)
  }
  private frameOf(
    face: string,
    clip: string,
    t: number,
  ): { key: string; frame: number; ox: number; oy: number; w: number; h: number } | null {
    const m = this.f3?.[face as 'south'];
    const a = m?.animations?.[clip as 'Idle'];
    if (!m || !a) return null;
    const key = kaiTextureKey(face as 'south', clip as 'Idle', 'f3');
    if (!this.scene.textures.exists(key)) return null;
    const frame =
        clip === 'BasicPunch' ? Math.min(a.frames - 1, Math.floor(((t % 0.3) / 0.3) * a.frames)) : Math.floor(t * a.fps) % a.frames,
      fr = clipFrame(m, clip as 'Idle');
    return { key, frame, ox: fr.ox, oy: fr.oy, w: fr.w, h: fr.h };
  }
  private updateClone(dt: number, s: GameState, reduced: boolean, scale: number) {
    const c = s.hx.kk?.clone;
    if (!c) {
      this.clone?.setVisible(false);
      this.cloneGlow?.setVisible(false);
      this.cloneGlyph?.setVisible(false);
      return;
    }
    this.cloneT += dt;
    const clip = c.swing > 0 ? 'BasicPunch' : c.moving ? 'Run' : 'Idle',
      f = this.frameOf(c.face, clip, this.cloneT);
    const fy = c.y + KAI_GROUND_DY,
      lifeU = Math.max(0, c.life / c.maxLife),
      fadeIn = Math.min(1, c.life * 3);
    this.floor.size(KX.rimS, c.x, c.y, 52, 52, { tint: lifeU > 0.25 ? LAV : 0xff8a9a, a: (0.35 + 0.3 * lifeU) * fadeIn }); // the echo's own floor mark: dims as its real lifetime runs out
    const tg = c.tid ? s.enemies.find(e => e.id === c.tid && e.hp > 0) : undefined;
    if (tg) {
      const d = Math.hypot(tg.x - c.x, tg.y - c.y),
        a = Math.atan2(tg.y - c.y, tg.x - c.x);
      this.floor.size(KX.rimS, tg.x, tg.y, (tg.radius + 10) * 2, (tg.radius + 10) * 2, { tint: LAV, a: 0.55 * fadeIn });
      if (d > 30) this.floor.tile(KX.film, c.x, c.y, d, 3, 0, { rot: a, tint: LAV, a: 0.25 * fadeIn });
    } // the foe it has chosen
    if (f) {
      if (!this.clone) this.clone = this.scene.add.sprite(c.x, fy, f.key, f.frame);
      if (this.clone.texture.key !== f.key) this.clone.setTexture(f.key);
      this.clone
        .setFrame(f.frame)
        .setOrigin(f.ox / f.w, f.oy / f.h)
        .setPosition(Math.round(c.x), Math.round(fy))
        .setScale(scale)
        .setDepth(9.8 + fy / 16000)
        .setVisible(true);
      const fade = Math.min(1, c.life * 3) * (c.life < 1.5 ? 0.55 + 0.45 * Math.abs(Math.sin(c.life * 9)) : 1); // the last 1.5 s the double flickers: it is about to dissolve
      this.clone.setTint(c.flash > 0 ? 0xffffff : 0xb9b0ff);
      this.clone.tintMode = Phaser.TintModes.MULTIPLY;
      this.clone.setAlpha(fade * (c.flash > 0 ? 0.95 : 0.72)); // a translucent lavender copy that keeps its line art: clearly an echo, not Kai and not a second player
      if (!this.cloneGlow) this.cloneGlow = this.scene.add.sprite(c.x, fy, f.key, f.frame).setBlendMode(Phaser.BlendModes.ADD);
      if (this.cloneGlow.texture.key !== f.key) this.cloneGlow.setTexture(f.key);
      this.cloneGlow
        .setFrame(f.frame)
        .setOrigin(f.ox / f.w, f.oy / f.h)
        .setPosition(Math.round(c.x), Math.round(fy) - 1)
        .setScale(scale * 1.08)
        .setDepth(9.79 + fy / 16000)
        .setVisible(!reduced)
        .setTint(0x8f9bff)
        .setAlpha(fade * (0.28 + 0.1 * Math.sin(this.cloneT * 7)));
      this.cloneGlow.tintMode = Phaser.TintModes.FILL;
    }
    if (this.has('glyph')) {
      if (!this.cloneGlyph) this.cloneGlyph = this.scene.add.image(0, 0, kkKey('glyph')).setBlendMode(Phaser.BlendModes.ADD).setDepth(12);
      this.cloneGlyph
        .setPosition(c.x, fy - 92)
        .setDisplaySize(22, 22)
        .setTint(LAV)
        .setAlpha(0.9)
        .setVisible(true).rotation += dt * 1.2;
    }
    const w = 34,
      hp = Math.max(0, c.hp / c.maxHp),
      life = Math.max(0, c.life / c.maxLife);
    this.g.fillStyle(0x050912, 0.8).fillRect(c.x - w / 2, fy - 82, w, 5);
    this.g.fillStyle(hp > 0.35 ? LAV : 0xff6a7a, 1).fillRect(c.x - w / 2 + 1, fy - 81, (w - 2) * hp, 3);
    this.g.fillStyle(SILVER, 0.7).fillRect(c.x - w / 2, fy - 76, w * life, 1.5);
  }
  private hideAll() {
    this.sigil?.setVisible(false);
    this.clone?.setVisible(false);
    this.cloneGlow?.setVisible(false);
    this.cloneGlyph?.setVisible(false);
    this.beam?.setVisible(false);
  }
  destroy() {
    this.floor.destroy();
    this.front.destroy();
    this.vfx.destroy();
    this.hideAll();
    this.sigil?.destroy();
    this.clone?.destroy();
    this.cloneGlow?.destroy();
    this.cloneGlyph?.destroy();
    this.beam?.destroy();
    this.g.destroy();
    for (const t of this.tele) t.destroy();
  }
}
