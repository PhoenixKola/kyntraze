/** B28 Vex presentation. (1) The Abyssal Guardian: ONE original spectral armored humanoid in two genuinely different looks (Riftbound: fractured violet
 * armor, jagged shoulders, forward lean; Voidheart Exile: towering graphite and silver guardian with a long mantle and orbiting plates). Head, torso /
 * mantle, plates and arms are separate ImageGen layers that wrap Vex during Primal Overdrive; arms move on real attack events. (2) Guardian reactions to
 * real vex_* events, flight, dash ghosts and the Phantom Legion copies (dark mirrored silhouettes of Vex's own current frame with a refractive rim);
 * every move's effect is drawn by te/vexVfx (Target Pass E). (3) The Voidheart first-reveal choreography read from the live cinema, and a restrained
 * form presence. Reads sim state only; art is public/art/fx/vex-guardian. */
import { clamp } from '../../core/Math';
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import type { AbilityEvent } from '../../sim/abilityEvents';
import { VEX2_Q } from '../../content/vexCombat';

const VX_SETS = [
  'g1_head',
  'g2_head',
  'g1_front',
  'g2_front',
  'g1_back',
  'g2_back',
  'g1_torso',
  'g2_torso',
  'g1_arm',
  'g2_arm',
  'g1_plates',
  'g2_plates',
  'g1_activation',
  'g2_activation',
  'g1_dissolve',
  'g2_dissolve',
  'v_reveal_crack',
  'v_reveal_halo',
  'v_reveal_flash',
  'v_reveal_hair',
  'r_ground',
  'v_ground',
  'v_frag',
] as const;
export const VX_NAMES = VX_SETS.flatMap(s => [0, 1, 2, 3].map(i => `${s}${i}`));
export const vxKey = (n: string) => `vx-${n}`;
export const vxUrl = (n: string) => `/art/fx/vex-guardian/${n}.png`;
type VxSet = (typeof VX_SETS)[number];
interface Pop {
  im: Phaser.GameObjects.Image;
  t: number;
  delay: number;
  dur: number;
  set: VxSet;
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
export interface VexFxInput {
  dt: number;
  state: GameState;
  hero: Phaser.GameObjects.Sprite;
  hand: { m: { x: number; y: number } } | null;
  scale: number;
  reduced: boolean;
  running: boolean;
  dead: boolean;
  crowded: boolean;
  facing: string;
  shake: boolean;
}
const R_ALL = [0, 1, 2, 3];

export class VexFx {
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
  private arm = 0;
  private armA = 0;
  private armSet: 1 | 2 = 1;
  private snap = 0;
  private cry = 0;
  private pulseT = 0;
  private lastDash = false;
  private wE = 1;
  private wS = 0;
  private wN = 0;
  private lastForm = 0;
  private shiftT = 0;
  private stage = 0;
  private readonly torso: Phaser.GameObjects.Image;
  private readonly head: Phaser.GameObjects.Image;
  private readonly plates: Phaser.GameObjects.Image[] = [];
  private readonly armIm: Phaser.GameObjects.Image;
  private readonly ground: Phaser.GameObjects.Image;
  private readonly clones: Phaser.GameObjects.Image[] = [];
  private readonly rims: Phaser.GameObjects.Image[] = [];
  private cloneCut = [0, 0, 0];
  private readonly ghosts: Phaser.GameObjects.Image[] = [];
  private ghostT: number[] = [];
  private ghostClock = 0;
  private ghostNext = 0;
  constructor(private readonly scene: Phaser.Scene) {
    const blank = 'kp-blank';
    if (!scene.textures.exists(blank)) scene.textures.createCanvas(blank, 2, 2)!.refresh();
    const mk = (depth: number, add = true) => {
      const im = scene.add.image(0, 0, blank).setDepth(depth).setVisible(false);
      if (add) im.setBlendMode(Phaser.BlendModes.ADD);
      return im;
    };
    this.torso = mk(8.96);
    this.head = mk(9.06);
    this.plates = [mk(8.9), mk(9.02)];
    this.armIm = mk(10.4);
    this.ground = mk(3.7);
    for (let i = 0; i < 3; i++) {
      const c = mk(9.1, false);
      c.setTint(0x1c1a26);
      c.tintMode = Phaser.TintModes.FILL;
      this.clones.push(c);
      const r = mk(9.11);
      r.setTint(0xc8d0ff);
      r.tintMode = Phaser.TintModes.FILL;
      this.rims.push(r);
    }
    for (let i = 0; i < 6; i++) {
      this.ghosts.push(mk(8.7, false));
      this.ghostT.push(0);
    }
  }
  private has(n: string) {
    return this.scene.textures.exists(vxKey(n));
  }
  private tex(im: Phaser.GameObjects.Image, set: VxSet, i: number) {
    const k = vxKey(`${set}${i & 3}`);
    if (!this.scene.textures.exists(k)) {
      im.setVisible(false);
      return false;
    }
    if (im.texture.key !== k) im.setTexture(k);
    return true;
  }
  private pop(set: VxSet, frames: number[], x: number, y: number, w: number, w1: number, dur: number, o: PopOpt = {}) {
    if (this.pops.length >= 56 || !this.has(`${set}${frames[0]}`)) return;
    const im = this.scene.add
      .image(x, y, vxKey(`${set}${frames[0]}`))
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
  private shake(o: VexFxInput, ms: number, k: number) {
    if (o.shake && !o.reduced) this.scene.cameras.main.shake(ms, k);
  }
  private strikeArm(set: 1 | 2, a: number, p = 1) {
    this.arm = 0.28 * p;
    this.armA = a;
    this.armSet = set;
  }

  /** the Guardian answers real attack events (arm strikes, head snaps and cries); the moves themselves are drawn by te/vexVfx */
  private onEvent(e: AbilityEvent, o: VexFxInput) {
    const sc = o.scale / 0.5,
      n = e.n ?? 0,
      tx = e.tx ?? e.x,
      ty = e.ty ?? e.y,
      s = o.state,
      p = s.player,
      f = p.form === 2 ? 2 : 1,
      ang = Math.atan2(ty - e.y, tx - e.x);
    switch (e.kind) {
      case 'vex_auto':
        this.snap = 0.2;
        this.strikeArm(f, ang, n & 32 ? 1.3 : 1);
        break;
      case 'vex_q_guard':
        if ((n & 3) === 0) {
          const v = s.b22.vex.guardDir;
          this.strikeArm(1, Math.atan2(v.y, v.x), 0.8);
        } else if ((n & 3) === 1) this.shake(o, 80, 0.002);
        break;
      case 'vex_q_legion':
        if ((n & 1023) > 0) this.snap = 0.3;
        break;
      case 'vex_q_clone_cut': {
        const i = (n & 3) % 3;
        this.cloneCut[i] = 0.16;
        break;
      }
      case 'vex_e_open':
        this.strikeArm(1, ang, 0.8);
        break;
      case 'vex_e_cut':
        if (n & 4) {
          this.snap = 0.3;
          this.strikeArm(2, ang, 1.3);
        } else this.strikeArm(1, ang, 1.3);
        break;
      case 'vex_e_warn':
        this.snap = 0.45;
        this.cry = 0.3;
        break;
      case 'vex_r_cast':
        this.snap = 0.4;
        if (f === 2) this.cry = 0.4;
        else this.strikeArm(1, Math.PI / 2, 1.1);
        break;
      case 'vex_r_erupt':
        this.strikeArm(1, Math.atan2(e.y - p.y, e.x - p.x), 1);
        break;
      case 'vex_v_release':
        this.snap = 0.3;
        this.cry = 0.3;
        this.strikeArm(((n >> 3) & 3) === 1 ? 1 : 2, ang, ((n >> 3) & 3) === 1 ? 1.5 : 1.2);
        break;
      case 'vex_od_start': {
        const ff = n === 2 ? 2 : 1;
        this.pop(ff === 1 ? 'g1_activation' : 'g2_activation', R_ALL, e.x, e.y - 55 * sc, 250 * sc, 470 * sc, ff === 1 ? 0.85 : 1.1, {
          a: 0.9,
          depth: 9.05,
        });
        this.pop(ff === 1 ? 'r_ground' : 'v_ground', R_ALL, e.x, e.y + 6, 120, 540, 0.8, { depth: 3.8, a: 0.9, squash: 0.45 });
        this.snap = 0.6;
        this.shake(o, ff === 1 ? 280 : 160, ff === 1 ? 0.005 : 0.003);
        break;
      }
      case 'vex_shift': {
        this.shiftT = 0.4;
        this.pop('v_reveal_flash', R_ALL, e.x, e.y - 50 * sc, 90 * sc, 220 * sc, 0.35, { a: 0.6, depth: 9.6 });
        break;
      }
      default:
        break;
    }
  }

  update(o: VexFxInput) {
    const dt = o.running ? o.dt : 0,
      s = o.state,
      p = s.player,
      h = o.hero,
      sc = o.scale / 0.5,
      vex = s.hero === 'vex' && p.form >= 1;
    this.clock += dt;
    for (const e of s.abilityEvents)
      if (e.id > this.last) {
        this.last = e.id;
        if (!o.dead && e.kind.startsWith('vex_')) this.onEvent(e, o);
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
      const key = vxKey(`${q.set}${q.frames[Math.min(q.frames.length - 1, Math.floor(u * q.frames.length))]}`);
      if (q.im.texture.key !== key && this.scene.textures.exists(key)) q.im.setTexture(key);
      const w = q.w + (q.w1 - q.w) * (1 - (1 - u) ** 2),
        k = w / (q.byH ? q.im.height : q.im.width);
      q.im.setScale(k * q.sx, k * (q.sy > 0 && q.sy < 1 ? q.sy : 1)).setAlpha(q.a * (u < 0.12 ? u / 0.12 : 1 - ((u - 0.12) / 0.88) ** 1.5));
      q.im.rotation += q.spin * dt;
      q.im.x += q.vx * dt;
      q.im.y += q.vy * dt;
    }
    // the Voidheart first reveal: choreographed from the live cinema (the sim owns the timing)
    const cin = s.cinema;
    if (s.hero === 'vex' && cin && cin.to === 2 && cin.first && !o.dead) {
      const t = cin.t;
      if (this.stage < 1 && t >= 0.15) {
        this.stage = 1;
        for (let i = 0; i < 3; i++) {
          const a = -0.6 + i * 0.6;
          this.pop('v_reveal_crack', [0, 1, 2], p.x + Math.sin(a) * 70, p.y - 50 * sc - Math.abs(i - 1) * 8, 120 * sc, 190 * sc, 1.6, {
            a: 0.7,
            depth: 9.2,
            rot: a * 0.3,
          });
        }
        this.pop('v_frag', R_ALL, p.x, p.y - 60 * sc, 200 * sc, 240 * sc, 2.4, { a: 0.7, depth: 9.5 });
      }
      if (this.stage < 2 && t >= 0.9) {
        this.stage = 2;
        this.pop('v_reveal_halo', [0, 1, 2], p.x, p.y + 4, 220, 360, 1.1, { a: 0.8, depth: 3.9, squash: 0.45 });
      }
      if (this.stage < 3 && t >= cin.commitAt - 0.1) {
        this.stage = 3;
        this.pop('v_reveal_hair', R_ALL, p.x, p.y - 80 * sc, 120 * sc, 150 * sc, 1.4, { a: 0.8, depth: 9.0, oy: 0.9 });
        this.pop('v_reveal_halo', [3], p.x, p.y + 4, 360, 260, 0.7, { a: 0.9, depth: 3.9, squash: 0.45 });
      }
      if (this.stage < 4 && t >= cin.commitAt) {
        this.stage = 4;
        this.pop('v_reveal_flash', R_ALL, p.x, p.y - 50 * sc, 110 * sc, 300 * sc, 0.45, { a: 0.6, depth: 9.6 });
        this.shake(o, 220, 0.0032);
      }
    } else if (!cin) this.stage = 0;
    if (!vex || o.dead) {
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
      this.lastForm = p.form;
    }
    const vx = dt > 0 ? (h.x - this.px) / dt : 0,
      vy = dt > 0 ? (h.y - this.py) / dt : 0,
      sp = Math.hypot(vx, vy);
    this.px = h.x;
    this.py = h.y;
    const lag = p.form === 2 ? 5 : 9;
    this.lx += (h.x - this.lx) * Math.min(1, dt * lag);
    this.ly += (h.y - this.ly) * Math.min(1, dt * lag);
    const f = o.facing;
    if (f === 'east') this.side = 1;
    else if (f === 'west') this.side = -1;
    const form = p.form === 2 ? 2 : 1,
      flying = p.flyT > 0,
      od = p.odT > 0,
      act = s.hx.act,
      charging = !!act && (act.act === 'abyssal_fang' || act.act === 'event_horizon') && !act.released;
    if (this.lastForm !== p.form) {
      this.lastForm = p.form;
      this.shiftT = 0.4;
    }
    this.shiftT = Math.max(0, this.shiftT - dt);
    this.snap = Math.max(0, this.snap - dt);
    this.cry = Math.max(0, this.cry - dt);
    this.arm = Math.max(0, this.arm - dt);
    if (this.wasOd && !od && this.amt > 0.2)
      this.pop(form === 1 ? 'g1_dissolve' : 'g2_dissolve', R_ALL, this.lx, this.ly - 70 * sc, 250 * sc, 220 * sc, 0.7, {
        a: 0.8,
        depth: 9.0,
      });
    this.wasOd = od;
    const want = od ? (p.odT < 1.0 ? clamp(p.odT / 1.0, 0, 1) : 1) * (this.shiftT > 0 ? 0.35 : 1) : 0;
    this.amt += (want - this.amt) * Math.min(1, dt * (od ? 3.2 : 9));
    const tE = f === 'east' || f === 'west' ? 1 : 0,
      tS = f === 'south' ? 1 : 0,
      tN = f === 'north' ? 1 : 0,
      ease = Math.min(1, dt * 9);
    this.wE += (tE - this.wE) * ease;
    this.wS += (tS - this.wS) * ease;
    this.wN += (tN - this.wN) * ease;
    this.mv += ((flying || sp > 60 ? 1 : 0) - this.mv) * Math.min(1, dt * 7);
    const calm = o.reduced ? 0.7 : 1,
      A = this.amt * (o.reduced ? 0.45 : 0.62) * (0.94 + 0.06 * Math.sin(this.clock * 4.6)),
      g = form === 1 ? 'g1' : 'g2',
      breath = 1 + 0.02 * Math.sin(this.clock * 2.2) + this.arm * 0.12,
      bob = form === 2 ? Math.sin(this.clock * 1.7) * 3 * sc : 0;
    const set = (n: string) => `${g}_${n}` as VxSet,
      lean = clamp(vx / 1100, -0.14, 0.14),
      bx = this.lx - this.side * 8 * sc,
      by = this.ly + 4 * sc,
      fr = Math.floor(this.clock * (form === 2 ? 2.2 : 3.2)) & 3;
    // side guardian: torso / mantle behind, head above and ahead of the shoulders, plates drifting or orbiting
    const hv = A * this.wE > 0.01;
    if (hv && this.tex(this.torso, set('torso'), fr)) {
      const k = ((form === 2 ? 200 : 165) * sc * breath) / this.torso.width;
      this.torso
        .setVisible(true)
        .setOrigin(0.55, 0.92)
        .setPosition(Math.round(bx), Math.round(by + bob))
        .setScale(k * this.side, k)
        .setRotation(lean * 0.6 + (form === 1 ? 0.06 * this.side : 0))
        .setAlpha(A * this.wE * 0.8);
    } else this.torso.setVisible(false);
    if (hv && this.tex(this.head, set('head'), this.cry > 0 || charging ? 2 : this.snap > 0 ? 1 : fr & 1)) {
      const k = ((form === 2 ? 74 : 82) * sc * breath) / this.head.width;
      this.head
        .setVisible(true)
        .setOrigin(0.3, 0.7)
        .setPosition(
          Math.round(this.lx + this.side * (22 + (form === 1 ? 6 : 0)) * sc),
          Math.round(this.ly - (96 - (form === 1 ? 6 : 0)) * sc + bob),
        )
        .setScale(k * this.side, k)
        .setRotation(this.side * (form === 1 ? 0.12 : -0.04))
        .setAlpha(A * this.wE * 1.1);
    }
    // south / north: front or back head and shoulders behind Vex
    const fb = A * (this.wS + this.wN) > 0.01;
    if (fb && this.tex(this.head, this.wS >= this.wN ? set('front') : set('back'), fr)) {
      const k = ((form === 2 ? 170 : 150) * sc * breath) / this.head.width;
      this.head
        .setVisible(true)
        .setOrigin(0.5, 0.82)
        .setPosition(Math.round(this.lx), Math.round(this.ly - 54 * sc + bob))
        .setScale(k)
        .setRotation(0)
        .setAlpha(A * (this.wS + this.wN) * 0.9);
      this.torso.setVisible(false);
    } else if (!hv) this.head.setVisible(false);
    for (let i = 0; i < 2; i++) {
      const im = this.plates[i];
      if (A < 0.01 || !this.tex(im, set('plates'), fr + i * 2)) {
        im.setVisible(false);
        continue;
      }
      if (form === 2) {
        const a = this.clock * 0.7 + i * Math.PI;
        im.setVisible(true)
          .setOrigin(0.5, 0.5)
          .setPosition(Math.round(this.lx + Math.cos(a) * 70 * sc), Math.round(this.ly - 66 * sc + Math.sin(a) * 18 * sc))
          .setScale(((110 * sc) / im.width) * (i ? -1 : 1))
          .setRotation(Math.sin(a) * 0.2)
          .setAlpha(A * 0.55);
      } else
        im.setVisible(true)
          .setOrigin(0.5, 0.5)
          .setPosition(Math.round(bx - this.side * (30 + 14 * i) * sc), Math.round(this.ly - (60 + 20 * i) * sc))
          .setScale(((150 * sc) / im.width) * this.side)
          .setRotation(lean + 0.1 * i)
          .setAlpha(A * 0.5);
    }
    // arms: strike on real attack events
    if (this.arm > 0 && A > 0.02 && this.tex(this.armIm, this.armSet === 1 ? 'g1_arm' : 'g2_arm', Math.floor((1 - this.arm / 0.28) * 4))) {
      const a = this.armA,
        left = Math.cos(a) < 0,
        k = (130 * sc) / this.armIm.width;
      this.armIm
        .setVisible(true)
        .setOrigin(0.1, 0.5)
        .setPosition(Math.round(h.x), Math.round(h.y - 54 * sc))
        .setScale(k * (left ? -1 : 1), k)
        .setRotation(left ? a - Math.PI : a)
        .setAlpha(Math.min(1, A * 1.4));
    } else this.armIm.setVisible(false);
    // ground presence (always while transformed, calmer than the Guardian)
    const gset: VxSet = form === 1 ? 'r_ground' : 'v_ground';
    if (this.tex(this.ground, gset, 1 + (Math.floor(this.clock * 3) & 1)))
      this.ground
        .setVisible(true)
        .setPosition(Math.round(this.lx), Math.round(this.ly + 4))
        .setScale((150 * sc * (1 + 0.05 * Math.sin(this.clock * 3.2))) / this.ground.width)
        .setAlpha((0.14 + this.amt * 0.25) * calm);
    else this.ground.setVisible(false);
    // Phantom Legion copies: Vex's own current frame as a dark mirrored silhouette under a thin refractive rim, lunging on their real cuts, gone when the field ends
    const cl = (s.hx.vf ?? []).filter(q => q.k === 'clone');
    for (let i = 0; i < 3; i++) {
      const q = cl[i],
        im = this.clones[i],
        rim = this.rims[i];
      this.cloneCut[i] = Math.max(0, this.cloneCut[i] - dt);
      if (q && h.texture) {
        const t = q.d[0] ? s.enemies.find(e => e.id === q.d[0]) : undefined,
          fade = clamp(Math.min(q.t / 0.25, (VEX2_Q.life - q.t) / 0.4), 0, 1),
          left = t ? t.x < q.x : this.side < 0,
          lunge = this.cloneCut[q.tier % 3] > 0 && t ? Math.sin((this.cloneCut[q.tier % 3] / 0.16) * Math.PI) * 10 : 0;
        const dx = t ? Math.sign(t.x - q.x) * lunge : 0,
          x = Math.round(q.x + dx),
          y = Math.round(q.y + (h.y - p.y));
        im.setTexture(h.texture.key, h.frame.name)
          .setVisible(true)
          .setOrigin(h.originX, h.originY)
          .setScale(h.scaleX, h.scaleY)
          .setFlipX(left)
          .setPosition(x, y)
          .setAlpha(0.72 * fade * calm)
          .setDepth(9.1);
        rim
          .setTexture(h.texture.key, h.frame.name)
          .setVisible(true)
          .setOrigin(h.originX, h.originY)
          .setScale(h.scaleX * 1.035, h.scaleY * 1.02)
          .setFlipX(left)
          .setPosition(x, y)
          .setAlpha(0.3 * fade * calm)
          .setDepth(9.09);
      } else {
        im.setVisible(false);
        rim.setVisible(false);
      }
    }
    this.ghostClock += dt;
    const gd = p.dashRemaining > 0 && !o.reduced;
    if (gd && h.texture && this.ghostClock >= this.ghostNext) {
      this.ghostNext = this.ghostClock + (form === 2 ? 0.028 : 0.04);
      const gi = this.ghostT.indexOf(Math.min(...this.ghostT));
      this.ghostT[gi] = form === 2 ? 0.32 : 0.26;
      this.ghosts[gi]
        .setTexture(h.texture.key, h.frame.name)
        .setOrigin(h.originX, h.originY)
        .setScale(h.scaleX, h.scaleY)
        .setFlipX(h.flipX)
        .setPosition(h.x, h.y)
        .setTint(form === 2 ? 0xc9d2ee : 0x9a63ff)
        .setVisible(true);
    }
    for (let i = 0; i < this.ghosts.length; i++) {
      const g = this.ghosts[i];
      if (this.ghostT[i] > 0) {
        this.ghostT[i] = Math.max(0, this.ghostT[i] - dt);
        g.setAlpha(Math.min(0.5, this.ghostT[i] * 1.6) * calm).setVisible(this.ghostT[i] > 0);
      } else g.setVisible(false);
    }
    const dashing = p.dashRemaining > 0;
    if (dashing && !this.lastDash && !o.reduced)
      this.pop(form === 1 ? 'r_ground' : 'v_ground', [1, 2, 3], h.x, h.y + 6, 80, 200, 0.4, { depth: 3.8, a: 0.4, squash: 0.5 });
    this.lastDash = dashing;
    if (sp > 110 && !flying && !o.reduced && !o.crowded) {
      this.pulseT -= dt;
      if (this.pulseT <= 0) {
        this.pulseT = 0.9;
        this.pop(form === 1 ? 'r_ground' : 'v_ground', [0, 1], h.x, h.y + 6, 60, 120, 0.35, { depth: 3.7, a: 0.2, squash: 0.5 });
      }
    }
  }
  private hideLayers() {
    for (const im of [this.torso, this.head, ...this.plates, this.armIm, this.ground, ...this.clones, ...this.rims, ...this.ghosts])
      im.setVisible(false);
  }
  destroy() {
    for (const q of this.pops) q.im.destroy();
    this.pops = [];
    for (const im of [this.torso, this.head, ...this.plates, this.armIm, this.ground, ...this.clones, ...this.rims, ...this.ghosts])
      im.destroy();
  }
}
