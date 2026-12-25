/** B27 Sora, Azure Sovereign presentation. (1) The Astral Phoenix: a layered spectral bird that wraps Sora during Primal Overdrive (tail and breast
 * behind him, two independently beating wings, a head above and ahead of his shoulders; every part is its own ImageGen layer driven by real sim events).
 * (2) Wing and head reactions to the real casts (the moves themselves are Target Pass E's SoraVfx in te/). (3) A restrained form presence (ground rings,
 * feather wisps). Reads sim state only; art is public/art/fx/sora-phoenix. */
import { clamp } from '../../core/Math';
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import type { AbilityEvent } from '../../sim/abilityEvents';

const SP_SETS = [
  'head_side',
  'head_front',
  'head_back',
  'body',
  'wing_side',
  'tail',
  'feather_blade',
  'activation',
  'dissolve',
  'ground_ring',
  'prison_form',
  'prison_shatter',
  'spear',
  'spear_impact',
  'mark_sigil',
  'collapse_vortex',
  'collapse_burst',
  'astral_orb',
  'orb_trail',
  'astral_burst',
  'astral_ring',
  'flight_wings',
  'flight_ring',
  'wisp_arc',
] as const;
export const SP_NAMES = SP_SETS.flatMap(s => [0, 1, 2, 3].map(i => `${s}${i}`));
const EV_SETS: readonly string[] = ['head_side', 'head_front', 'head_back', 'body', 'wing_side', 'tail'];
export const EV_NAMES = EV_SETS.flatMap(s => [0, 1, 2, 3].map(i => `ev_${s}${i}`));
export const evUrl = (n: string) => `/art/b36/ev/${n}.png`;
export const spKey = (n: string) => `sp-${n}`;
export const spUrl = (n: string) => `/art/fx/sora-phoenix/${n}.png`;
type SpSet = (typeof SP_SETS)[number];
interface Pop {
  im: Phaser.GameObjects.Image;
  t: number;
  delay: number;
  dur: number;
  set: SpSet;
  frames: number[];
  w: number;
  w1: number;
  a: number;
  vx: number;
  vy: number;
  spin: number;
  sx: number;
  sy: number;
  byH: boolean;
}
interface PopOpt {
  a?: number;
  rot?: number;
  depth?: number;
  ox?: number;
  oy?: number;
  vx?: number;
  vy?: number;
  spin?: number;
  flipX?: boolean;
  squash?: number;
  delay?: number;
  byH?: boolean;
}
export interface SoraFxInput {
  dt: number;
  state: GameState;
  hero: Phaser.GameObjects.Sprite;
  hand: { m: { x: number; y: number } } | null;
  scale: number;
  reduced: boolean;
  running: boolean;
  dead: boolean;
  crowded: boolean;
  facing: string /** the local fighter may shake the camera; a partner's events never do */;
  shake: boolean;
}
const R_ALL = [0, 1, 2, 3];

export class SoraPhoenix {
  private pops: Pop[] = [];
  private last = 0;
  private clock = 0;
  private lx = 0;
  private ly = 0;
  private px = 0;
  private py = 0;
  private fresh = true;
  private side = 1;
  private amt = 0;
  private wasOd = false;
  private mv = 0;
  private snap = 0;
  private snapFrame = 2;
  private cry = 0;
  private lunge = 0;
  private cup = 0;
  private pulseT = 0;
  private lastDash = false;
  private wE = 1;
  private wS = 0;
  private wN = 0;
  private readonly body: Phaser.GameObjects.Image;
  private readonly tail: Phaser.GameObjects.Image;
  private readonly head: Phaser.GameObjects.Image;
  private readonly wingFar: Phaser.GameObjects.Image;
  private readonly wingNear: Phaser.GameObjects.Image;
  private readonly wingL: Phaser.GameObjects.Image;
  private readonly wingR: Phaser.GameObjects.Image;
  private readonly ground: Phaser.GameObjects.Image;
  private readonly jet: Phaser.GameObjects.Image[] = [];
  constructor(private readonly scene: Phaser.Scene) {
    const blank = 'kp-blank';
    if (!scene.textures.exists(blank)) scene.textures.createCanvas(blank, 2, 2)!.refresh();
    const mk = (depth: number) => scene.add.image(0, 0, blank).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth).setVisible(false);
    this.tail = mk(8.9);
    this.wingFar = mk(8.92);
    this.body = mk(8.96);
    this.wingNear = mk(9.0);
    this.wingL = mk(8.92);
    this.wingR = mk(8.92);
    this.head = mk(9.06);
    this.ground = mk(3.7);
    this.jet = [mk(8.8), mk(8.8)];
  }
  private has(n: string) {
    return this.scene.textures.exists(spKey(n));
  }
  /** Form 2 (Eventide Seraph) uses the same rig with its own palette: keys carry an `ev_` prefix for the six phoenix layers. */
  private pre = '';
  private tex(im: Phaser.GameObjects.Image, set: SpSet, i: number) {
    const k = spKey(`${EV_SETS.includes(set) ? this.pre : ''}${set}${i & 3}`);
    if (!this.scene.textures.exists(k)) {
      im.setVisible(false);
      return false;
    }
    if (im.texture.key !== k) im.setTexture(k);
    return true;
  }
  private pop(set: SpSet, frames: number[], x: number, y: number, w: number, w1: number, dur: number, o: PopOpt = {}) {
    if (this.pops.length >= 48 || !this.has(`${set}${frames[0]}`)) return;
    const im = this.scene.add
      .image(x, y, spKey(`${set}${frames[0]}`))
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(o.depth ?? 11.2)
      .setRotation(o.rot ?? 0)
      .setOrigin(o.ox ?? 0.5, o.oy ?? 0.5)
      .setAlpha(0);
    this.pops.push({
      im,
      t: 0,
      delay: o.delay ?? 0,
      dur,
      set,
      frames,
      w,
      w1,
      a: o.a ?? 1,
      vx: o.vx ?? 0,
      vy: o.vy ?? 0,
      spin: o.spin ?? 0,
      sx: o.flipX ? -1 : 1,
      sy: o.squash ?? 1,
      byH: !!o.byH,
    });
  }
  private shake(o: SoraFxInput, ms: number, k: number) {
    if (o.shake && !o.reduced) this.scene.cameras.main.shake(ms, k);
  }

  private onEvent(e: AbilityEvent, o: SoraFxInput) {
    const sc = o.scale / 0.5,
      n = e.n ?? 0;
    switch (e.kind) {
      case 'sora_auto':
        this.snap = 0.2;
        this.snapFrame = 1 + ((n & 3) % 2);
        if ((n & 3) === 3) {
          this.cry = 0.25;
          this.lunge = 0.5;
        }
        break;
      case 'sora_q_cast':
        this.snap = 0.3;
        this.snapFrame = 1;
        break;
      case 'sora_e_start':
        this.snap = 0.4;
        this.snapFrame = 0;
        this.cry = 0.3;
        break;
      case 'sora_r_cast':
        this.snap = 0.5;
        this.snapFrame = 3;
        this.cup = 0.5;
        break;
      case 'sora_r_burst':
        this.snap = 0.3;
        this.snapFrame = 0;
        break;
      case 'sora_v_release':
        this.snap = 0.3;
        this.snapFrame = 3;
        this.cup = 0;
        this.cry = 0.3;
        this.lunge = 0.7;
        break;
      case 'sora_od_start': {
        this.pop('activation', R_ALL, e.x, e.y - 52 * sc, 250 * sc, 470 * sc, 0.85, { a: 0.9, depth: 9.05 });
        this.pop('ground_ring', R_ALL, e.x, e.y + 6, 120, 540, 0.8, { depth: 3.8, a: 0.9, squash: 0.45 });
        this.snap = 0.6;
        this.snapFrame = 0;
        this.shake(o, 260, 0.0046);
        break;
      }
      default:
        break;
    }
  }

  update(o: SoraFxInput) {
    const dt = o.running ? o.dt : 0,
      s = o.state,
      p = s.player,
      h = o.hero,
      sc = o.scale / 0.5,
      sora = s.hero === 'sora' && p.form >= 1;
    this.pre = p.form === 2 ? 'ev_' : '';
    this.clock += dt;
    for (const e of s.abilityEvents)
      if (e.id > this.last) {
        this.last = e.id;
        if (!o.dead && p.form !== 2 && e.kind.startsWith('sora_')) this.onEvent(e, o);
      }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const q = this.pops[i];
      if (q.delay > 0) {
        q.delay -= dt;
        q.im.setAlpha(0);
        continue;
      }
      q.t += dt;
      const u = q.t / q.dur;
      if (u >= 1) {
        q.im.destroy();
        this.pops.splice(i, 1);
        continue;
      }
      const key = spKey(`${q.set}${q.frames[Math.min(q.frames.length - 1, Math.floor(u * q.frames.length))]}`);
      if (q.im.texture.key !== key && this.scene.textures.exists(key)) q.im.setTexture(key);
      const w = q.w + (q.w1 - q.w) * (1 - (1 - u) ** 2),
        k = w / (q.byH ? q.im.height : q.im.width);
      q.im.setScale(k * q.sx, k * (q.sy > 0 && q.sy < 1 ? q.sy : 1)).setAlpha(q.a * (u < 0.12 ? u / 0.12 : 1 - ((u - 0.12) / 0.88) ** 1.5));
      q.im.rotation += q.spin * dt;
      q.im.x += q.vx * dt;
      q.im.y += q.vy * dt;
    }
    if (!sora || o.dead) {
      this.hideLayers();
      this.wasOd = false;
      this.amt = 0;
      this.fresh = true;
      return;
    }
    if (this.fresh) {
      this.lx = h.x;
      this.ly = h.y;
      this.px = h.x;
      this.py = h.y;
      this.fresh = false;
    }
    const vx = dt > 0 ? (h.x - this.px) / dt : 0,
      vy = dt > 0 ? (h.y - this.py) / dt : 0,
      sp = Math.hypot(vx, vy);
    this.px = h.x;
    this.py = h.y;
    this.lx += (h.x - this.lx) * Math.min(1, dt * 8);
    this.ly += (h.y - this.ly) * Math.min(1, dt * 8);
    const f = o.facing;
    if (f === 'east') this.side = 1;
    else if (f === 'west') this.side = -1;
    const act = s.hx.act,
      flying = p.flyT > 0,
      od = p.odT > 0,
      charging = !!act && act.act === 'astral_devastation' && !act.released;
    if (this.wasOd && !od && this.amt > 0.2 && p.form !== 2)
      this.pop('dissolve', R_ALL, this.lx, this.ly - 70 * sc, 250 * sc, 220 * sc, 0.6, { a: 0.8, depth: 9.0 });
    this.wasOd = od;
    const want = od ? (p.odT < 1.0 ? clamp(p.odT / 1.0, 0, 1) : 1) : 0;
    this.amt += (want - this.amt) * Math.min(1, dt * (od ? 3.2 : 9));
    this.snap = Math.max(0, this.snap - dt);
    this.cry = Math.max(0, this.cry - dt);
    this.lunge = Math.max(0, this.lunge - dt * 3.2);
    this.cup = Math.max(0, this.cup - dt);
    const tE = f === 'east' || f === 'west' ? 1 : 0,
      tS = f === 'south' ? 1 : 0,
      tN = f === 'north' ? 1 : 0,
      ease = Math.min(1, dt * 9);
    this.wE += (tE - this.wE) * ease;
    this.wS += (tS - this.wS) * ease;
    this.wN += (tN - this.wN) * ease;
    this.mv += ((flying || sp > 60 ? 1 : 0) - this.mv) * Math.min(1, dt * 7);
    const calm = o.reduced ? 0.7 : 1,
      flick = 0.93 + 0.07 * Math.sin(this.clock * 5.7),
      A = this.amt * (o.reduced ? 0.45 : 0.6) * flick,
      breath = 1 + 0.025 * Math.sin(this.clock * 2.4) + this.lunge * 0.05;
    // wing beat: folded and slow at rest, quick while moving, broad in flight, a decisive snap on real attacks
    const fps = flying ? 10 : this.mv > 0.5 ? 7 : 2.4,
      cupped = charging || this.cup > 0,
      wf = cupped ? 3 : this.snap > 0 ? this.snapFrame : Math.floor(this.clock * fps) & 3,
      wf2 = cupped ? 3 : this.snap > 0 ? this.snapFrame : (Math.floor(this.clock * fps) + 2) & 3;
    const lean = clamp(vx / 1100, -0.14, 0.14),
      bx = this.lx - this.side * 8 * sc,
      by = this.ly + 4 * sc;
    const hv = !!(A * this.wE > 0.01);
    // side beast (east / west): tail and breast behind Sora, far and near wing beating out of phase, head above and ahead of his shoulders
    if (hv && this.tex(this.tail, 'tail', Math.floor(this.clock * 3))) {
      const k = (150 * sc * breath) / this.tail.width,
        sway = Math.sin(this.clock * 2.2) * 0.1;
      this.tail
        .setVisible(true)
        .setOrigin(0.98, 0.5)
        .setPosition(Math.round(bx), Math.round(by - 28 * sc))
        .setScale(k * this.side, k)
        .setRotation(lean + sway * this.side)
        .setAlpha(A * this.wE * 0.8);
    } else this.tail.setVisible(false);
    if (hv && this.tex(this.body, 'body', Math.floor(this.clock * 2.2))) {
      const k = (118 * sc * breath) / this.body.width;
      this.body
        .setVisible(true)
        .setOrigin(0.5, 0.6)
        .setPosition(Math.round(bx), Math.round(by - 50 * sc))
        .setScale(k * this.side, k)
        .setAlpha(A * this.wE * 0.55);
    } else this.body.setVisible(false);
    const wing = (im: Phaser.GameObjects.Image, fr: number, wpx: number, a: number, dy: number, rot: number) => {
      if (a < 0.01 || !this.tex(im, 'wing_side', fr)) {
        im.setVisible(false);
        return;
      }
      const k = (wpx * sc * breath) / im.width;
      im.setVisible(true)
        .setOrigin(0.97, 0.5)
        .setPosition(Math.round(bx), Math.round(by - dy * sc))
        .setScale(k * this.side, k)
        .setRotation((rot + lean) * this.side)
        .setAlpha(a);
    };
    wing(this.wingFar, wf2, 150, A * this.wE * 0.55, 72, 0.22);
    wing(this.wingNear, wf, 175, A * this.wE * 0.75, 64, 0);
    // south / north: the same wing mirrored to either side of Sora, raised and beating together
    const sn = A * (this.wS + this.wN) * 0.7;
    if (sn > 0.01) {
      const pair = (im: Phaser.GameObjects.Image, sd: number) => {
        if (!this.tex(im, 'wing_side', wf)) {
          im.setVisible(false);
          return;
        }
        const k = (165 * sc * breath) / im.width;
        im.setVisible(true)
          .setOrigin(0.97, 0.5)
          .setPosition(Math.round(this.lx + sd * 6 * sc), Math.round(this.ly - 66 * sc))
          .setScale(k * -sd, k)
          .setRotation(sd * (-0.45 - 0.12 * Math.sin(this.clock * 3)))
          .setAlpha(sn);
      };
      pair(this.wingL, -1);
      pair(this.wingR, 1);
    } else {
      this.wingL.setVisible(false);
      this.wingR.setVisible(false);
    }
    if (hv && this.tex(this.head, 'head_side', this.cry > 0 || charging ? 2 : this.lunge > 0.2 ? 3 : Math.floor(this.clock * 1.2) & 1)) {
      const k = (84 * sc * breath * (1 + this.lunge * 0.3)) / this.head.width;
      this.head
        .setVisible(true)
        .setOrigin(0.18, 0.6)
        .setPosition(
          Math.round(this.lx + this.side * (30 + 26 * this.lunge) * sc),
          Math.round(this.ly - (92 - 6 * Math.sin(this.clock * 2.4)) * sc),
        )
        .setScale(k * this.side, k)
        .setRotation(this.side * (-0.12 + this.lunge * 0.1))
        .setAlpha(A * this.wE * 1.15);
    }
    // south / north: head above (front or back view)
    if (A * this.wS > 0.01 && this.tex(this.head, 'head_front', this.cry > 0 || charging ? 1 : 0)) {
      const k = (72 * sc * breath) / this.head.width;
      this.head
        .setVisible(true)
        .setOrigin(0.5, 0.85)
        .setPosition(Math.round(this.lx), Math.round(this.ly - 88 * sc))
        .setScale(k)
        .setRotation(0)
        .setAlpha(A * this.wS * 1.15);
    } else if (A * this.wN > 0.01 && this.tex(this.head, 'head_back', Math.floor(this.clock * 3))) {
      const k = (72 * sc * breath) / this.head.width;
      this.head
        .setVisible(true)
        .setOrigin(0.5, 0.85)
        .setPosition(Math.round(this.lx), Math.round(this.ly - 88 * sc))
        .setScale(k)
        .setRotation(0)
        .setAlpha(A * this.wN * 1.15);
    } else if (!hv) this.head.setVisible(false);
    // ground pressure under the beast
    if (p.form !== 2 && this.amt > 0.05 && this.tex(this.ground, 'ground_ring', 1 + (Math.floor(this.clock * 3) & 1)))
      this.ground
        .setVisible(true)
        .setPosition(Math.round(this.lx), Math.round(this.ly + 4))
        .setScale((170 * sc * (1 + 0.05 * Math.sin(this.clock * 3.4))) / this.ground.width)
        .setAlpha(this.amt * 0.3 * calm);
    else this.ground.setVisible(false);
    for (const im of this.jet) im.setVisible(false); // flight keeps only the silhouette: no wing bursts
    // ---- form presence: restrained ground rings, a dash pulse
    const dashing = p.dashRemaining > 0;
    if (dashing && !this.lastDash && !o.reduced && p.form !== 2)
      this.pop('ground_ring', [1, 2, 3], h.x, h.y + 6, 80, 200, 0.4, { depth: 3.8, a: 0.4, squash: 0.5 });
    this.lastDash = dashing;
    if (p.form !== 2 && sp > 110 && !flying && !o.reduced && !o.crowded) {
      this.pulseT -= dt;
      if (this.pulseT <= 0) {
        this.pulseT = 0.9;
        this.pop('ground_ring', [0, 1], h.x, h.y + 6, 60, 120, 0.35, { depth: 3.7, a: 0.22, squash: 0.5 });
      }
    }
  }
  private hideLayers() {
    for (const im of [this.tail, this.body, this.head, this.wingFar, this.wingNear, this.wingL, this.wingR, this.ground, ...this.jet])
      im.setVisible(false);
  }
  destroy() {
    for (const q of this.pops) q.im.destroy();
    this.pops = [];
    for (const im of [this.tail, this.body, this.head, this.wingFar, this.wingNear, this.wingL, this.wingR, this.ground, ...this.jet])
      im.destroy();
  }
}
