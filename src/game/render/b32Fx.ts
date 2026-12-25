/** B32 ability identity layer: contact-aware, per-hero effect grammar on top of the existing kit renderers. Pure projection of sim state (abilityEvents, cast, hx fields, the Silver Echo);
 *  it never decides anything. Kai: lightning rush + crack + whiff/contact split; Silver Echo manifest / target / strike / expiry; Surge Step state. Sora: crystal. Ren: force. Vex: void.
 *  Art: ImageGen sheets cut by art/b32/process.py. Every effect is gated on what the simulation reports (hits, perfect, miss), so a miss never plays an impact. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import { KAI_GROUND_DY } from '../../assets/kaiAnimation';
import { blueKey } from './vexTint';
import { ImpactDirector } from './impactDirector';

export const B32_FX = [
  'kl_arc',
  'kl_fork',
  'kl_snap',
  'kl_coil',
  'kl_web',
  'kl_strike',
  'ki_star',
  'ki_crack',
  'ki_crescent',
  'ki_ring',
  'ki_claw',
  'ki_comet',
  'ks_cut',
  'ks_shards',
  'ks_sigil',
  'ks_fall',
  'ks_wisp',
  'ks_reticle',
] as const;
export const b32Key = (n: string) => `b32-${n}`;
export const b32Url = (n: string) => `/art/b32/${n}.webp`;
const GY = KAI_GROUND_DY,
  MID = GY - 34; // sprite-space offset of the body centre / feet from the sim position
const ang = (dx: number, dy: number) => Math.atan2(dy, dx);
interface Pop {
  im: Phaser.GameObjects.Image;
  t: number;
  dur: number;
  w: number;
  grow: number;
  vx: number;
  vy: number;
  spin: number;
  fade: 'out' | 'inout' | 'snap';
  a: number;
}
interface PopOpt {
  depth?: number;
  blend?: Phaser.BlendModes;
  rot?: number;
  origin?: [number, number];
  sy?: number;
  vx?: number;
  vy?: number;
  spin?: number;
  grow?: number;
  fade?: 'out' | 'inout' | 'snap';
  blue?: boolean;
  tint?: number;
  a?: number;
}
const MAX_POPS = 140;

export class B32Fx {
  private pops: Pop[] = [];
  private g: Phaser.GameObjects.Graphics;
  private ga: Phaser.GameObjects.Graphics;
  private lastEvent = 0;
  private readonly director = new ImpactDirector();
  private shake = 0;
  private beat = 0;
  private surgeClock = 0;
  constructor(private readonly scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(3.65);
    this.ga = scene.add.graphics().setDepth(3.66).setBlendMode(Phaser.BlendModes.ADD);
  }
  takeHitstop() {
    return this.director.take();
  }
  takeShake() {
    const v = this.shake;
    this.shake = 0;
    return v;
  }
  private has(n: string) {
    return this.scene.textures.exists(b32Key(n));
  }
  private pop(n: string, x: number, y: number, w: number, dur: number, o: PopOpt = {}) {
    if (!this.has(n) || this.pops.length >= MAX_POPS) return null;
    const im = this.scene.add
      .image(x, y, o.blue ? blueKey(this.scene, b32Key(n)) : b32Key(n))
      .setDepth(o.depth ?? 11.5)
      .setBlendMode(o.blend ?? Phaser.BlendModes.ADD)
      .setAlpha(0)
      .setRotation(o.rot ?? 0);
    if (o.origin) im.setOrigin(...o.origin);
    if (o.tint !== undefined) im.setTint(o.tint);
    this.pops.push({
      im,
      t: 0,
      dur,
      w,
      grow: o.grow ?? 1.2,
      vx: o.vx ?? 0,
      vy: o.vy ?? 0,
      spin: o.spin ?? 0,
      fade: o.fade ?? 'out',
      a: o.a ?? 1,
    });
    (im as unknown as { sy: number }).sy = o.sy ?? 1;
    return im;
  }
  /** Flat ground-plane variant (feet level, squashed like the arena's other floor marks). */
  private flat(n: string, x: number, y: number, w: number, dur: number, o: PopOpt = {}) {
    return this.pop(n, x, y, w, dur, { depth: 3.7, sy: 0.5, ...o });
  }
  private heavy(w: 'heavy' | 'finisher', reduced: boolean) {
    this.director.request(w, reduced);
  }
  private kick(v: number, reduced: boolean) {
    if (!reduced) this.shake = Math.max(this.shake, v);
  }

  update(dt: number, s: GameState, reduced: boolean, crowded: boolean) {
    this.g.clear();
    this.ga.clear();
    this.director.tick(s.phase === 'running' ? dt : 0);
    const p = s.player,
      k = s.hx.kk,
      gl = crowded ? 0.6 : 1,
      R = Math.random;
    for (const ev of s.abilityEvents)
      if (ev.id > this.lastEvent) {
        this.lastEvent = ev.id;
        if (s.hero === 'kai') this.onEvent(ev, s, reduced);
      } // Ren, Sora, Vex and Astra: their own Pass E presenter owns every move
    // ---- pops
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const q = this.pops[i];
      q.t += dt;
      const u = q.t / q.dur;
      if (u >= 1) {
        q.im.destroy();
        this.pops.splice(i, 1);
        continue;
      }
      const sc = (q.w / q.im.width) * (1 + (q.grow - 1) * (1 - (1 - u) ** 2));
      q.im.setScale(sc, sc * (q.im as unknown as { sy: number }).sy);
      q.im.setAlpha(
        q.a *
          (q.fade === 'inout'
            ? Math.sin(u * Math.PI)
            : q.fade === 'snap'
              ? u < 0.5
                ? 1
                : 1 - (u - 0.5) / 0.5
              : u < 0.1
                ? u / 0.1
                : 1 - (u - 0.1) / 0.9),
      );
      q.im.x += q.vx * dt;
      q.im.y += q.vy * dt;
      if (q.spin) q.im.rotation += q.spin * dt;
    }
    if (s.phase !== 'running') return;
    const hero = s.hero;
    // Meteor Drive's wind-up, projection and strikes are drawn by KaiKitFx
    // Silver Echo's floor mark, target cue and life read are drawn by KaiKitFx
    // ---- Surge Step: speed streaks and crackle while the buff is live and Kai is actually moving
    if (hero === 'kai' && k && k.surge > 0 && p.form === 0 && !reduced) {
      const sp = Math.hypot(p.vx, p.vy);
      this.surgeClock += dt;
      if (sp > 30 && this.surgeClock > 0.075) {
        this.surgeClock = 0;
        const a = ang(p.vx, p.vy);
        this.pop('kl_arc', p.x - Math.cos(a) * 14, p.y + MID + 8, 96, 0.2, {
          depth: 9,
          rot: a + Math.PI,
          origin: [0, 0.5],
          blue: true,
          grow: 1.1,
          a: 0.55 * gl,
        });
        if (Math.random() < 0.3)
          this.pop('kl_snap', p.x, p.y + GY - 6, 50, 0.14, { depth: 9.1, rot: Math.random() * 6.28, blue: true, a: 0.7 });
      }
      if (sp <= 30 && this.surgeClock > 0.45) {
        this.surgeClock = 0;
        this.pop('kl_snap', p.x + (R() - 0.5) * 16, p.y + GY - 8, 46, 0.18, { depth: 9.1, rot: R() * 6.28, blue: true, a: 0.6 });
      }
    }
    // Surge Step's boots ring is drawn smoothly by KaiKitFx
  }

  private onEvent(ev: GameState['abilityEvents'][number], s: GameState, reduced: boolean) {
    const { x, y } = ev,
      n = ev.n ?? 0,
      kind = ev.kind,
      p = s.player;
    const R = Math.random;
    switch (kind) {
      /* ---------------------------------------------------------------- Kai: Meteor Drive */
      case 'meteor_start':
        this.beat = 0;
        break;
      case 'meteor_beat': {
        // the strike visuals are KaiKitFx's; the hit-stop and camera kick stay with the impact director
        const last = n >= 100,
          h = last ? n - 100 : n;
        if (h > 0) {
          this.heavy(last ? 'finisher' : 'heavy', reduced);
          this.kick(last ? 0.0042 : 0.0018, reduced);
        } else this.kick(0.0006, reduced);
        this.beat++;
        break;
      }
      /* ---------------------------------------------------------------- Kai: Surge Step */
      case 'surge_start':
        this.flat('ki_ring', p.x, p.y + GY + 3, 210, 0.45, { blue: true, grow: 1.7 });
        this.pop('kl_snap', p.x, p.y + MID, 150, 0.22, { blue: true, grow: 1.5, rot: R() * 6.28 });
        this.pop('kl_coil', p.x, p.y + MID + 6, 130, 0.35, { blue: true, grow: 1.3, rot: -Math.PI / 2 });
        if (!reduced)
          for (let i = 0; i < 6; i++) {
            const t = (i / 6) * 6.28;
            this.pop('kl_arc', p.x, p.y + GY - 4, 74, 0.28, { blue: true, rot: t, origin: [0, 0.5], grow: 1.3, depth: 9, a: 0.8 });
          }
        break;
      case 'surge_end':
        this.flat('ki_ring', p.x, p.y + GY + 3, 150, 0.35, { blue: true, grow: 0.3, a: 0.7 });
        break;
      case 'kai_auto':
        if (p.form === 0 && (s.hx.kk?.surge ?? 0) > 0 && ev.tx !== undefined)
          this.pop('ki_star', ev.tx, (ev.ty ?? y) + MID * 0.6, 54, 0.14, { blue: true, grow: 1.4, rot: R() * 6.28 });
        break;
      /* ---------------------------------------------------------------- Kai: Silver Echo */
      case 'clone_spawn': {
        const a = ang(x - p.x, y - p.y),
          d = Math.hypot(x - p.x, y - p.y);
        this.pop('ks_cut', p.x, p.y + MID, 190, 0.28, { rot: Math.PI / 2, grow: 1.1 });
        this.pop('ks_wisp', p.x, p.y + MID, Math.max(60, d + 56), 0.34, { rot: a, origin: [0, 0.5], grow: 1.05, sy: 1.3 });
        this.pop('ks_shards', x, y + MID, 130, 0.36, { grow: 1.5 });
        this.pop('ks_cut', x, y + MID, 150, 0.24, { rot: Math.PI / 2, grow: 1.1 });
        break;
      }
      case 'clone_target':
        this.pop('ks_cut', x, y + MID, Math.hypot((ev.tx ?? x) - x, (ev.ty ?? y) - y) + 20, 0.16, {
          rot: ang((ev.tx ?? x) - x, (ev.ty ?? y) - y),
          origin: [0, 0.5],
          a: 0.55,
          grow: 1.02,
        });
        break;
      case 'clone_strike': {
        const tx = ev.tx ?? x,
          ty = ev.ty ?? y,
          a = ang(tx - x, ty - y);
        this.pop('ks_cut', x, y + MID, Math.hypot(tx - x, ty - y) + 30, 0.16, { rot: a, origin: [0, 0.5], sy: 1.4, grow: 1.03 });
        this.pop('ks_shards', tx, ty + MID * 0.6, 62, 0.22, { grow: 1.5 });
        this.pop('ks_cut', tx, ty + MID * 0.6, 84, 0.16, { rot: a + 1.1 });
        break;
      }
      case 'clone_hit':
        this.pop('ks_shards', x, y + MID, 70, 0.2, { grow: 1.4 });
        break;
      case 'clone_end':
        if (n === 1) {
          this.pop('ks_shards', x, y + MID, 190, 0.45, { grow: 1.6 });
          for (let i = 0; i < 4; i++)
            this.pop('ks_fall', x + (R() - 0.5) * 36, y + MID - 20, 36, 0.8, {
              vy: 80 + R() * 80,
              vx: (R() - 0.5) * 60,
              fade: 'out',
              a: 0.8,
            });
          this.pop('ks_cut', x, y + MID, 160, 0.3, { rot: R() * 3 });
        } else {
          this.pop('ks_wisp', x, y + MID, 120, 0.7, { rot: -Math.PI / 2, vy: -50, grow: 1.5, a: 0.85 });
          this.flat('ks_sigil', x, y + GY + 4, 110, 0.5, { grow: 0.2, a: 0.7 });
        }
        break;
      default:
        break;
    }
  }
  destroy() {
    for (const q of this.pops) q.im.destroy();
    this.pops = [];
    this.g.destroy();
    this.ga.destroy();
  }
}
