/** Kai combat identity, presentation: form-specific auto-attack contacts, the charge / lunge / contact / detonation visuals of the signature techniques, Primal Overdrive's spectral dragon (mantle, claws, jaws, ground sigil, trails) and Form Shift bursts. Reads sim state + events only; the art is the ImageGen set in public/art/fx/kai-o. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import type { AbilityEvent } from '../../sim/abilityEvents';
import { OverdriveDragon } from './kaiDragon';
import { SignatureFx } from './kai/signatureFx';
import { FxPool } from './fxPool';
import { KX, ensureKaiTextures } from './kai/kaiTex';
import { kaiStyle } from './kai/kaiStyle';
import { ApexIncarnation } from './kai/apexIncarnation';
import type { HandAnchor } from '../../assets/kaiAnimation';
import type { Facing } from '../../assets/kaiTiming';

const KO_FORM = ['', 'flare', 'comet', 'still'] as const;
/** Pass B: only the Overdrive claw / head flipbooks are still drawn; the rest of the kai-o set stays on disk but is no longer loaded */
export const KO_NAMES = (['flare', 'comet', 'still'] as const).flatMap(f =>
  (['claw', 'head'] as const).flatMap(k => [0, 1, 2, 3].map(i => `${f}_${k}${i}`)),
);
export const koKey = (n: string) => `ko-${n}`;
export const koUrl = (n: string) => `/art/fx/kai-o/${n}.png`;
interface Pop {
  im: Phaser.GameObjects.Image;
  t: number;
  dur: number;
  frames: string[];
  w: number;
  w1: number;
  a: number;
  vx: number;
  vy: number;
  flat: boolean;
  spin: number;
}
export interface CombatFxInput {
  dt: number;
  state: GameState;
  hero: Phaser.GameObjects.Sprite;
  hand: HandAnchor | null;
  scale: number;
  reduced: boolean;
  running: boolean;
  dead: boolean;
  crowded: boolean;
  /** the hero sprite's facing, so the dragon looks the same way Kai does */ facing?: string;
  /** the real sheet key / frame drawn (the hair layer may point the sprite at a canvas copy) */ srcKey?: string;
  srcFrame?: number | string;
}

export class KaiCombatFx {
  private pops: Pop[] = [];
  private free: Phaser.GameObjects.Image[] = [];
  private g: Phaser.GameObjects.Graphics;
  private readonly dragon: OverdriveDragon;
  private readonly sig: SignatureFx;
  private readonly pool: FxPool;
  readonly inc: ApexIncarnation;
  private last = 0;
  private clock = 0;
  private dragonA = 0;
  private lx = 0;
  private ly = 0;
  private side = 1;
  private fresh = true;
  private dashWas = false;
  private px = 0;
  private py = 0;
  constructor(private readonly scene: Phaser.Scene) {
    const blank = 'kp-blank';
    if (!scene.textures.exists(blank)) scene.textures.createCanvas(blank, 2, 2)!.refresh();
    this.g = scene.add.graphics().setDepth(11.6).setBlendMode(Phaser.BlendModes.ADD);
    this.dragon = new OverdriveDragon(scene);
    this.sig = new SignatureFx(scene);
    this.inc = new ApexIncarnation(scene);
    ensureKaiTextures(scene);
    this.pool = new FxPool(scene, 40);
  }
  private has(n: string) {
    return this.scene.textures.exists(koKey(n));
  }
  private pop(
    frames: string[],
    x: number,
    y: number,
    w: number,
    w1: number,
    dur: number,
    o: { a?: number; rot?: number; depth?: number; flat?: boolean; vx?: number; vy?: number; ox?: number; oy?: number; spin?: number } = {},
  ) {
    if (this.pops.length >= 36 || !frames.length || !this.has(frames[0])) return;
    const im = (
      this.free.pop()?.setTexture(koKey(frames[0])).setPosition(x, y).setScale(1).setVisible(true) ??
      this.scene.add.image(x, y, koKey(frames[0]))
    )
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(o.depth ?? 11.5)
      .setRotation(o.rot ?? 0)
      .setOrigin(o.ox ?? 0.5, o.oy ?? 0.5)
      .setAlpha(0);
    this.pops.push({ im, t: 0, dur, frames, w, w1, a: o.a ?? 1, vx: o.vx ?? 0, vy: o.vy ?? 0, flat: !!o.flat, spin: o.spin ?? 0 });
  }
  private fr = (f: number, kind: string, from = 0, to = 3) => {
    const out: string[] = [];
    for (let i = from; i <= to; i++) out.push(`${KO_FORM[f]}_${kind}${i}`);
    return out;
  };
  private shake(ms: number, k: number, reduced: boolean) {
    if (!reduced) this.scene.cameras.main.shake(ms, k);
  }

  private onEvent(e: AbilityEvent, o: CombatFxInput) {
    const sc = o.scale / 0.5,
      red = o.reduced,
      p = o.state.player,
      f = Math.max(1, p.form),
      od = p.odT > 0 && f !== 3; // Target C6: Stillfire's Overdrive is the body-bound incarnation (kai/apexIncarnation.ts), never the coil, its head or claw flipbooks
    const n = e.n ?? 0;
    switch (e.kind) {
      case 'kai_auto':
        if (od) this.dragon.strike(e.tx ?? e.x, e.ty ?? e.y, (n & 32) !== 0 ? 1.4 : 0.8);
        this.sig.auto(e, sc, red);
        break; // Pass B: contacts are small directional form accents (kai/signatureFx.ts)
      case 'sig_release':
        if (od) this.dragon.strike(e.tx ?? e.x, e.ty ?? e.y, 1.4);
        break;
      case 'kai_dodge': {
        // perfect dodge: a sharp time ripple from his feet and a bright catch-light on the body; the world slows (ArenaScene)
        const st = kaiStyle(p.form);
        this.pool.spawn({
          key: KX.rimM,
          x: e.x,
          y: e.y + 4,
          depth: 3.75,
          blend: 'add',
          tint: st.hot,
          life: 0.5,
          s0: 0.12,
          s1: (170 * sc) / 124,
          a0: 0.95,
          a1: 0,
        });
        this.pool.spawn({
          key: KX.rimS,
          x: e.x,
          y: e.y + 4,
          depth: 3.75,
          blend: 'add',
          tint: st.core,
          life: 0.35,
          s0: 0.2,
          s1: (90 * sc) / 60,
          a0: 0.9,
          a1: 0,
          delay: 0.05,
        });
        this.pool.spawn({
          key: KX.glow,
          x: e.x,
          y: e.y - 34 * sc,
          depth: 11.7,
          blend: 'add',
          tint: st.core,
          life: 0.3,
          s0: 0.6,
          s1: 1.4 * sc,
          sy: 1.4,
          a0: 0.85,
          a1: 0,
        });
        break;
      }
      case 'kai_counter': {
        // the counter lands: a heavy pressure crest and burst at the target
        const st = kaiStyle(n & 3),
          tx = e.tx ?? e.x,
          ty = (e.ty ?? e.y) - 16 * sc,
          a = Math.atan2(ty - e.y, tx - e.x);
        this.pool.spawn({
          key: KX.glow,
          x: tx,
          y: ty,
          depth: 11.7,
          blend: 'add',
          tint: st.core,
          life: 0.18,
          s0: 0.5,
          s1: 1.5 * sc,
          a0: 1,
          a1: 0,
        });
        this.pool.spawn({
          key: KX.shock,
          x: tx,
          y: ty,
          depth: 11.7,
          blend: 'add',
          tint: st.hot,
          rot: a,
          life: 0.26,
          s0: 0.1,
          s1: 0.5 * sc,
          sy: 2.4,
          a0: 1,
          a1: 0,
        });
        this.pool.spawn({
          key: KX.rimM,
          x: tx,
          y: ty + 16 * sc,
          depth: 3.8,
          blend: 'add',
          tint: st.mid,
          life: 0.4,
          s0: 0.15,
          s1: (120 * sc) / 124,
          a0: 0.9,
          a1: 0,
        });
        this.shake(140, 0.004, red);
        break;
      }
      case 'sig_hit':
        if (od && !red) {
          const ff = (n >> 3) & 3 || f;
          this.pop(this.fr(ff, 'claw', 0, 3), e.x, e.y, 136 * sc, 204 * sc, 0.4, { rot: -0.6, a: 0.8 });
        }
        break;
      case 'od_start': {
        if (f === 3) {
          this.shake(320, 0.006, red);
          break;
        } // C6: the incarnation's own contraction, unfold and ripple
        // Pass B: the dragon wakes around Kai: a smooth rim burst and a body glow in the form's palette (the flat pixel sigil and starburst ring are gone)
        const st = kaiStyle(f);
        this.pool.spawn({
          key: KX.rimL,
          x: e.x,
          y: e.y + 6,
          depth: 3.7,
          blend: 'add',
          tint: st.hot,
          life: 0.6,
          s0: 0.15,
          s1: (230 * sc) / 250,
          a0: 0.7,
          a1: 0,
        });
        this.pool.spawn({
          key: KX.rimM,
          x: e.x,
          y: e.y + 6,
          depth: 3.7,
          blend: 'add',
          tint: st.mid,
          life: 0.8,
          s0: 0.2,
          s1: (150 * sc) / 124,
          a0: 0.5,
          a1: 0,
          delay: 0.08,
        });
        this.pool.spawn({
          key: KX.glow,
          x: e.x,
          y: e.y - 36 * sc,
          depth: 9.6,
          blend: 'add',
          tint: st.hot,
          life: 0.5,
          s0: 0.5,
          s1: 1.6 * sc,
          sy: 1.3,
          a0: 0.75,
          a1: 0,
        });
        this.shake(320, 0.006, red);
        if (f !== 3) {
          this.dragonA = Math.max(this.dragonA, 0.05);
          this.dragon.strike(e.x + 40 * sc, e.y - 40 * sc, 1.2);
        }
        break;
      }
      // P03: flight launch, wake and landing are drawn by the shared FlightFx layer (flightFx.ts)
      case 'od_end':
        this.pool.spawn({
          key: KX.rimM,
          x: e.x,
          y: e.y + 6,
          depth: 3.7,
          blend: 'add',
          tint: kaiStyle(f).mid,
          life: 0.45,
          s0: (120 * sc) / 124,
          s1: 0.2,
          a0: 0.3,
          a1: 0,
        });
        break;
      case 'form_shift':
        this.shake(160, 0.003, red);
        break; // Pass B: the burst is the shared reveal layer's (revealFx), one layer per beat
      case 'beam_fire':
      case 'comet_fire':
      case 'rift_fire':
      case 'dragon_launch': {
        if (!od) break;
        const c = o.state.cast,
          a = c ? Math.atan2(c.dirY, c.dirX) : 0,
          h = o.hand?.m ?? e;
        this.pop(this.fr(f, 'head', 0, 3), h.x, h.y, 150 * sc, 260 * sc, 0.5, { rot: a, ox: 0.15, a: 0.95 });
        break;
      }
      case 'sphere_burst':
      case 'meteor_beat':
      case 'flare_pillar':
      case 'crucible_final':
      case 'form3_dash':
        if (od && !red) this.pop(this.fr(f, 'claw', 0, 3), e.x, e.y, 120 * sc, 220 * sc, 0.4, { rot: -0.5, a: 0.9 });
        break;
      default:
        break;
    }
  }
  update(o: CombatFxInput) {
    const dt = o.running ? o.dt : 0,
      s = o.state,
      p = s.player,
      f = Math.max(1, p.form),
      sc = o.scale / 0.5,
      h = o.hero;
    this.clock += dt;
    this.g.clear();
    for (const e of s.abilityEvents)
      if (e.id > this.last) {
        this.last = e.id;
        if (!o.dead) {
          this.onEvent(e, o);
          if (e.kind.startsWith('sig_')) this.sig.onEvent(e, s, sc, o.reduced);
        }
      }
    // transient pops (flipbooks)
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const q = this.pops[i];
      q.t += dt;
      const u = q.t / q.dur;
      if (u >= 1) {
        q.im.setVisible(false);
        this.free.push(q.im);
        this.pops.splice(i, 1);
        continue;
      }
      const key = koKey(q.frames[Math.min(q.frames.length - 1, Math.floor(u * q.frames.length))]);
      if (q.im.texture.key !== key && this.scene.textures.exists(key)) q.im.setTexture(key);
      const w = q.w + (q.w1 - q.w) * (1 - (1 - u) ** 2),
        k = w / q.im.width;
      q.im.setScale(k, q.flat ? k : k).setAlpha(q.a * (u < 0.1 ? u / 0.1 : 1 - ((u - 0.1) / 0.9) ** 1.5));
      if (q.spin) q.im.rotation += q.spin * dt;
      q.im.x += q.vx * dt;
      q.im.y += q.vy * dt;
    }
    const active = !o.dead && p.form > 0 && s.hero === 'kai';
    // ---- Skybreaker: propulsion plume under the lifted body
    /* P03: the flight jet moved to FlightFx (it was placed from the old p.air lift and duplicated the shared wake) */
    const c = s.cast;
    this.sig.update(dt, s, o.hand?.m ?? null, h.x, h.y, sc, o.reduced, active);
    // ---- Primal Overdrive: the spectral dragon coils around Kai, follows with lag, leans into movement
    const od = active && p.odT > 0 && p.form !== 3,
      want = od ? (p.odT < 1.2 ? 0.9 * (p.odT / 1.2) : 0.9) : 0;
    this.dragonA += (want - this.dragonA) * Math.min(1, dt * 5);
    if (this.fresh) {
      this.lx = h.x;
      this.ly = h.y;
      this.px = h.x;
      this.py = h.y;
      this.fresh = false;
    }
    const vx = dt > 0 ? (h.x - this.px) / dt : 0,
      vy = dt > 0 ? (h.y - this.py) / dt : 0;
    this.px = h.x;
    this.py = h.y;
    this.lx += (h.x - this.lx) * Math.min(1, dt * 11);
    this.ly += (h.y - this.ly) * Math.min(1, dt * 11);
    if (Math.abs(vx) > 40) this.side += ((vx > 0 ? 1 : -1) - this.side) * Math.min(1, dt * 7);
    else if (c?.kind === 'signature' || s.hx.strike) this.side += ((s.aim.x >= 0 ? 1 : -1) - this.side) * Math.min(1, dt * 3);
    const dm =
      o.facing === 'east'
        ? { x: 1, y: 0 }
        : o.facing === 'west'
          ? { x: -1, y: 0 }
          : o.facing === 'north'
            ? { x: 0, y: -1 }
            : o.facing === 'south'
              ? { x: 0, y: 1 }
              : s.aim.x || s.aim.y
                ? s.aim
                : { x: 1, y: 0 };
    this.dragon.update({
      dt,
      clock: this.clock,
      x: h.x,
      y: h.y,
      sc,
      form: f as 1 | 2 | 3,
      amount: this.dragonA / 0.9,
      vx,
      vy,
      aimX: dm.x,
      aimY: dm.y,
      fly: p.flyT > 0,
      dash: p.dashRemaining > 0,
      reduced: o.reduced,
      crowded: o.crowded,
    });
    if (this.dragonA > 0.02) {
      if (p.dashRemaining > 0 && !this.dashWas && !o.reduced)
        this.pop(this.fr(f, 'head', 0, 3), h.x, h.y - 30 * sc, 120 * sc, 220 * sc, 0.35, {
          rot: Math.atan2(p.dashDy, p.dashDx),
          ox: 0.2,
          a: 0.8,
        });
    }
    this.dashWas = p.dashRemaining > 0;
    this.pool.update(dt);
    this.inc.update({
      dt: o.dt,
      s,
      hero: h,
      srcKey: o.srcKey ?? h.texture.key,
      srcFrame: o.srcFrame ?? h.frame.name,
      facing: (o.facing ?? 'south') as Facing,
      hand: o.hand,
      reduced: o.reduced,
      dead: o.dead,
      running: o.running,
    });
  }
  destroy() {
    for (const q of this.pops) q.im.destroy();
    for (const im of this.free) im.destroy();
    this.g.destroy();
    this.dragon.destroy();
    this.sig.destroy();
    this.pool.destroy();
    this.inc.destroy();
  }
}
