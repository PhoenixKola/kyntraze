/** P03: the one flight effect layer for every fighter, driven by the shared flight presentation (flightPresentation.ts) and the form's own P03 element set
 *  (public/art/fx/p03/<form>/: ImageGen elements, art/p03/tools/fxkit.py). It owns every flight visual: the gather at the feet, the launch eruption and
 *  ground blast, the ribbon wake that follows the real path (tapered, length and width from the measured speed, flushed on a teleport), the form's streak and
 *  accents while cruising, the hover downwash, the slam rupture sized to the sim's real slam radius on the contact beat, and the soft touchdown. The per-hero
 *  renderers no longer draw their own flight events, so nothing is drawn twice. Bounded: one FxPool (capped) and one Graphics; no allocation per frame once warm. */
import Phaser from 'phaser';
import { FxPool } from './fxPool';
import { Ribbon } from './ribbon';
import type { FlightView } from './flightPresentation';
import type { MotionView } from './motionSample';
import { FLY } from '../../content/kaiCombat';
import { REN_FLY } from '../../content/renCombat';
import { ASH_FLY } from '../../content/renEclipse';
import { SORA_FLY } from '../../content/soraCombat';
import { SERA_FLY } from '../../content/soraSeraph';
import { VEX_FLY } from '../../content/vexCombat';
import { ASTRA } from '../../content/astraKit';

export const P03_FX = ['wake', 'launch', 'shock', 'accent', 'spark', 'ring', 'flare', 'trail', 'crack', 'dust', 'debris', 'scorch'] as const;
export type P03Fx = (typeof P03_FX)[number];
export const p03FxKey = (form: string, n: string) => `p03fx-${form}-${n}`;
export const p03FxUrl = (form: string, n: string) => `/art/fx/p03/${form}/${n}.png`;
/** the form folders that ship a P03 element set (a form without one draws no flight effects rather than requesting missing files) */
export const P03_FX_FORMS: ReadonlySet<string> = new Set(['kai-f1', 'kai-f2', 'kai-f3', 'ren-f1', 'ren-f2', 'sora-f1', 'sora-f2', 'vex-f1', 'vex-f2', 'astra-f1', 'astra-f2']);

/** the ribbon colours of a form (core and edge), matched to its element art */
const RIBBON: Record<string, [number, number]> = {
  'kai-f1': [0xffe0a0, 0xff7a1e], 'kai-f2': [0xfff4b0, 0xffc21a], 'kai-f3': [0xffffff, 0xb8c8e0], 'ren-f1': [0xffb0a0, 0xd81e2a], 'ren-f2': [0xffc890, 0x5a4a48],
  'sora-f1': [0xe8f6ff, 0x3a9cff], 'sora-f2': [0xfff0ff, 0xc890e8], 'vex-f1': [0xf0d8ff, 0x8a4cf0], 'vex-f2': [0xffffff, 0x3a3e48], 'astra-f1': [0xf2fffc, 0x58c8bc], 'astra-f2': [0xfff2c8, 0xe8a82a],
};
/** the sim's slam radius for a hero's form (world px): the contact rupture never claims more reach than the damage */
export function slamRadius(hero: string, form: number): number {
  switch (hero) {
    case 'kai': return FLY.slam.r;
    case 'ren': return form === 2 ? ASH_FLY.slamR : REN_FLY.slamR;
    case 'sora': return form === 2 ? SERA_FLY.slamR : SORA_FLY.slamR;
    case 'vex': return VEX_FLY.form[form === 2 ? 2 : 1].slamR;
    case 'astra': return ASTRA.fly.slamR[Math.min(2, form)] || 110;
    default: return 110;
  }
}
export interface FlightFxIn { dt: number; view: FlightView; motion: MotionView; form: string | null; hero: string; formIndex: number; x: number; gy: number; bodyY: number; scale: number; reduced: boolean; crowded: boolean; running: boolean }

export class FlightFx {
  private readonly pool: FxPool; private readonly g: Phaser.GameObjects.Graphics;
  private readonly wake = new Ribbon(16); private clock = 0;
  private trailT = 0; private accentT = 0; private sparkT = 0; private downT = 0; private shake = 0; private lastForm: string | null = null;
  constructor(private readonly scene: Phaser.Scene, private readonly mine: boolean) { this.pool = new FxPool(scene, 90); this.g = scene.add.graphics().setDepth(9.45).setBlendMode(Phaser.BlendModes.ADD); }
  /** camera kick requests of this frame (a partner's flight never shakes the shared camera) */
  takeShake() { const s = this.mine ? this.shake : 0; this.shake = 0; return s; }
  private has(form: string, n: P03Fx) { return this.scene.textures.exists(p03FxKey(form, n)); }
  private put(form: string, n: P03Fx, o: Omit<Parameters<FxPool['spawn']>[0], 'key'>) { if (this.has(form, n)) this.pool.spawn({ key: p03FxKey(form, n), blend: n === 'crack' || n === 'dust' || n === 'debris' || n === 'scorch' ? 'normal' : 'add', ...o }); }
  update(i: FlightFxIn) {
    const dt = i.running ? i.dt : 0, v = i.view, f = i.form, sc = i.scale / 0.5; this.clock += dt; this.g.clear();
    if (!f) { this.pool.update(dt); return; }
    if (f !== this.lastForm) { this.wake.clear(); this.lastForm = f; }
    const R = slamRadius(i.hero, i.formIndex), chestY = i.bodyY - 34 * sc, [core, edge] = RIBBON[f] ?? [0xffffff, 0xcccccc], calm = i.reduced;
    // gather: energy drawn in to the feet while an accepted lift is pending
    if (v.phase === 'gather' && dt > 0 && !calm) {
      this.sparkT -= dt; if (this.sparkT <= 0) { this.sparkT = 0.05; const a = Math.random() * Math.PI * 2, r = 46 * sc; this.put(f, 'spark', { x: i.x + Math.cos(a) * r, y: i.gy + Math.sin(a) * r * 0.45, vx: -Math.cos(a) * r * 3, vy: -Math.sin(a) * r * 1.35, life: 0.3, depth: 9.6, s0: 0.14 * sc, s1: 0.05 * sc, a0: 0.9, a1: 0 }); }
    }
    if (v.launch) {
      this.put(f, 'launch', { x: i.x, y: i.gy + 4, depth: 9.6, life: 0.34, s0: 0.32 * sc, s1: 0.62 * sc, sy: 1.25, a0: 1, a1: 0, oy: 0.92 });
      this.put(f, 'dust', { x: i.x, y: i.gy + 6, depth: 4.2, life: 0.55, s0: 0.22 * sc, s1: 0.62 * sc, sy: 1, a0: 0.9, a1: 0 });
      this.put(f, 'ring', { x: i.x, y: i.gy + 4, depth: 4.3, life: 0.32, s0: 0.15 * sc, s1: 0.55 * sc, a0: 0.9, a1: 0 });
      if (!calm) this.shake = Math.max(this.shake, 0.0016);
      this.wake.clear();
    }
    if (v.airborne) {
      if (i.motion.kind === 'teleport') this.wake.clear();   // a blink is never smeared into a ribbon
      this.wake.push(i.x, chestY, this.clock); this.wake.draw(this.g, this.clock, 0.32, 9 * sc * (0.5 + v.wake), calm ? 0.5 * v.wake : v.wake, core, edge);
      const sp = i.motion.speed, dir = Math.atan2(i.motion.vy, i.motion.vx);
      if (!calm && sp > 120 && dt > 0) {
        this.trailT -= dt * (0.6 + v.wake * 1.8); if (this.trailT <= 0) { this.trailT = 0.06; this.put(f, 'trail', { x: i.x - Math.cos(dir) * 18 * sc + (Math.random() - 0.5) * 10 * sc, y: chestY - Math.sin(dir) * 10 * sc + (Math.random() - 0.5) * 12 * sc, vx: -Math.cos(dir) * 90, vy: -Math.sin(dir) * 90, rot: dir, life: 0.3, depth: 9.5, s0: 0.24 * sc, s1: 0.1 * sc, a0: 0.8, a1: 0 }); }
        this.accentT -= dt; if (this.accentT <= 0 && sp > 220) { this.accentT = 0.28 + Math.random() * 0.2; this.put(f, 'accent', { x: i.x - Math.cos(dir) * 40 * sc, y: chestY - Math.sin(dir) * 22 * sc, rot: dir + (Math.random() - 0.5) * 0.8, life: 0.2, depth: 9.5, s0: 0.26 * sc, s1: 0.3 * sc, a0: 0.85, a1: 0 }); }
      }
      if (sp > 160) this.put(f, 'wake', { x: i.x - Math.cos(dir) * 6 * sc, y: chestY - Math.sin(dir) * 4 * sc, rot: dir, ox: 0.92, life: dt > 0 ? Math.max(dt, 1 / 60) * 1.05 : 0.02, depth: 9.48, s0: (0.42 + 0.3 * v.wake) * sc, sy: 0.75, a0: calm ? 0.3 : 0.22 + 0.4 * v.wake, a1: calm ? 0.3 : 0.22 + 0.4 * v.wake });
      else if (dt > 0) { this.downT -= dt; if (this.downT <= 0) { this.downT = 0.42; this.put(f, 'ring', { x: i.x, y: i.gy + 3, depth: 4.3, life: 0.5, s0: 0.12 * sc, s1: 0.3 * sc, a0: calm ? 0.25 : 0.45, a1: 0 }); } }   // hover downwash on the ground
    } else if (v.phase !== 'slam' && v.phase !== 'land') this.wake.clear();
    else this.wake.draw(this.g, this.clock, 0.32, 9 * sc * (0.5 + v.wake * 0.5), v.wake * 0.5 * (calm ? 0.5 : 1), core, edge);   // the wake tapers out behind the descent
    if (v.contact) {   // the sim applied the slam on the release tick: the rupture meets the body on the contact beat, at the real radius
      const w = (R * 2) / 256;
      this.put(f, 'crack', { x: i.x, y: i.gy + 4, depth: 3.9, life: 1.6, s0: w * 0.85, s1: w, a0: 1, a1: 0 });
      this.put(f, 'shock', { x: i.x, y: i.gy + 2, depth: 4.4, life: 0.36, s0: w * 0.35, s1: w * 1.1, a0: 1, a1: 0 });
      this.put(f, 'scorch', { x: i.x, y: i.gy + 4, depth: 3.85, life: 2.0, s0: w * 0.9, s1: w * 0.95, a0: 0.45, a1: 0 });
      if (!calm) {
        this.put(f, 'dust', { x: i.x, y: i.gy + 6, depth: 4.25, life: 0.7, s0: w * 0.5, s1: w * 1.2, a0: 0.9, a1: 0 });
        this.put(f, 'launch', { x: i.x, y: i.gy + 4, depth: 9.6, life: 0.26, s0: 0.3 * sc, s1: 0.5 * sc, sy: 0.9, a0: 1, a1: 0, oy: 0.92 });
        for (let k = 0; k < (i.crowded ? 3 : 6); k++) { const a = (k / 6) * Math.PI * 2 + Math.random() * 0.6, s = 140 + Math.random() * 120; this.put(f, 'debris', { x: i.x, y: i.gy, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5 - 60, ay: 320, rot: a, spin: (Math.random() - 0.5) * 8, life: 0.55, depth: 9.55, s0: 0.12 * sc, s1: 0.1 * sc, a0: 1, a1: 0 }); }
        for (let k = 0; k < 4; k++) { const a = Math.random() * Math.PI * 2; this.put(f, 'spark', { x: i.x + Math.cos(a) * R * 0.4, y: i.gy + Math.sin(a) * R * 0.2, life: 0.22, depth: 9.6, s0: 0.2 * sc, s1: 0.05 * sc, a0: 1, a1: 0, delay: k * 0.03 }); }
        this.shake = Math.max(this.shake, 0.0042);
      }
    }
    if (v.touchdown) { this.put(f, 'dust', { x: i.x, y: i.gy + 6, depth: 4.2, life: 0.45, s0: 0.16 * sc, s1: 0.38 * sc, a0: 0.75, a1: 0 }); this.put(f, 'ring', { x: i.x, y: i.gy + 4, depth: 4.3, life: 0.28, s0: 0.12 * sc, s1: 0.34 * sc, a0: 0.6, a1: 0 }); }
    this.pool.update(dt);
  }
  destroy() { this.pool.clear(); this.g.destroy(); }
}
