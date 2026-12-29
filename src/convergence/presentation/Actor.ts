/** One unit on the board. It only draws: position, pose and bars come from the playback of core events, never from a callback deciding damage. Positions are kept in cell units and projected every frame, so resize and flip never desync. */
import Phaser from 'phaser';
import { centre } from '../core/hex';
import { defOf, type UnitDef } from '../content/units';
import { type ArtTables, type Clip, famSheetKey } from './art';
import { HERO_FORMS, OVERDRIVE, FORM_COUNT, formOf, type HeroId } from '../content/forms';
import type { Projection } from './project';
import { RELIC_IDS, TEX } from './boardTex';
import { IDLE_FRAMES, IDLE_SECONDS, type IdleBook } from './idle';

export const DT = 1 / 20; // seconds per core tick
/** `stage` is a hero's form, or for a familiar the form of its owner (planning and fixtures only: a real fight reads form events) */
export interface ViewUnit {
  uid: number;
  def: string;
  rank: 1 | 2 | 3;
  side: 0 | 1;
  cell: number;
  stage?: number /** relic ids it wears */;
  gear?: readonly string[];
}
interface Fly {
  t0: number;
  dur: number;
  from: number;
  to: number;
  out: boolean;
}
type Pose =
  | { kind: 'idle' }
  | { kind: 'move'; t0: number; dur: number; from: number; to: number }
  | { kind: 'attack'; t0: number; dur: number }
  | { kind: 'cast'; t0: number; dur: number }
  | { kind: 'hurt'; t0: number }
  | { kind: 'dead'; t0: number };

export class Actor {
  readonly def: UnitDef;
  readonly spr: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Image;
  readonly bars: Phaser.GameObjects.Graphics;
  readonly ring: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly items: Phaser.GameObjects.Image[];
  pose: Pose = { kind: 'idle' };
  cell: number;
  hp: number;
  max: number;
  shield = 0;
  energy: number;
  alive = true;
  face: 1 | -1;
  stunUntil = -1; /** status kind -> sim tick it ends */
  status: Record<string, number> = {};
  raised = 0;
  selected = false;
  hover = false;
  dim = 1;
  /** a brief inner light (form, merge): the tick it was lit; it fades over 160 ms of sim time */ flashAt = -1e9;
  hitUntil = 0;
  private readonly seed: number; /** the tick its battle began: idle and hover phases count from here, so a replayed log draws the same frames */
  epoch = 0;
  /** the last blow: sim tick, weight 0..1, direction it pushes (+1 right) and its light. Drawn as a function of time since the blow, so seek and replay show the same */
  private hitAt = -1e9;
  private hitK = 0;
  private hitDir: 1 | -1 = 1;
  private hitCol = 0xffffff;
  struck(t: number, k: number, dir: 1 | -1, col = 0xffffff) {
    this.hitAt = t;
    this.hitK = Math.max(0, Math.min(1, k));
    this.hitDir = dir;
    this.hitCol = col;
  }
  /** B58: current form stage, the form's transform window, Resonance and Bond (0..100), Overdrive end tick, the familiar's form sheet, and merge/reform flight */
  stage = 0;
  xform: { t0: number; dur: number } | null = null;
  res = 0;
  bond = 0;
  odUntil = -1;
  famStage = 0;
  paired = false;
  fly: Fly | null = null;
  away = false;
  /** the tick its Overdrive body lands, and the light its form gives off */ odFrom = -1;
  glowCol = 0xffe08a;
  /** health that was just lost drains behind the bar: how much stood before the blow and when it came */ private lostFrom = 0;
  private lostAt = -1e9;
  lose(t: number, before: number) {
    if (t - this.lostAt > 12 || before > this.lostFrom) this.lostFrom = before;
    this.lostAt = t;
  }
  /** planning only: a screen offset that settles to zero (a unit gliding to its new cell), the hand that holds it, and the cell it would swap to */
  off = { x: 0, y: 0 };
  held: { x: number; y: number; tilt: number; hidden: boolean } | null = null;
  preview: { cell: number; k: number } | null = null;
  released = -1;
  landing = false;
  /** P04: the last attack or cast as the core reported it (start tick, wind-up ticks, the target's cell, cast or not) and the tick a summon arrived;
   *  the body's role motion is a pure function of these and sim time, so seek and replay draw the same pose */
  swing: { t0: number; dur: number; at: { x: number; y: number } | null; cast: boolean } | null = null;
  born = -1e9;
  /** a step between cells is its own track: a blow or a cast landing mid-step changes the pose, never where the body is going */
  travel: { t0: number; dur: number; from: number; to: number } | null = null;
  constructor(
    scene: Phaser.Scene,
    readonly u: ViewUnit,
    private readonly art: ArtTables,
    hp: number,
    max: number,
    energy: number,
    private readonly idles?: IdleBook,
  ) {
    this.def = defOf(u.def);
    this.seed = ((u.uid * 9301 + 49297) % 233280) / 233280;
    this.cell = u.cell;
    this.hp = hp;
    this.max = max;
    this.energy = energy;
    this.face = u.side === 0 ? 1 : -1;
    const key = this.def.hero ? this.art.heroes[this.def.hero].Idle!.key : `cv-foe-${this.def.foe}`;
    this.shadow = scene.add.image(0, 0, TEX.soft).setTint(0x05030c).setDepth(2);
    this.ring = scene.add
      .image(0, 0, u.rank === 3 ? TEX.ring3 : u.rank === 2 ? TEX.ring2 : TEX.ring)
      .setTint(u.side === 0 ? 0x58e6d2 : 0xff7a55)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(2.2);
    this.glow = scene.add.image(0, 0, TEX.soft).setBlendMode(Phaser.BlendModes.ADD).setDepth(9.5).setVisible(false);
    this.items = (u.gear ?? []).slice(0, 3).map(id =>
      scene.add
        .image(0, 0, TEX.relics, Math.max(0, RELIC_IDS.indexOf(id)))
        .setDepth(40.1)
        .setVisible(false),
    );
    this.spr = scene.add.sprite(0, 0, key, 0).setDepth(10);
    this.bars = scene.add.graphics().setDepth(40);
  }
  destroy() {
    this.spr.destroy();
    this.shadow.destroy();
    this.bars.destroy();
    this.ring.destroy();
    this.glow.destroy();
    for (const i of this.items) i.destroy();
  }
  get heroId(): HeroId | null {
    return (this.def.hero as HeroId | undefined) ?? null;
  }
  /** the ability the core is actually casting now: Overdrive signature, form signature, or the base kit */
  ability(t: number) {
    const h = this.heroId;
    if (!h) return this.def.ability;
    return t < this.odUntil ? OVERDRIVE[h].ability : this.stage ? formOf(h, this.stage).ability : this.def.ability;
  }
  range() {
    const h = this.heroId;
    return h && this.stage ? (formOf(h, this.stage).range ?? this.def.range) : this.def.range;
  }
  get formName() {
    const h = this.heroId;
    return h ? HERO_FORMS[h][Math.min(this.stage, FORM_COUNT[h] - 1)].name : this.def.name;
  }
  /** still in the middle of its own attack or cast at tick t (the same test drawing uses to return to idle, without changing anything) */
  acting(t: number): boolean {
    const p = this.pose;
    if (p.kind !== 'attack' && p.kind !== 'cast') return false;
    return this.def.hero ? !this.heroClip(t).done : t <= p.t0 + p.dur * 1.35;
  }
  setPose(p: Pose) {
    this.pose = p;
    if (p.kind === 'move') this.travel = { t0: p.t0, dur: p.dur, from: p.from, to: p.to };
  }
  /** standing height in cells: the giants are drawn a little shorter than their size class so they do not hide the row behind */
  get tall() {
    const h = this.def.h;
    return h <= 1.2 ? h : 1.2 + (h - 1.2) * 0.55;
  }
  /** while it transforms or fuses it stands in front of whatever fights around it */
  private spotlit(t: number) {
    const x = this.xform;
    return (!!x && x.dur > 0 && t >= x.t0 && t < x.t0 + x.dur + 8) || (this.odFrom >= 0 && t >= this.odFrom - 4 && t < this.odFrom + 22);
  }
  /** how much bigger than its first body it stands: every form adds size and an Overdrive more. A function of sim time, so a replay draws the same */
  grow(t: number) {
    const x = this.xform,
      back = (q: number) => {
        const c = Math.max(0, Math.min(1, q)) - 1;
        return 1 + 2.7 * c * c * c + 1.7 * c * c;
      },
      step = this.def.familiar ? 0.05 : 0.1,
      st = this.def.familiar ? this.famStage : this.stage;
    let g = 1 + step * st;
    if (x && x.dur > 0 && t < x.t0 + x.dur * 1.5) g -= step * (1 - back((t - x.t0) / (x.dur * 0.8)));
    if (this.odFrom >= 0 && t >= this.odFrom)
      g *= 1 + 0.17 * (back((t - this.odFrom) / 7) - Math.max(0, Math.min(1, (t - this.odUntil) / 10)));
    return g;
  }
  /** logical position in cell units at sim time `t` (ticks) */
  logical(t: number): { x: number; y: number } {
    const a = centre(this.cell);
    if (this.fly) {
      const f = this.fly,
        k = Math.min(1, Math.max(0, (t - f.t0) / f.dur)),
        e = k * k * (3 - 2 * k),
        A = centre(f.from),
        B = centre(f.to);
      return { x: A.x + (B.x - A.x) * e, y: A.y + (B.y - A.y) * e - Math.sin(k * Math.PI) * 0.45 };
    }
    const tr = this.travel;
    if (tr) {
      const A = centre(tr.from),
        b = centre(tr.to),
        k = Math.min(1, Math.max(0, (t - tr.t0) / tr.dur));
      return { x: A.x + (b.x - A.x) * k, y: A.y + (b.y - A.y) * k };
    }
    return a;
  }
  /** role motion at sim time t: an offset in cell units toward the target, squash, and a tilt (radians, toward the target) */
  private motion(t: number, L: { x: number; y: number }): { dx: number; dy: number; sx: number; sy: number; rot: number } {
    const out = { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0 },
      born = (t - this.born) * DT;
    if (born >= 0 && born < 0.45) {
      const k = born / 0.45,
        e = k * k * (3 - 2 * k);
      out.sx = out.sy = 0.35 + 0.65 * e;
      out.dy = 0.12 * (1 - e);
    }
    const sw = this.swing;
    if (!sw || this.def.hero || !this.alive) return out;
    const k = (t - sw.t0) / Math.max(1, sw.dur);
    if (k < 0 || k > 2) return out;
    const e = (x: number) => {
        const c = Math.max(0, Math.min(1, x));
        return c * c * (3 - 2 * c);
      },
      amp = sw.cast ? 1.35 : 1;
    let ux = this.face as number,
      uy = 0;
    if (sw.at !== null) {
      const b = sw.at,
        vx = b.x - L.x,
        vy = b.y - L.y,
        d = Math.hypot(vx, vy);
      if (d > 0.05) {
        ux = vx / d;
        uy = vy / d;
      }
    }
    const fa = this.art.foes[this.def.foe!],
      spinner = !!fa?.hover && (this.def.role === 'Weaver' || this.def.role === 'Arcanist' || this.def.role === 'Warden');
    // reach along the line to the target: wind-up, contact at k = 1, recovery to k = 2
    const along = (back: number, hit: number, hold = 0.3) =>
      k < 1 ? -back * e(k / 0.8) + (back + hit) * e((k - 0.8) / 0.2) : k < 1 + hold ? hit : hit * (1 - e((k - 1 - hold) / (1 - hold)));
    let r = 0;
    switch (this.def.role) {
      case 'Duelist':
        r = k < 0.5 ? 0 : k < 1 ? 0.34 * e((k - 0.5) / 0.5) : k < 1.3 ? 0.34 : 0.34 * (1 - e((k - 1.3) / 0.7));
        if (k > 0.35 && k < 0.55) {
          out.sx = 1.04;
          out.sy = 0.96;
        }
        break;
      case 'Vanguard':
        r = along(0.07, 0.15);
        if (k > 0.55 && k < 0.85) {
          out.sx = 1.05;
          out.sy = 0.95;
        }
        if (k >= 0.95 && k < 1.2) {
          out.sx = 1.08;
          out.sy = 0.92;
          out.dy = 0.02;
        }
        break;
      case 'Warden':
        r = along(0.04, 0.09, 0.2);
        out.sy = k < 0.9 ? 1 - 0.04 * e(k / 0.6) : k < 1.6 ? 0.96 + 0.04 * e((k - 0.9) / 0.7) : 1;
        out.sx = 2 - out.sy;
        break;
      case 'Marksman':
        r = k < 1 ? -0.03 * e(k) : k < 1.25 ? -0.03 - 0.06 * e((k - 1) / 0.25) : -0.09 * (1 - e((k - 1.25) / 0.6));
        out.dy = k < 1 ? -0.025 * e(k) : -0.025 * (1 - e((k - 1) / 0.8));
        break;
      case 'Arcanist':
        out.dy = k < 1 ? -0.07 * e(k) : -0.07 * (1 - e((k - 1) / 0.9));
        out.sx = out.sy = k < 1 ? 1 + 0.05 * e(k) : k < 1.2 ? 1.05 + 0.03 * e((k - 1) / 0.2) : 1.08 - 0.08 * e((k - 1.2) / 0.8);
        r = k < 1 ? 0 : k < 1.2 ? 0.05 * e((k - 1) / 0.2) : 0.05 * (1 - e((k - 1.2) / 0.8));
        break;
      case 'Weaver':
        out.dy = k < 1 ? -0.05 * e(k) : k < 1.25 ? -0.05 - 0.03 * e((k - 1) / 0.25) : -0.08 * (1 - e((k - 1.25) / 0.75));
        out.rot = k < 1 ? 0.07 * Math.sin(k * Math.PI * 2) : 0;
        if (k >= 1 && k < 1.4) {
          out.sx = 1.06;
          out.sy = 1.02;
        }
        break;
    }
    if (spinner) out.rot = k < 1 ? -0.25 * e(k) : k < 1.3 ? -0.25 + 0.6 * e((k - 1) / 0.3) : 0.35 * (1 - e((k - 1.3) / 0.7));
    out.dy *= amp;
    r *= amp;
    out.dx += ux * r;
    out.dy += uy * r;
    out.rot *= this.face;
    return out;
  }
  private foeFrame(t: number): number {
    const f = this.art.foes[this.def.foe!].frames,
      p = this.pose;
    if (p.kind === 'dead') return f.death[Math.min(f.death.length - 1, Math.floor((t - p.t0) * DT * 12))];
    if (p.kind === 'hurt') return f.hurt;
    if (p.kind === 'attack' || p.kind === 'cast') {
      const k = (t - p.t0) / p.dur;
      return k < 1 ? f.windup : k < 1.35 ? f.strike : f.idle;
    }
    if (p.kind === 'move') return f.walk[Math.floor((t - p.t0) * DT * 8) % f.walk.length];
    return this.def.familiar ? Math.floor((t - this.epoch) * DT * 6 + this.seed * 4) % 4 : f.idle;
  }
  private heroFrame(c: Clip, t: number, impactAt?: number, t0?: number): number {
    if (impactAt !== undefined && t0 !== undefined) {
      const rel = Math.max(0, Math.min(1, (t - t0) / Math.max(1, impactAt - t0))),
        before = rel * c.release;
      if (t < impactAt) return Math.min(c.frames - 1, Math.floor(before));
      return Math.min(c.frames - 1, Math.floor(c.release + (t - impactAt) * DT * c.fps));
    }
    return 0;
  }
  /** the clip and frame for the current pose; returns false when the pose has run its course (back to idle) */
  private heroClip(t: number): { c: Clip; f: number; done: boolean } {
    const set = this.art.forms[this.def.hero!][this.stage] ?? this.art.heroes[this.def.hero!],
      p = this.pose;
    if (this.xform && this.xform.dur > 0 && t < this.xform.t0 + this.xform.dur && p.kind !== 'dead') {
      const c = set.Transform ?? this.art.forms[this.def.hero!][Math.max(0, this.stage - 1)]?.Transform;
      if (c) return { c, f: Math.min(c.frames - 1, Math.floor(((t - this.xform.t0) / this.xform.dur) * c.frames)), done: false };
    }
    if (p.kind === 'dead') {
      const c = set.Death!;
      return { c, f: Math.min(c.frames - 1, Math.floor((t - p.t0) * DT * c.fps)), done: false };
    }
    if (p.kind === 'hurt') {
      const c = set.Hurt!,
        f = Math.floor((t - p.t0) * DT * c.fps);
      return { c, f: Math.min(c.frames - 1, f), done: f >= c.frames };
    }
    if (p.kind === 'attack') {
      const c = set.BasicPunch!,
        f = this.heroFrame(c, t, p.t0 + p.dur, p.t0);
      return { c, f, done: f >= c.frames - 1 && t > p.t0 + p.dur };
    }
    if (p.kind === 'cast') {
      const c = set.Cast ?? set.BasicPunch!,
        f = this.heroFrame(c, t, p.t0 + p.dur, p.t0);
      return { c, f, done: f >= c.frames - 1 && t > p.t0 + p.dur };
    }
    if (p.kind === 'move') {
      const c = set.Run!;
      return { c, f: Math.floor((t - p.t0) * DT * c.fps) % c.frames, done: false };
    }
    const c = set.Idle!;
    return { c, f: Math.floor(((t - this.epoch) * DT + this.seed * 3) * c.fps) % c.frames, done: false };
  }
  /** draw at sim time `t` (ticks) with the given projection and device scale */
  draw(t: number, proj: Projection, dpr: number, reduced: boolean) {
    const L0 = this.logical(t),
      m = reduced ? { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0 } : this.motion(t, L0),
      P = proj.at(L0.x + m.dx, L0.y + m.dy),
      P0 = m.dx || m.dy ? proj.at(L0.x, L0.y) : { ...P },
      cw = proj.cw,
      hand = this.held;
    if (this.preview && this.preview.k > 0) {
      const q = proj.cell(this.preview.cell),
        k = this.preview.k,
        e = k * k * (3 - 2 * k);
      for (const A of [P, P0]) {
        A.x += (q.x - A.x) * e;
        A.y += (q.y - A.y) * e - Math.sin(k * Math.PI) * cw * 0.12;
      }
    }
    P.x += this.off.x;
    P.y += this.off.y;
    P0.x += this.off.x;
    P0.y += this.off.y;
    const s = P.s / cw; // depth scale
    if (this.fly && t >= this.fly.t0 + this.fly.dur) {
      const out = this.fly.out;
      this.fly = null;
      if (!out) this.away = true;
    }
    this.bar = null;
    if ((this.away && !this.fly) || hand?.hidden) {
      this.spr.setVisible(false);
      this.shadow.setVisible(false);
      this.ring.setVisible(false);
      this.glow.setVisible(false);
      return;
    }
    this.spr.setVisible(true).setBlendMode(Phaser.BlendModes.NORMAL);
    this.shadow.setVisible(true);
    const hero = !!this.def.hero,
      big = this.grow(t),
      H = this.tall * cw * big;
    let ox = 0.5,
      oy = 0.97,
      k = 1,
      frame = 0,
      key: string;
    if (hero) {
      const r = this.heroClip(t);
      if (r.done && this.pose.kind !== 'dead') this.pose = { kind: 'idle' };
      const { c, f } = this.heroClip(t),
        b0 = this.art.forms[this.def.hero!][0].Idle!;
      key = c.key;
      frame = f;
      ox = c.ox;
      oy = c.oy;
      k = H / (b0.fh * b0.oy);
    } else {
      const fa = this.art.foes[this.def.foe!];
      key = this.def.familiar && this.famStage ? famSheetKey(this.def.foe!, this.famStage) : `cv-foe-${this.def.foe}`;
      if (!this.spr.scene.textures.exists(key)) key = `cv-foe-${this.def.foe}`;
      frame = this.foeFrame(t);
      ox = fa.ox;
      oy = fa.oy;
      k = (H * (this.def.familiar ? fa.scale : 1)) / (fa.fh * fa.oy);
      if (this.pose.kind === 'attack' || this.pose.kind === 'cast') {
        const q = this.pose;
        if (t > q.t0 + q.dur * 1.35) this.pose = { kind: 'idle' };
      }
      if (this.pose.kind === 'hurt' && t > this.pose.t0 + 5) this.pose = { kind: 'idle' };
      if (!this.def.familiar && !reduced && this.pose.kind === 'idle') {
        const loop = this.idles?.of(key, fa.frames.idle, { x: fa.fw * ox, y: fa.fh * oy, hover: fa.hover });
        if (loop) {
          key = loop;
          frame = Math.floor((((t - this.epoch) * DT) / IDLE_SECONDS + this.seed + 1) * IDLE_FRAMES) % IDLE_FRAMES;
        }
      }
    }
    if (this.spr.texture.key !== key) this.spr.setTexture(key);
    const fk = this.fly ? Math.min(1, Math.max(0, (t - this.fly.t0) / this.fly.dur)) : 0,
      fs = this.fly ? (this.fly.out ? 0.35 + 0.65 * fk : 1 - 0.6 * fk) : 1,
      fa2 = this.fly ? (this.fly.out ? fk : 1 - fk * fk) : 1,
      lifted = hand ? 1.1 : 1;
    this.spr
      .setFrame(frame)
      .setOrigin(ox, oy)
      .setScale(k * s * fs * m.sx * lifted, k * s * fs * m.sy * lifted)
      .setFlipX(this.face < 0)
      .setRotation(hand ? hand.tilt : m.rot);
    const bob =
        !hero && this.art.foes[this.def.foe!].hover && !reduced && this.alive
          ? Math.sin((t - this.epoch) * 0.17 + this.seed * 6) * 0.03 * cw * s
          : 0,
      lift = this.raised * 0.11 * cw * s + bob,
      ht = (t - this.hitAt) * DT,
      pushK = ht >= 0 && ht < 0.45 ? (ht < 0.05 ? ht / 0.05 : Math.exp(-(ht - 0.05) * 9)) : 0,
      shake = reduced ? 0 : this.hitDir * pushK * (0.04 + 0.08 * this.hitK) * cw * s;
    const X = hand ? hand.x : P.x + shake,
      Y = hand ? hand.y + H * s * 0.62 : P.y - lift,
      dead = this.pose.kind === 'dead' ? this.pose.t0 : t;
    this.spr
      .setPosition(X, Y)
      .setDepth(hand ? 43 : this.spotlit(t) ? 29 : 10 + P.y / 1000)
      .setAlpha(
        fa2 *
          (this.def.summon ? 0.82 : 1) *
          (this.alive ? this.dim : Math.max(0, Math.min(1, 1 - ((t - dead) * DT - 0.9) / 0.6)) * this.dim),
      );
    const flash = Math.max(0, 1 - ((t - this.flashAt) * 50) / 160),
      lit = Math.max(flash * 0.8, ht >= 0 && ht < 0.2 ? (1 - ht / 0.2) * (0.5 + 0.45 * this.hitK) : 0);
    if (lit > 0) {
      const c = flash * 0.8 >= lit ? 0xffffff : this.hitCol,
        q = lit * 0.4,
        ch = (v: number) => Math.round(v * q);
      this.spr.tintMode = Phaser.TintModes.ADD;
      this.spr.setTint((ch((c >> 16) & 255) << 16) | (ch((c >> 8) & 255) << 8) | ch(c & 255));
    } else {
      this.spr.tintMode = Phaser.TintModes.MULTIPLY;
      this.spr.clearTint();
    }
    // the contact shadow stays on the floor: it spreads and pales as the body rises, so a jump, a hover and a lifted unit all read as height
    const body = cw * s * big,
      up = hand ? 1 : Math.min(1, Math.max(0, lift) / (cw * 0.5)),
      sh = this.alive ? 1 : Math.max(0, 1 - ((t - dead) * DT) / 1.2);
    this.shadow
      .setPosition(X, hand ? Y + cw * 0.34 : P.y + body * 0.015)
      .setDisplaySize(body * (1.12 + 0.25 * up), body * (0.42 + 0.08 * up))
      .setAlpha((0.62 - 0.24 * up) * sh * fa2 * this.dim)
      .setDepth(hand ? 42 : 2);
    const mine = this.u.side === 0;
    this.ring
      .setPosition(P0.x, P0.y)
      .setDisplaySize(body * 0.98, body * 0.98 * 0.5)
      .setVisible(this.alive && !hand)
      .setTint(this.selected ? 0xffe08a : mine ? 0x58e6d2 : 0xff7a55)
      .setAlpha((this.selected ? 1 : this.hover ? 0.95 : 0.62) * this.dim);
    const od = this.odFrom >= 0 && t >= this.odFrom && t < this.odUntil,
      pu = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.45);
    if (this.alive && !this.fly && hero && (this.stage > 0 || od))
      this.glow
        .setVisible(true)
        .setTint(this.glowCol)
        .setPosition(X, Y - H * s * 0.46)
        .setDisplaySize(H * s * (od ? 1.9 + 0.12 * pu : 1.25 + 0.1 * this.stage), H * s * (od ? 2.1 + 0.12 * pu : 1.45))
        .setAlpha(od ? 0.5 + 0.16 * pu : 0.12 + 0.06 * this.stage + 0.04 * pu)
        .setDepth(hand ? 42.5 : this.spotlit(t) ? 28.9 : 9.4 + P.y / 1000);
    else this.glow.setVisible(false);
    if (!this.alive || this.fly || hand) return;
    const w = Math.max(40 * dpr, cw * s * 0.76),
      bh = Math.max(5 * dpr, cw * 0.062),
      up2 = this.u.rank > 1 || this.pips(t).length ? bh * 1.9 : 0,
      dn = this.items.length ? Math.max(12 * dpr, cw * 0.15) + bh * 0.4 : 0,
      h = up2 + bh * 1.62 + dn;
    this.bar = { x: P0.x, y: P0.y - H * s - lift - 3 * dpr - bh * 1.62 - dn * 0.72 - up2, w, h, up: up2, bh };
  }
  /** where its bar wants to stand this frame (top centre), or null while it has none; the scene moves bars apart, then calls drawBar */
  bar: { x: number; y: number; w: number; h: number; up: number; bh: number } | null = null; /** how far the scene moved it */
  barDy = 0;
  private pips(t: number) {
    return Object.keys(PIP).filter(k => (this.status[k] ?? -1) > t);
  }
  drawBar(t: number, dpr: number) {
    const g = this.bars as unknown as Poly;
    this.bars.clear();
    const b = this.bar;
    if (!b) {
      for (const i of this.items) i.setVisible(false);
      return;
    }
    const hero = !!this.def.hero,
      badge = hero || (!!this.def.familiar && this.paired),
      { w, bh } = b,
      eh = Math.max(2 * dpr, bh * 0.42),
      x0 = b.x - w / 2,
      y = b.y + this.barDy + b.up,
      frac = Math.max(0, this.hp) / this.max,
      mine = this.u.side === 0,
      alpha = this.dim;
    this.bars.setAlpha(alpha);
    const pool = Math.max(this.max, this.hp + this.shield),
      px = (v: number) => (w * v) / pool;
    g.fillStyle(0x05040c, 0.88).fillRoundedRect(x0 - 2 * dpr, y - 2 * dpr, w + 4 * dpr, bh + eh + 5 * dpr, Math.min(4 * dpr, bh * 0.6));
    g.lineStyle(dpr, this.selected ? 0xffe08a : mine ? 0x2c6f72 : 0x7a3a30, 0.95).strokeRoundedRect(
      x0 - 2 * dpr,
      y - 2 * dpr,
      w + 4 * dpr,
      bh + eh + 5 * dpr,
      Math.min(4 * dpr, bh * 0.6),
    );
    const since = t - this.lostAt;
    if (since >= 0 && since < 14 && this.lostFrom > this.hp) {
      const k = since < 5 ? 1 : 1 - (since - 5) / 9;
      g.fillStyle(0xfff0d8, 0.85).fillRect(x0, y, px(Math.min(this.max, this.hp + (this.lostFrom - this.hp) * k)), bh);
    }
    const col = mine ? 0x3fd9bf : 0xf0604a;
    g.fillStyle(col, 1).fillRect(x0, y, px(Math.max(0, this.hp)), bh);
    g.fillStyle(0xffffff, 0.28).fillRect(x0, y, px(Math.max(0, this.hp)), Math.max(1, bh * 0.36));
    if (this.shield > 0) {
      g.fillStyle(0xffe9a8, 1).fillRect(x0 + px(Math.max(0, this.hp)), y, px(this.shield), bh);
    }
    const step = pool > 2600 ? 500 : 250;
    g.fillStyle(0x05040c, 0.6);
    for (let v = step; v < Math.max(0, this.hp) + this.shield; v += step)
      g.fillRect(x0 + px(v) - dpr * 0.5, y, dpr, v % 1000 === 0 ? bh : bh * 0.6);
    const ready = this.energy >= 100;
    g.fillStyle(ready ? 0xe6d4ff : 0xa77bff, 1).fillRect(x0, y + bh + dpr, w * Math.min(1, this.energy / 100), eh);
    if (frac > 0 && frac < 0.25)
      g.lineStyle(dpr * 1.5, 0xff4a3c, 0.5 + 0.4 * Math.sin(t * 0.7)).strokeRoundedRect(
        x0 - 3 * dpr,
        y - 3 * dpr,
        w + 6 * dpr,
        bh + eh + 7 * dpr,
        4 * dpr,
      );
    if (badge) {
      // the round seal at the left end: it fills with Resonance (a familiar: Bond) and carries one bar per form reached
      const v = (hero ? this.res : this.bond) / 100,
        r = bh * 1.12 + 2 * dpr,
        cx = x0 - r * 0.45,
        cy = y + (bh + eh) / 2 + dpr * 0.5,
        full = v >= 1,
        c = hero ? 0xffc24a : 0x6fe7d6;
      if (full || (this.odFrom >= 0 && t < this.odUntil)) g.fillStyle(c, 0.22 + 0.16 * Math.sin(t * 0.5)).fillCircle(cx, cy, r * 1.55);
      g.fillStyle(0x05040c, 1).fillCircle(cx, cy, r + 1.5 * dpr);
      g.fillStyle(hero ? 0x3a2a12 : 0x123430, 1).fillCircle(cx, cy, r);
      if (v > 0) {
        g.fillStyle(full ? 0xfff1b0 : c, 1);
        g.slice(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 1.9999 * Math.min(1, v), false);
        g.fillPath();
      }
      g.fillStyle(0x120c1e, 1).fillCircle(cx, cy, r * 0.66);
      g.fillStyle(this.stage || !hero ? 0xffffff : c, 1);
      if (hero && this.stage > 0)
        for (let i = 0; i < this.stage; i++)
          g.fillRect(cx + (i - (this.stage - 1) / 2) * r * 0.36 - r * 0.11, cy - r * 0.38, r * 0.22, r * 0.76);
      else
        g.fillPoints(
          [
            { x: cx, y: cy - r * 0.34 },
            { x: cx + r * 0.34, y: cy },
            { x: cx, y: cy + r * 0.34 },
            { x: cx - r * 0.34, y: cy },
          ],
          true,
        );
    }
    const st = this.pips(t),
      stars = this.u.rank > 1 ? this.u.rank : 0,
      sr = bh * 0.92,
      pr = bh * 0.72,
      gap = sr * 0.35,
      total = stars * (sr * 2 + gap) + st.length * (pr * 2 + gap * 1.6);
    let cx = b.x - total / 2;
    const cy = y - bh * 1.05 - dpr;
    for (let i = 0; i < stars; i++, cx += sr * 2 + gap) {
      star(g, cx + sr, cy, sr * 1.28, 0x1a0f05, 1);
      star(g, cx + sr, cy, sr, this.u.rank === 3 ? 0xffc93c : 0xdfe8f5, 1);
      star(g, cx + sr, cy - sr * 0.1, sr * 0.5, 0xffffff, 0.75);
    }
    /** each status has its own silhouette, so meaning never depends on hue alone: stun diamond, root square, slow down-triangle, expose ring, mark cross, brand up-triangle */
    for (const k of st) {
      const col2 = PIP[k],
        r = pr,
        x = cx + r;
      cx += r * 2 + gap * 1.6;
      g.fillStyle(0x05060c, 0.95).fillCircle(x, cy, r * 1.4);
      g.lineStyle(dpr, col2, 0.8).strokeCircle(x, cy, r * 1.4);
      g.fillStyle(col2, 1);
      g.lineStyle(1.7 * dpr, col2, 1);
      const q = r * 0.86;
      if (k === 'stun')
        g.fillPoints(
          [
            { x, y: cy - q },
            { x: x + q, y: cy },
            { x, y: cy + q },
            { x: x - q, y: cy },
          ],
          true,
        );
      else if (k === 'root') g.fillRect(x - q * 0.75, cy - q * 0.75, q * 1.5, q * 1.5);
      else if (k === 'slow')
        g.fillPoints(
          [
            { x: x - q, y: cy - q * 0.8 },
            { x: x + q, y: cy - q * 0.8 },
            { x, y: cy + q },
          ],
          true,
        );
      else if (k === 'expose') g.strokeCircle(x, cy, q * 0.7);
      else if (k === 'mark') {
        g.lineBetween(x - q, cy, x + q, cy);
        g.lineBetween(x, cy - q, x, cy + q);
      } else
        g.fillPoints(
          [
            { x: x - q, y: cy + q * 0.8 },
            { x: x + q, y: cy + q * 0.8 },
            { x, y: cy - q },
          ],
          true,
        );
    }
    const is = Math.max(12 * dpr, b.bh * 2.7),
      iy = y + bh + eh + 4 * dpr + is / 2;
    this.items.forEach((im, i) => {
      const ix = b.x + (i - (this.items.length - 1) / 2) * (is + 2 * dpr);
      g.fillStyle(0x05040c, 0.92).fillRoundedRect(ix - is / 2 - dpr, iy - is / 2 - dpr, is + 2 * dpr, is + 2 * dpr, 3 * dpr);
      g.lineStyle(dpr, 0xc99a4a, 0.95).strokeRoundedRect(ix - is / 2 - dpr, iy - is / 2 - dpr, is + 2 * dpr, is + 2 * dpr, 3 * dpr);
      im.setVisible(true).setPosition(ix, iy).setDisplaySize(is, is).setAlpha(alpha);
    });
  }
}
type Poly = Phaser.GameObjects.Graphics & { fillPoints(p: { x: number; y: number }[], close?: boolean): void };
const PIP: Record<string, number> = { stun: 0xc9a5ff, root: 0x7fe6ff, slow: 0x6fa8ff, expose: 0xff6a8a, mark: 0xb56bff, brand: 0xff7a2e };
function star(g: Poly, x: number, y: number, r: number, col: number, a: number) {
  const p: { x: number; y: number }[] = [];
  for (let i = 0; i < 10; i++) {
    const q = i % 2 ? r * 0.46 : r,
      an = -Math.PI / 2 + (i * Math.PI) / 5;
    p.push({ x: x + Math.cos(an) * q, y: y + Math.sin(an) * q });
  }
  g.fillStyle(col, a);
  g.fillPoints(p, true);
}
