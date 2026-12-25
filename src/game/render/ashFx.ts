/** B33 Ren, Ashen Eclipse presentation. Pure projection of sim state (ash_* events, the cast, hx.brands, the cinema); it never decides anything. Art: ImageGen sheets cut by art/b33/process.py (ef_* = the Eclipse Fox family, af_* = ash effect sprites).
 *  Every effect is gated on what the simulation reports (hits, miss, block), so a miss never plays an impact. Reduced Effects drops shake, hit-stop, drifting cinders and the fox's secondary layers; gameplay geometry (telegraphs, rings) stays. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import type { AbilityEvent } from '../../sim/abilityEvents';
import { KAI_GROUND_DY } from '../../assets/kaiAnimation';
import { ImpactDirector } from './impactDirector';

export const ASH_FX = [
  'ef_head',
  'ef_stream',
  'ef_paw',
  'ef_jaw',
  'af_claws',
  'af_erupt',
  'af_crater',
  'af_tail',
  'af_brand',
  'af_front',
  'af_cinders',
  'af_core',
  'af_bite',
] as const;
export const ashKey = (n: string) => `b33-${n}`;
export const ashUrl = (n: string) => `/art/b33/${n}.webp`;
/** P04: the Overdrive Eclipse fox aura, four-frame loops per view (rest/stream = side, flare = front, back), pixel art on black drawn with ADD blend like Form I's Crimson fox (art/p04/eclipse-aura) */
const ECL_VIEWS = ['rest', 'stream', 'flare', 'back'] as const;
export const ECL_NAMES = ECL_VIEWS.flatMap(v => [0, 1, 2, 3].map(i => `${v}${i}`));
export const eclKey = (n: string) => `ecl-${n}`;
export const eclUrl = (n: string) => `/art/fx/ren-eclipse/${n}.png`;
const GY = KAI_GROUND_DY,
  MID = GY - 34,
  ADD = Phaser.BlendModes.ADD,
  NORMAL = Phaser.BlendModes.NORMAL;
const ang = (dx: number, dy: number) => Math.atan2(dy, dx);
const EMBER = 0xff9a3c;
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
  sy: number;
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
  a?: number;
  flip?: boolean;
}
const MAX_POPS = 130;
type Slot = 'core' | 'gauntlet' | 'ghost' | 'tele';

export class AshFx {
  private pops: Pop[] = [];
  private g: Phaser.GameObjects.Graphics;
  private lastEvent = 0;
  private readonly director = new ImpactDirector();
  private shake = 0;
  private clock = 0;
  private ghost: Phaser.GameObjects.Image | null = null;
  private readonly aura: Record<(typeof ECL_VIEWS)[number], Phaser.GameObjects.Image | null> = {
    rest: null,
    stream: null,
    flare: null,
    back: null,
  };
  private facing = 'east';
  private wE = 1;
  private wS = 0;
  private wN = 0;
  private mv = 0;
  private lunge = 0;
  private hx = 0;
  private hy = 0;
  private hs = 0.5;
  private px = 0;
  private py = 0;
  private fresh = true;
  private core: Phaser.GameObjects.Image | null = null;
  private gauntlet: Phaser.GameObjects.Image | null = null;
  private tele: Phaser.GameObjects.Image | null = null;
  private teleTails: Phaser.GameObjects.Image[] = [];
  private foxA = 0;
  private side = 1;
  private lx = 0;
  private ly = 0;
  private jet = 0;
  private cinderT = 0;
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly events: boolean,
  ) {
    this.g = scene.add.graphics().setDepth(3.66);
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
    return this.scene.textures.exists(ashKey(n));
  }
  private pop(n: string, x: number, y: number, w: number, dur: number, o: PopOpt = {}) {
    if (!this.has(n) || this.pops.length >= MAX_POPS) return null;
    const im = this.scene.add
      .image(x, y, ashKey(n))
      .setDepth(o.depth ?? 11.5)
      .setBlendMode(o.blend ?? ADD)
      .setAlpha(0)
      .setRotation(o.rot ?? 0);
    if (o.origin) im.setOrigin(...o.origin);
    if (o.flip) im.setFlipX(true);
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
      sy: o.sy ?? 1,
    });
    return im;
  }
  private flat(n: string, x: number, y: number, w: number, dur: number, o: PopOpt = {}) {
    return this.pop(n, x, y, w, dur, { depth: 3.7, sy: 0.5, ...o });
  }
  private img(slot: Slot, n: string, blend: Phaser.BlendModes = NORMAL) {
    let im = this[slot];
    if (!im && this.has(n)) {
      im = this.scene.add.image(0, 0, ashKey(n)).setBlendMode(blend);
      this[slot] = im;
    }
    return im;
  }

  /** hero: the drawn sprite (feet) and its base scale, so the aura wraps the figure exactly as Form I's fox does */
  update(dt: number, s: GameState, reduced: boolean, crowded: boolean, facing = 'east', hero?: { x: number; y: number }, scale = 0.5) {
    this.facing = facing;
    this.hx = hero?.x ?? s.player.x;
    this.hy = hero?.y ?? s.player.y + GY;
    this.hs = scale;
    this.g.clear();
    this.director.tick(s.phase === 'running' ? dt : 0);
    this.clock += s.phase === 'running' ? dt : 0;
    const p = s.player,
      ash = s.hero === 'ren' && p.form === 2,
      R = Math.random,
      lite = reduced || crowded;
    if (this.events)
      for (const ev of s.abilityEvents)
        if (ev.id > this.lastEvent) {
          this.lastEvent = ev.id;
          this.onEvent(ev, s, reduced);
        }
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
      q.im.setScale(sc, sc * q.sy);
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
    const cin = s.cinema;
    if (s.hero !== 'ren' || (!ash && cin?.to !== 2)) {
      this.hideLive();
      return;
    }
    // ---- the reveal: a silent dark eclipse grows behind Ren before the break (the heroFxView motes and rays do the gathering)
    if (cin && cin.to === 2) {
      const u = Math.min(1, cin.t / cin.breakAt),
        c = this.img('core', 'af_core');
      if (c)
        c.setVisible(cin.t < cin.breakAt + 0.5)
          .setPosition(p.x, p.y + MID - 26)
          .setDepth(9.3)
          .setDisplaySize(70 + 150 * u, (70 + 150 * u) * 0.79)
          .setAlpha(Math.min(1, u * 1.4) * (cin.t < cin.breakAt ? 1 : Math.max(0, 1 - (cin.t - cin.breakAt) / 0.5)));
      this.hideFox();
      return;
    }
    if (s.phase !== 'running') {
      this.hideFox();
      return;
    }
    // ---- ordinary play: a low ash ring and drifting cinders at Ren's feet (Ash Brands and every move are drawn by te/renVfx.ts since Target Pass E)
    this.cinderT += dt;
    if (!lite && p.hp > 0 && this.cinderT > 0.14) {
      this.cinderT = 0;
      this.pop('af_cinders', p.x + (R() - 0.5) * 30, p.y + GY - 6, 26 + R() * 14, 0.9, {
        depth: 9,
        vy: -34 - R() * 26,
        vx: (R() - 0.5) * 14,
        a: 0.55,
        grow: 0.6,
      });
    }
    this.g.lineStyle(1.5, EMBER, 0.2 + 0.08 * Math.sin(this.clock * 3)).strokeEllipse(p.x, p.y + GY + 2, 64, 20);
    // ---- flight: ember jets under the boots
    /* P03: the flight ember jet moved to the shared FlightFx (it was placed at the ground while the body flew) */
    if (p.dashRemaining > 0 && !reduced) {
      const sp = Math.hypot(p.vx, p.vy);
      this.jet += dt * 0.5;
      if (sp > 40 && this.jet > 0.04) {
        this.jet = 0;
        const a = Math.atan2(p.vy, p.vx);
        this.pop('af_tail', p.x - Math.cos(a) * 10, p.y + MID - Math.sin(a) * 10, 150, 0.32, {
          rot: a + Math.PI,
          origin: [0.05, 0.5],
          a: 0.6,
          grow: 1.1,
          blend: NORMAL,
          depth: 9.2,
        });
      }
    } // an ash-tail streak follows the pounce and the flight
    // ---- Eclipse Nine-Tailed Fox (Overdrive): a layered beast behind Ren; paws and jaws strike with his real hits
    this.fox(dt, s, reduced);
  }
  private hideFox() {
    for (const im of Object.values(this.aura)) im?.setVisible(false);
    this.fresh = true;
  }
  private hideTele() {
    this.tele?.setVisible(false);
    for (const t of this.teleTails) t.setVisible(false);
  }
  private hideLive() {
    this.hideTele();
    this.hideFox();
    this.core?.setVisible(false);
    this.gauntlet?.setVisible(false);
    this.ghost?.setVisible(false);
  }
  /** P04: the Eclipse Nine-Tailed Fox aura wraps Ren the way Form I's Crimson fox does (renFox.ts): chest behind him, head above his shoulders, nine tails
   *  fanned round him; a translucent four-frame pixel-art loop per view drawn with ADD blend, cross-faded by facing (side rest/stream, front, back). */
  private auraTex(v: (typeof ECL_VIEWS)[number], i: number) {
    const k = eclKey(`${v}${i & 3}`);
    if (!this.scene.textures.exists(k)) return null;
    let im = this.aura[v];
    if (!im) {
      im = this.aura[v] = this.scene.add
        .image(0, 0, k)
        .setBlendMode(ADD)
        .setDepth(v === 'back' ? 9.05 : 9.0);
    }
    if (im.texture.key !== k) im.setTexture(k);
    return im;
  }
  private fox(dt: number, s: GameState, reduced: boolean) {
    const p = s.player,
      on = p.odT > 0 && p.hp > 0,
      want = on ? (p.odT < 1 ? Math.max(0, Math.min(1, p.odT)) : 1) : 0;
    this.foxA += (want - this.foxA) * Math.min(1, dt * (on ? 3.2 : 9));
    if (this.foxA < 0.01) {
      this.hideFox();
      return;
    }
    if (this.fresh) {
      this.lx = this.hx;
      this.ly = this.hy;
      this.px = this.hx;
      this.py = this.hy;
      this.fresh = false;
    }
    const vx = dt > 0 ? (this.hx - this.px) / dt : 0,
      vy = dt > 0 ? (this.hy - this.py) / dt : 0;
    this.px = this.hx;
    this.py = this.hy;
    this.lx += (this.hx - this.lx) * Math.min(1, dt * 9);
    this.ly += (this.hy - this.ly) * Math.min(1, dt * 9);
    const f = this.facing,
      ease = Math.min(1, dt * 9),
      sc = this.hs / 0.5;
    if (f === 'east') this.side = 1;
    else if (f === 'west') this.side = -1;
    this.wE += ((f === 'east' || f === 'west' ? 1 : 0) - this.wE) * ease;
    this.wS += ((f === 'south' ? 1 : 0) - this.wS) * ease;
    this.wN += ((f === 'north' ? 1 : 0) - this.wN) * ease;
    this.mv += ((p.flyT > 0 || Math.hypot(vx, vy) > 60 ? 1 : 0) - this.mv) * Math.min(1, dt * 7);
    this.lunge = Math.max(0, this.lunge - dt * 3.5);
    const flick = 0.92 + 0.08 * Math.sin(this.clock * 6.3),
      fr = Math.floor(this.clock * 8),
      breath = 1 + 0.025 * Math.sin(this.clock * 2.6) + this.lunge * 0.06;
    const A = this.foxA * (reduced ? 0.4 : 0.55) * flick,
      lean = Math.max(-0.14, Math.min(0.14, vx / 1100));
    const side = (v: 'rest' | 'stream', wpx: number, a: number, i: number) => {
      const im = a >= 0.01 ? this.auraTex(v, i) : null;
      if (!im) {
        this.aura[v]?.setVisible(false);
        return;
      }
      const k = (wpx * sc * breath) / im.width;
      im.setVisible(true)
        .setOrigin(0.62, 0.95)
        .setPosition(Math.round(this.lx - this.side * 14 * sc), Math.round(this.ly + 6 * sc))
        .setScale(k * this.side, k)
        .setRotation(lean)
        .setAlpha(a);
    };
    side('rest', 190, A * this.wE * (1 - this.mv), fr);
    side('stream', 215, A * this.wE * this.mv, fr + 2);
    const front = A * this.wS > 0.01 ? this.auraTex('flare', this.lunge > 0.1 ? 3 : 1 + (Math.floor(this.clock * 2.5) & 1)) : null;
    if (front) {
      const k = (165 * sc * breath) / front.height;
      front
        .setVisible(true)
        .setOrigin(0.5, 0.97)
        .setPosition(Math.round(this.lx), Math.round(this.ly + 2 * sc))
        .setScale(k)
        .setRotation(0)
        .setAlpha(A * this.wS);
    } else this.aura.flare?.setVisible(false);
    const back = A * this.wN > 0.01 ? this.auraTex('back', this.foxA < 0.6 ? 0 : 2) : null;
    if (back) {
      const k = (175 * sc * breath) / back.height;
      back
        .setVisible(true)
        .setOrigin(0.5, 0.96)
        .setPosition(Math.round(this.lx), Math.round(this.ly - 4 * sc))
        .setScale(k)
        .setRotation(lean * 0.5)
        .setAlpha(A * this.wN * 1.1);
    } else this.aura.back?.setVisible(false);
  }
  private onEvent(ev: AbilityEvent, s: GameState, reduced: boolean) {
    const { x, y } = ev,
      n = ev.n ?? 0,
      kind = ev.kind,
      hits = (n >> 8) & 63,
      p = s.player,
      od = (n & 16384) !== 0,
      R = Math.random,
      tx = ev.tx ?? x,
      ty = ev.ty ?? y;
    const foxStrike = (px: number, py: number, a: number) => {
      if (od) this.lunge = 1;
      if (od && !reduced)
        this.pop('ef_paw', px - Math.cos(a) * 40, py + MID * 0.6 - Math.sin(a) * 20, 190, 0.28, {
          rot: a,
          origin: [0.2, 0.5],
          grow: 1.25,
          blend: NORMAL,
          a: 0.85,
          depth: 11.4,
        });
    };
    switch (kind) {
      case 'ash_break': {
        this.flat('af_front', p.x, p.y + GY, 480, 0.7, { grow: 1.8 });
        this.flat('af_front', p.x, p.y + GY, 300, 0.5, { grow: 1.5, a: 0.8 });
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          this.pop('af_tail', p.x, p.y + MID, 190, 0.55, { rot: a, origin: [0.05, 0.5], grow: 1.5, blend: NORMAL, a: 0.85, depth: 10.9 });
        }
        this.pop('af_erupt', p.x, p.y + GY + 6, 200, 0.6, { origin: [0.5, 0.95], grow: 1.3 });
        break;
      }
      case 'ash_commit':
        this.pop('af_cinders', p.x, p.y + MID, 260, 0.7, { grow: 1.4 });
        break;
      case 'ash_end':
        for (let i = 0; i < 7; i++)
          this.pop('af_cinders', p.x + (R() - 0.5) * 34, p.y + MID + (R() - 0.5) * 50, 36, 0.8, {
            vy: -50 - R() * 40,
            vx: (R() - 0.5) * 40,
            a: 0.8,
            grow: 0.5,
          });
        break;
      case 'ash_shift':
        this.flat('af_front', p.x, p.y + GY, 260, 0.45, { grow: 1.6 });
        this.pop('af_core', p.x, p.y + MID, 90, 0.3, { blend: NORMAL, grow: 1.6, a: 0.9 });
        break;
      case 'ash_auto':
        if (od && hits > 0) foxStrike(tx, ty, ang(tx - x, ty - y));
        break;
      case 'ash_v_pulse':
        if (od && (n & 31) === 0) foxStrike(x, y, 0);
        break;
      case 'ren_od_start':
        if (n === 2) {
          this.pop('ef_head', p.x + 20, p.y + MID - 40, 230, 0.6, { blend: NORMAL, a: 0.9, grow: 1.3, depth: 9.55 });
          this.flat('af_front', p.x, p.y + GY, 300, 0.6, { grow: 1.8 });
        }
        break;
      case 'ren_od_end':
        if (p.form === 2)
          for (let i = 0; i < 8; i++)
            this.pop('af_cinders', p.x + (R() - 0.5) * 60, p.y + MID + (R() - 0.5) * 60, 44, 0.9, {
              vy: -60 - R() * 40,
              vx: (R() - 0.5) * 50,
              a: 0.8,
              grow: 0.5,
            });
        break;
      default:
        break;
    }
  }
  destroy() {
    for (const q of this.pops) q.im.destroy();
    this.pops = [];
    for (const im of [...Object.values(this.aura), this.core, this.gauntlet, this.ghost, this.tele, ...this.teleTails]) im?.destroy();
    this.g.destroy();
  }
}
