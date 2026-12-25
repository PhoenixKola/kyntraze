/** P03: the one flight effect layer for every fighter, driven by the shared flight presentation (flightPresentation.ts) and the form's own P03 element set
 *  (public/art/fx/p03/<form>/: ImageGen elements, art/p03/tools/fxkit.py). It owns every flight visual: the gather at the feet, the launch eruption and
 *  ground blast, the ribbon wake that follows the real path (tapered, length and width from the measured speed, flushed on a teleport), the form's streak and
 *  accents while cruising, the hover downwash, the slam rupture sized to the sim's real slam radius on the contact beat, and the soft touchdown. The per-hero
 *  renderers no longer draw their own flight events, so nothing is drawn twice. Bounded: one FxPool (capped) and one Graphics; no allocation per frame once warm. */
import Phaser from 'phaser';
import { FxPool } from './fxPool';
import { Ribbon } from './ribbon';
import type { FlightView } from '../../presentation/rush/flightPresentation';
import type { MotionView } from './motionSample';
import { FLY } from '../../content/kaiCombat';
import { REN_FLY } from '../../content/renCombat';
import { ASH_FLY } from '../../content/renEclipse';
import { SORA_FLY } from '../../content/soraCombat';
import { SERA_FLY } from '../../content/soraSeraph';
import { VEX_FLY } from '../../content/vexCombat';
import { ASTRA } from '../../content/astraKit';
import { kaiStyle } from './kai/kaiStyle';
import { KX, ensureKaiTextures } from './kai/kaiTex';

const STORM = kaiStyle(2);

export const P03_FX = [
  'wake',
  'launch',
  'shock',
  'accent',
  'spark',
  'ring',
  'flare',
  'trail',
  'crack',
  'dust',
  'debris',
  'scorch',
] as const;
export type P03Fx = (typeof P03_FX)[number];
export const p03FxKey = (form: string, n: string) => `p03fx-${form}-${n}`;
export const p03FxUrl = (form: string, n: string) => `/art/fx/p03/${form}/${n}.png`;
/** Registry key of the P03 art BootScene leaves for the arena to load after the HUD is up: [texture key, url][] */
export const P03_DEFERRED = 'p03-deferred-art';
/** the form folders that ship a P03 element set (a form without one draws no flight effects rather than requesting missing files) */
export const P03_FX_FORMS: ReadonlySet<string> = new Set([
  'kai',
  'ren',
  'sora',
  'vex',
  'astra',
  'kai-f1',
  'kai-f2',
  'kai-f3',
  'ren-f1',
  'ren-f2',
  'sora-f1',
  'sora-f2',
  'vex-f1',
  'vex-f2',
  'astra-f1',
  'astra-f2',
]);

/** the ribbon colours of a form (core and edge), matched to its element art */
const RIBBON: Record<string, [number, number]> = {
  kai: [0xe0f0ff, 0x2f7aff],
  ren: [0xffe0a0, 0xff5a1e],
  sora: [0xe8ffff, 0x2ad0d8],
  vex: [0xf0e8ff, 0x9a88c8],
  astra: [0xfff0c0, 0xd8a030],
  'kai-f1': [0xffe0a0, 0xff7a1e],
  'kai-f2': [0xfff4b0, 0xffc21a],
  'kai-f3': [0xffffff, 0xb8c8e0],
  'ren-f1': [0xffb0a0, 0xd81e2a],
  'ren-f2': [0xffc890, 0x5a4a48],
  'sora-f1': [0xe8f6ff, 0x3a9cff],
  'sora-f2': [0xfff0ff, 0xc890e8],
  'vex-f1': [0xf0d8ff, 0x8a4cf0],
  'vex-f2': [0xffffff, 0x3a3e48],
  'astra-f1': [0xf2fffc, 0x58c8bc],
  'astra-f2': [0xfff2c8, 0xe8a82a],
};
/** Stillfire Apex lifts and lands without the pale cloud: no dust puffs, the white ground hoops become faint silver-violet ripples and the slam plate is softer */
const QUIET: Record<string, { tint: number }> = { 'kai-f3': { tint: kaiStyle(3).mid } };
/** the sim's slam radius for a hero's form (world px): the contact rupture never claims more reach than the damage */
function slamRadius(hero: string, form: number): number {
  switch (hero) {
    case 'kai':
      return FLY.slam.r;
    case 'ren':
      return form === 2 ? ASH_FLY.slamR : REN_FLY.slamR;
    case 'sora':
      return form === 2 ? SERA_FLY.slamR : SORA_FLY.slamR;
    case 'vex':
      return VEX_FLY.form[form === 2 ? 2 : 1].slamR;
    case 'astra':
      return ASTRA.fly.slamR[Math.min(2, form)] || 110;
    default:
      return 110;
  }
}
export interface FlightFxIn {
  dt: number;
  view: FlightView;
  motion: MotionView;
  form: string | null;
  hero: string;
  formIndex: number;
  x: number;
  gy: number;
  bodyY: number;
  scale: number;
  reduced: boolean;
  crowded: boolean;
  running: boolean;
}

export class FlightFx {
  private readonly pool: FxPool;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly wake = new Ribbon(16);
  private readonly smear = new Ribbon(10);
  private clock = 0;
  private gPeak = 0;
  private gDx = 0;
  private gDy = 0;
  private wasDash = false;
  private skidT = 0;
  private stepT = 0;
  private trailT = 0;
  private accentT = 0;
  private sparkT = 0;
  private downT = 0;
  private shake = 0;
  private lastForm: string | null = null;
  private zapT = 0;
  private burstT = 0;
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly mine: boolean,
  ) {
    ensureKaiTextures(scene);
    this.pool = new FxPool(scene, 110);
    this.g = scene.add.graphics().setDepth(9.45).setBlendMode(Phaser.BlendModes.ADD);
  }
  /** camera kick requests of this frame (a partner's flight never shakes the shared camera) */
  takeShake() {
    const s = this.mine ? this.shake : 0;
    this.shake = 0;
    return s;
  }
  private has(form: string, n: P03Fx) {
    return this.scene.textures.exists(p03FxKey(form, n));
  }
  private put(form: string, n: P03Fx, o: Omit<Parameters<FxPool['spawn']>[0], 'key'>) {
    const q = QUIET[form];
    if (q) {
      if (n === 'dust') return;
      if (n === 'ring' || n === 'shock') o = { ...o, tint: q.tint, a0: (o.a0 ?? 1) * 0.4 };
      else if (n === 'scorch' || n === 'crack') o = { ...o, a0: (o.a0 ?? 1) * (n === 'crack' ? 0.7 : 0.5) };
    }
    if (this.has(form, n))
      this.pool.spawn({
        key: p03FxKey(form, n),
        blend: n === 'crack' || n === 'dust' || n === 'debris' || n === 'scorch' ? 'normal' : 'add',
        ...o,
      });
  }
  update(i: FlightFxIn) {
    const dt = i.running ? i.dt : 0,
      v = i.view,
      f = i.form,
      sc = i.scale / 0.5;
    this.clock += dt;
    this.g.clear();
    if (!f) {
      this.pool.update(dt);
      return;
    }
    if (f !== this.lastForm) {
      this.wake.clear();
      this.lastForm = f;
    }
    const R = slamRadius(i.hero, i.formIndex),
      chestY = i.bodyY - 34 * sc,
      [core, edge] = RIBBON[f] ?? [0xffffff, 0xcccccc],
      calm = i.reduced;
    // gather: energy drawn in to the feet while an accepted lift is pending
    if (v.phase === 'gather' && dt > 0 && !calm) {
      this.sparkT -= dt;
      if (this.sparkT <= 0) {
        this.sparkT = 0.05;
        const a = Math.random() * Math.PI * 2,
          r = 46 * sc;
        this.put(f, 'spark', {
          x: i.x + Math.cos(a) * r,
          y: i.gy + Math.sin(a) * r * 0.45,
          vx: -Math.cos(a) * r * 3,
          vy: -Math.sin(a) * r * 1.35,
          life: 0.3,
          depth: 9.6,
          s0: 0.14 * sc,
          s1: 0.05 * sc,
          a0: 0.9,
          a1: 0,
        });
      }
    }
    if (v.launch) {
      this.put(f, 'launch', {
        x: i.x,
        y: i.gy + 4,
        depth: 9.6,
        life: 0.34,
        s0: 0.32 * sc,
        s1: 0.62 * sc,
        sy: 1.25,
        a0: 1,
        a1: 0,
        oy: 0.92,
      });
      this.put(f, 'dust', { x: i.x, y: i.gy + 6, depth: 4.2, life: 0.55, s0: 0.22 * sc, s1: 0.62 * sc, sy: 1, a0: 0.9, a1: 0 });
      this.put(f, 'ring', { x: i.x, y: i.gy + 4, depth: 4.3, life: 0.32, s0: 0.15 * sc, s1: 0.55 * sc, a0: 0.9, a1: 0 });
      if (!calm) this.shake = Math.max(this.shake, 0.0016);
      this.wake.clear();
    }
    if (v.airborne) {
      if (i.motion.kind === 'teleport') this.wake.clear(); // a blink is never smeared into a ribbon
      this.wake.push(i.x, chestY, this.clock);
      this.wake.draw(this.g, this.clock, 0.32, 9 * sc * (0.5 + v.wake), calm ? 0.5 * v.wake : v.wake, core, edge);
      const sp = i.motion.speed,
        dir = Math.atan2(i.motion.vy, i.motion.vx);
      if (!calm && sp > 120 && dt > 0) {
        this.trailT -= dt * (0.6 + v.wake * 1.8);
        if (this.trailT <= 0) {
          this.trailT = 0.06;
          this.put(f, 'trail', {
            x: i.x - Math.cos(dir) * 18 * sc + (Math.random() - 0.5) * 10 * sc,
            y: chestY - Math.sin(dir) * 10 * sc + (Math.random() - 0.5) * 12 * sc,
            vx: -Math.cos(dir) * 90,
            vy: -Math.sin(dir) * 90,
            rot: dir,
            life: 0.3,
            depth: 9.5,
            s0: 0.24 * sc,
            s1: 0.1 * sc,
            a0: 0.8,
            a1: 0,
          });
        }
        this.accentT -= dt;
        if (this.accentT <= 0 && sp > 220) {
          this.accentT = 0.28 + Math.random() * 0.2;
          this.put(f, 'accent', {
            x: i.x - Math.cos(dir) * 40 * sc,
            y: chestY - Math.sin(dir) * 22 * sc,
            rot: dir + (Math.random() - 0.5) * 0.8,
            life: 0.2,
            depth: 9.5,
            s0: 0.26 * sc,
            s1: 0.3 * sc,
            a0: 0.85,
            a1: 0,
          });
        }
      }
      if (i.hero === 'kai' && i.formIndex === 2 && dt > 0) this.storm(i, sp, dir, chestY, sc, calm, dt);
      if (sp > 160)
        this.put(f, 'wake', {
          x: i.x - Math.cos(dir) * 6 * sc,
          y: chestY - Math.sin(dir) * 4 * sc,
          rot: dir,
          ox: 0.92,
          life: dt > 0 ? Math.max(dt, 1 / 60) * 1.05 : 0.02,
          depth: 9.48,
          s0: (0.42 + 0.3 * v.wake) * sc,
          sy: 0.75,
          a0: calm ? 0.3 : 0.22 + 0.4 * v.wake,
          a1: calm ? 0.3 : 0.22 + 0.4 * v.wake,
        });
      else if (dt > 0) {
        this.downT -= dt;
        if (this.downT <= 0) {
          this.downT = 0.42;
          this.put(f, 'ring', { x: i.x, y: i.gy + 3, depth: 4.3, life: 0.5, s0: 0.12 * sc, s1: 0.3 * sc, a0: calm ? 0.25 : 0.45, a1: 0 });
        }
      } // hover downwash on the ground
    } else if (v.phase !== 'slam' && v.phase !== 'land') this.wake.clear();
    else this.wake.draw(this.g, this.clock, 0.32, 9 * sc * (0.5 + v.wake * 0.5), v.wake * 0.5 * (calm ? 0.5 : 1), core, edge); // the wake tapers out behind the descent
    if (v.contact) {
      // the sim applied the slam on the release tick: the rupture meets the body on the contact beat, at the real radius
      const w = (R * 2) / 256;
      this.put(f, 'crack', { x: i.x, y: i.gy + 4, depth: 3.9, life: 1.6, s0: w * 0.85, s1: w, a0: 1, a1: 0 });
      this.put(f, 'shock', { x: i.x, y: i.gy + 2, depth: 4.4, life: 0.36, s0: w * 0.35, s1: w * 1.1, a0: 1, a1: 0 });
      this.put(f, 'scorch', { x: i.x, y: i.gy + 4, depth: 3.85, life: 2.0, s0: w * 0.9, s1: w * 0.95, a0: 0.45, a1: 0 });
      if (!calm) {
        this.put(f, 'dust', { x: i.x, y: i.gy + 6, depth: 4.25, life: 0.7, s0: w * 0.5, s1: w * 1.2, a0: 0.9, a1: 0 });
        this.put(f, 'launch', { x: i.x, y: i.gy + 4, depth: 9.6, life: 0.26, s0: 0.3 * sc, s1: 0.5 * sc, sy: 0.9, a0: 1, a1: 0, oy: 0.92 });
        for (let k = 0; k < (i.crowded ? 3 : 6); k++) {
          const a = (k / 6) * Math.PI * 2 + Math.random() * 0.6,
            s = 140 + Math.random() * 120;
          this.put(f, 'debris', {
            x: i.x,
            y: i.gy,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s * 0.5 - 60,
            ay: 320,
            rot: a,
            spin: (Math.random() - 0.5) * 8,
            life: 0.55,
            depth: 9.55,
            s0: 0.12 * sc,
            s1: 0.1 * sc,
            a0: 1,
            a1: 0,
          });
        }
        for (let k = 0; k < 4; k++) {
          const a = Math.random() * Math.PI * 2;
          this.put(f, 'spark', {
            x: i.x + Math.cos(a) * R * 0.4,
            y: i.gy + Math.sin(a) * R * 0.2,
            life: 0.22,
            depth: 9.6,
            s0: 0.2 * sc,
            s1: 0.05 * sc,
            a0: 1,
            a1: 0,
            delay: k * 0.03,
          });
        }
        this.shake = Math.max(this.shake, 0.0042);
      }
    }
    if (v.phase === 'ground') this.ground(i, f, dt, sc, core, edge, calm);
    else {
      this.smear.clear();
      this.wasDash = false;
      this.gPeak = 0;
    }
    if (v.touchdown) {
      this.put(f, 'dust', { x: i.x, y: i.gy + 6, depth: 4.2, life: 0.45, s0: 0.16 * sc, s1: 0.38 * sc, a0: 0.75, a1: 0 });
      this.put(f, 'ring', { x: i.x, y: i.gy + 4, depth: 4.3, life: 0.28, s0: 0.12 * sc, s1: 0.34 * sc, a0: 0.6, a1: 0 });
    }
    this.pool.update(dt);
  }
  /** P03 ground motion beats, all read from the measured motion sample (never from input): a push-off puff when a run starts from rest, a skid when a run
   *  stops hard or reverses, a dust kick and a tapered low smear through a dash, and a brake puff where the dash ends. Small and short so crowds stay readable. */
  private ground(i: FlightFxIn, f: string, dt: number, sc: number, core: number, edge: number, calm: boolean) {
    const m = i.motion,
      sp = m.speed,
      dash = m.kind === 'dash',
      fy = i.gy + 4;
    if (dt <= 0) return;
    this.skidT = Math.max(0, this.skidT - dt);
    this.stepT = Math.max(0, this.stepT - dt);
    const ux = sp > 1 ? m.vx / sp : 0,
      uy = sp > 1 ? m.vy / sp : 0,
      puff = (x: number, y: number, s: number, a: number, vx = 0, vy = 0) =>
        this.put(f, 'dust', { x, y, vx, vy, depth: 4.2, life: 0.42, s0: s * 0.5 * sc, s1: s * sc, sy: 0.7, a0: a, a1: 0 });
    if (m.kind === 'teleport') {
      this.smear.clear();
      this.wasDash = false;
      this.gPeak = 0;
      return;
    }
    if (dash && !this.wasDash) {
      // dash start: dust kicked back from the planted foot, a short ring
      puff(i.x - ux * 10 * sc, fy, 0.3, 0.85, -ux * 70, -uy * 30);
      this.put(f, 'ring', { x: i.x, y: fy, depth: 4.3, life: 0.22, s0: 0.08 * sc, s1: 0.26 * sc, a0: calm ? 0.35 : 0.6, a1: 0 });
      this.smear.clear();
    }
    if (dash) {
      this.smear.push(i.x, i.bodyY - 22 * sc, this.clock);
      this.smear.draw(this.g, this.clock, 0.12, 6 * sc, calm ? 0.25 : 0.5, core, edge);
    } else if (this.wasDash) {
      // dash end: the body catches itself, dust thrown forward along the travel
      const bx = this.gDx,
        by = this.gDy;
      puff(i.x + bx * 8 * sc, fy, 0.26, 0.8, bx * 60, by * 25);
      if (!calm)
        this.put(f, 'spark', { x: i.x + bx * 12 * sc, y: fy - 2, life: 0.16, depth: 9.5, s0: 0.12 * sc, s1: 0.03 * sc, a0: 0.9, a1: 0 });
      this.smear.draw(this.g, this.clock, 0.12, 6 * sc, calm ? 0.25 : 0.5, core, edge);
      this.skidT = 0.2;
    } else this.smear.draw(this.g, this.clock, 0.12, 6 * sc, calm ? 0.25 : 0.5, core, edge);
    if (!dash) {
      const storm = i.hero === 'kai' && i.formIndex === 2 && !calm;
      if (this.gPeak < 30 && sp > 70 && this.stepT <= 0) {
        puff(i.x - ux * 8 * sc, fy, 0.18, 0.55, -ux * 40, -uy * 15);
        this.stepT = 0.3;
        if (storm) for (const s of [-1, 1]) this.zap(i.x, fy - 2, Math.atan2(-uy * 0.4, -ux || -1) + s * 0.5, 22 * sc, 0.14);
      } // push-off from rest
      const dot = ux * this.gDx + uy * this.gDy;
      if (this.skidT <= 0 && this.gPeak > 110 && (sp < 35 || (sp > 50 && dot < -0.35))) {
        puff(i.x + this.gDx * 10 * sc, fy, 0.22, 0.65, this.gDx * 45, this.gDy * 18);
        this.skidT = 0.35;
        if (storm)
          for (const s of [-1, 0, 1])
            this.zap(i.x + this.gDx * 8 * sc, fy - 2, Math.atan2(this.gDy * 0.4, this.gDx) + s * 0.6, 26 * sc, 0.16);
      } // a hard stop or a reversal skids
    }
    if (sp > 60) {
      this.gDx = ux;
      this.gDy = uy;
    }
    this.gPeak = Math.max(sp, this.gPeak - dt * 420);
    this.wasDash = dash;
  }
  /** Pass D1, Cometheart in flight: short jagged lightning cut behind the real path (never a long ghost), and a directional air burst when he banks hard or brakes */
  private storm(i: FlightFxIn, sp: number, dir: number, chestY: number, sc: number, calm: boolean, dt: number) {
    const back = dir + Math.PI;
    this.zapT -= dt;
    if (sp > 140 && this.zapT <= 0) {
      this.zapT = calm ? 0.2 : 0.07;
      this.zap(
        i.x + Math.cos(back) * 10 * sc,
        chestY + 6 * sc + (Math.random() - 0.5) * 14 * sc,
        back + (Math.random() - 0.5) * 0.5,
        (26 + Math.random() * 18) * sc,
        0.12,
      );
    }
    this.burstT = Math.max(0, this.burstT - dt);
    if (!calm && this.burstT <= 0 && sp > 90 && (Math.abs(i.motion.turn) > 6 || i.motion.accel < -900)) {
      this.burstT = 0.35;
      for (let k = -2; k <= 2; k++) this.zap(i.x, chestY + 8 * sc, back + k * 0.32, (30 + 8 * (2 - Math.abs(k))) * sc, 0.16);
      this.pool.spawn({
        key: KX.rimS,
        x: i.x,
        y: chestY + 8 * sc,
        depth: 9.5,
        blend: 'add',
        tint: STORM.hot,
        life: 0.2,
        s0: 0.15 * sc,
        s1: 0.45 * sc,
        a0: 0.8,
        a1: 0,
      });
    }
  }
  private zap(x0: number, y0: number, a: number, L: number, life: number) {
    let px = x0,
      py = y0;
    const nx = -Math.sin(a),
      ny = Math.cos(a);
    for (let k = 1; k <= 3; k++) {
      const u = k / 3,
        j = k === 3 ? 0 : (Math.random() - 0.5) * L * 0.45,
        qx = x0 + Math.cos(a) * L * u + nx * j,
        qy = y0 + Math.sin(a) * L * u + ny * j,
        d = Math.hypot(qx - px, qy - py),
        r = Math.atan2(qy - py, qx - px);
      this.pool.spawn({
        key: KX.bolt,
        x: px,
        y: py,
        depth: 9.52,
        blend: 'add',
        tint: STORM.hot,
        rot: r,
        ox: 0,
        life,
        s0: d / 64,
        s1: d / 64,
        sy: 2.2,
        a0: 0.5,
        a1: 0,
      });
      this.pool.spawn({
        key: KX.bolt,
        x: px,
        y: py,
        depth: 9.53,
        blend: 'add',
        tint: STORM.core,
        rot: r,
        ox: 0,
        life,
        s0: d / 64,
        s1: d / 64,
        sy: 0.7,
        a0: 1,
        a1: 0,
      });
      px = qx;
      py = qy;
    }
  }
  destroy() {
    this.pool.clear();
    this.g.destroy();
  }
}
