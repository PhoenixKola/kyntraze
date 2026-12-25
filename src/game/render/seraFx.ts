/** B34 Sora, Eventide Seraph presentation. Pure projection of sim state (the reveal cinema, transformation and Overdrive events, flight); the Seraph's moves, feathers and Star Traces are Target Pass E's SoraVfx in te/. It never decides anything. Art: ImageGen sheets cut by art/b34/process.py (ph_* = the Eventide Phoenix family, sf_* = celestial effect sprites, sm_* = mantle pieces).
 *  Every effect is gated on what the simulation reports (hits, miss, block), so a miss never plays an impact. Reduced Effects drops shake, hit-stop, drifting feathers and the phoenix's secondary layers; gameplay geometry (telegraphs, node rings, lanes) stays. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import type { AbilityEvent } from '../../sim/abilityEvents';
import { KAI_GROUND_DY } from '../../assets/kaiAnimation';
import { ImpactDirector } from './impactDirector';

const MANTLE_FEATHERS = ['mf_1', 'mf_2', 'mf_3', 'mf_4', 'mf_5', 'mf_6'] as const;
export const SERA_FX = [
  'ph_head',
  'ph_chest',
  'ph_wingup',
  'ph_wingback',
  'ph_tail',
  'ph_front',
  'sf_feather',
  'sf_lance',
  'sf_node',
  'sf_spear',
  'sf_diagram',
  'sf_trace',
  'sf_burst',
  'sf_star',
  'sf_nova',
  'sm_halo',
  'sm_feather',
  ...MANTLE_FEATHERS,
] as const;
export const seraKey = (n: string) => `b34-${n}`;
export const seraUrl = (n: string) => (n.startsWith('mf_') ? `/art/b35/${n}.webp` : `/art/b34/${n}.webp`);
const GY = KAI_GROUND_DY,
  MID = GY - 34,
  ADD = Phaser.BlendModes.ADD,
  NORMAL = Phaser.BlendModes.NORMAL;
const ang = (dx: number, dy: number) => Math.atan2(dy, dx);
const PEARL = 0xfff1e0,
  VIOLET = 0x8a5cc0;
interface Pop {
  im: Phaser.GameObjects.Image;
  t: number;
  delay: number;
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
  delay?: number;
}
const MAX_POPS = 130;
type Slot =
  | 'phTail'
  | 'phChest'
  | 'phHead'
  | 'phWingA'
  | 'phWingB'
  | 'phWing2A'
  | 'phWing2B'
  | 'halo'
  | 'orb'
  | 'orbit0'
  | 'orbit1'
  | 'orbit2'
  | 'proj'
  | 'front'
  | 'diagram';

export class SeraFx {
  private pops: Pop[] = [];
  private readonly g: Phaser.GameObjects.Graphics;
  private lastEvent = 0;
  private readonly director = new ImpactDirector();
  private shake = 0;
  private clock = 0;
  private readonly slots: Partial<Record<Slot, Phaser.GameObjects.Image>> = {};
  private readonly bolts: Phaser.GameObjects.Image[] = [];
  private readonly boltHits = new Map<number, number>();
  private starT = 0;
  private trailT = 0;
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
    return this.scene.textures.exists(seraKey(n));
  }
  private pop(n: string, x: number, y: number, w: number, dur: number, o: PopOpt = {}) {
    if (!this.has(n) || this.pops.length >= MAX_POPS) return null;
    const im = this.scene.add
      .image(x, y, seraKey(n))
      .setDepth(o.depth ?? 11.5)
      .setBlendMode(o.blend ?? ADD)
      .setAlpha(0)
      .setRotation(o.rot ?? 0);
    if (o.origin) im.setOrigin(...o.origin);
    if (o.flip) im.setFlipX(true);
    this.pops.push({
      im,
      t: 0,
      delay: o.delay ?? 0,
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
    let im = this.slots[slot];
    if (!im && this.has(n)) {
      im = this.scene.add.image(0, 0, seraKey(n)).setBlendMode(blend);
      this.slots[slot] = im;
    }
    return im;
  }
  private place(
    im: Phaser.GameObjects.Image | undefined,
    x: number,
    y: number,
    w: number,
    a: number,
    depth: number,
    o: { flip?: number; rot?: number; ox?: number; oy?: number } = {},
  ) {
    if (!im) return;
    const fl = (o.flip ?? 1) < 0,
      ox = o.ox ?? 0.5;
    im.setVisible(a > 0.01)
      .setPosition(x, y)
      .setDepth(depth)
      .setOrigin(fl ? 1 - ox : ox, o.oy ?? 0.5)
      .setDisplaySize(w, w * (im.height / im.width))
      .setFlipX(fl)
      .setAlpha(a)
      .setRotation(fl ? -(o.rot ?? 0) : (o.rot ?? 0)); // a mirrored sprite mirrors its anchor and tilt too, or its far half falls outside the frame
  }
  private star(x: number, y: number, r: number, a: number, color = PEARL) {
    this.g.lineStyle(1.4, color, a).beginPath();
    this.g.moveTo(x - r, y);
    this.g.lineTo(x + r, y);
    this.g.moveTo(x, y - r * 1.3);
    this.g.lineTo(x, y + r * 1.3);
    this.g.strokePath();
    this.g.fillStyle(color, a).fillCircle(x, y, r * 0.3);
  }

  update(dt: number, s: GameState, reduced: boolean, crowded: boolean, _facing: string, lift: number) {
    this.g.clear();
    const run = s.phase === 'running';
    this.director.tick(run ? dt : 0);
    this.clock += run ? dt : 0;
    const p = s.player,
      sera = s.hero === 'sora' && p.form === 2,
      R = Math.random,
      lite = reduced || crowded,
      cin = s.cinema,
      ly = p.y + lift;
    if (this.events)
      for (const ev of s.abilityEvents)
        if (ev.id > this.lastEvent) {
          this.lastEvent = ev.id;
          this.onEvent(ev, s, reduced);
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
    if (s.hero !== 'sora' || (!sera && cin?.to !== 2)) {
      this.hideLive();
      this.boltHits.clear();
      return;
    }
    // ---- the reveal: stars gather into a broken constellation, a Phoenix shadow opens behind Sora before the break
    if (cin && cin.to === 2) {
      const u = Math.min(1, cin.t / cin.breakAt);
      this.starT += dt;
      if (cin.t < cin.breakAt && this.starT > 0.1) {
        this.starT = 0;
        const a = R() * Math.PI * 2,
          r = 70 + R() * 90;
        this.pop('sf_star', p.x + Math.cos(a) * r, p.y + MID + Math.sin(a) * r * 0.7, 26 + R() * 18, 0.9, {
          fade: 'inout',
          depth: 9.4,
          a: 0.9,
          grow: 0.7,
        });
      }
      const f = this.img('front', 'ph_front');
      this.place(
        f,
        p.x,
        p.y + MID - 30,
        120 + 320 * u,
        cin.t < cin.breakAt ? 0.55 * u : Math.max(0, 0.55 * (1 - (cin.t - cin.breakAt) / 0.5)),
        9.3,
      );
      this.hidePresence();
      return;
    }
    if (!run) {
      this.hidePresence();
      return;
    }
    // ---- presence: mantle panels, a floating halo fragment, two or three orbiting feathers, a faint dusk ring on the ground
    const bx = p.x,
      by = ly + MID;
    if (p.flyT <= 0) {
      const hx = bx + 1,
        hy = by - 56 + Math.sin(this.clock * 2.1) * 2,
        tw = 0.8 + 0.2 * Math.sin(this.clock * 3);
      this.g.lineStyle(2.4, VIOLET, 0.55).strokeEllipse(hx, hy, 30, 9);
      this.g.lineStyle(1.3, PEARL, 0.95).strokeEllipse(hx, hy, 30, 9);
      this.star(hx, hy - 4.5, 3.2 * tw, 0.95);
      this.star(hx - 15, hy, 2 * tw, 0.8);
      this.star(hx + 15, hy, 2 * tw, 0.8);
    } // a clean closed halo above the crest
    this.g.lineStyle(1.5, VIOLET, 0.25 + 0.08 * Math.sin(this.clock * 3)).strokeEllipse(p.x, p.y + GY + 2, 62, 20);
    if (!lite && p.odT > 0 && p.hp > 0) {
      this.starT += dt;
      if (this.starT > 0.1) {
        this.starT = 0;
        this.pop('sf_star', p.x + (R() - 0.5) * 150, ly + MID - 20 + (R() - 0.5) * 110, 16 + R() * 14, 0.7, {
          a: 0.9,
          grow: 0.4,
          vy: -12,
          depth: 11.6,
        });
      }
    } // the Phoenix is dusted with constellation sparks
    // ---- flight: drifting pearl feathers under the boots
    if (p.dashRemaining > 0 && !reduced) {
      const sp = Math.hypot(p.vx, p.vy);
      this.trailT += dt;
      if (sp > 40 && this.trailT > 0.045) {
        this.trailT = 0;
        const a = Math.atan2(p.vy, p.vx);
        this.pop('sf_lance', p.x - Math.cos(a) * 14, ly + MID - Math.sin(a) * 14, 120, 0.3, {
          rot: a,
          origin: [1, 0.5],
          a: 0.65,
          grow: 1.1,
          depth: 9.2,
        });
      }
    } // a pearl streak and shed feathers follow the glide and the dash
  }
  private hidePresence() {
    for (const k of ['halo', 'orbit0', 'orbit1', 'orbit2', 'orb', 'proj', 'diagram'] as Slot[]) this.slots[k]?.setVisible(false);
    for (const b of this.bolts) b.setVisible(false);
    this.hidePhoenix();
  }
  private hidePhoenix() {
    for (const k of ['phTail', 'phChest', 'phHead', 'phWingA', 'phWingB', 'phWing2A', 'phWing2B'] as Slot[])
      this.slots[k]?.setVisible(false);
  }
  private hideLive() {
    this.hidePresence();
    this.slots.front?.setVisible(false);
  }
  private phoenixStrike(px: number, py: number, a: number, od: boolean, reduced: boolean) {
    if (od && !reduced)
      this.pop('ph_wingback', px - Math.cos(a) * 30, py + MID * 0.6 - Math.sin(a) * 15, 150, 0.3, {
        rot: a,
        origin: [0.1, 0.5],
        grow: 1.25,
        blend: NORMAL,
        a: 0.8,
        depth: 11.4,
      });
  }
  private onEvent(ev: AbilityEvent, s: GameState, reduced: boolean) {
    const { x, y } = ev,
      n = ev.n ?? 0,
      kind = ev.kind,
      p = s.player,
      od = (n & 16384) !== 0,
      R = Math.random,
      tx = ev.tx ?? x,
      ty = ev.ty ?? y;
    switch (kind) {
      case 'sera_break': {
        this.flat('sf_nova', p.x, p.y + GY, 380, 0.6, { grow: 1.6, a: 0.6 });
        this.flat('sf_nova', p.x, p.y + GY, 240, 0.45, { grow: 1.4, a: 0.55 });
        this.pop('ph_front', p.x, p.y + MID - 40, 360, 0.9, { blend: NORMAL, grow: 1.4, a: 0.7, depth: 5.9 });
        this.pop('sf_burst', p.x, p.y + MID, 150, 0.35, { grow: 1.3, a: 0.6, depth: 9.5 });
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          this.pop('sm_feather', p.x, p.y + MID, 40, 0.8, {
            rot: a,
            vx: Math.cos(a) * 170,
            vy: Math.sin(a) * 120,
            grow: 0.8,
            a: 0.9,
            depth: 10.8,
          });
        }
        break;
      }
      case 'sera_commit':
        this.pop('sf_star', p.x, p.y + MID, 140, 0.4, { grow: 1.3, a: 0.65, depth: 9.5 });
        break; // P03: the phoenix spreads behind Sora and the light stays smaller than the body, so the Seraph is seen as it arrives
      case 'sera_end':
        for (let i = 0; i < 8; i++)
          this.pop('sm_feather', p.x + (R() - 0.5) * 34, p.y + MID + (R() - 0.5) * 50, 20, 1.0, {
            vy: -40 - R() * 30,
            vx: (R() - 0.5) * 40,
            a: 0.8,
            grow: 0.6,
            rot: R() * 6,
            spin: 2,
          });
        break;
      case 'sera_shift':
        this.flat('sf_nova', p.x, p.y + GY, 260, 0.45, { grow: 1.6 });
        this.pop('sf_star', p.x, p.y + MID, 90, 0.3, { grow: 1.6, a: 0.9 });
        break;
      case 'sera_auto':
        this.phoenixStrike(x, y, ang(tx - x, ty - y), od, reduced);
        break; // the Overdrive phoenix flourish only; the feathers are Target Pass E's SoraVfx
      case 'sora_od_start':
        if (n === 2) {
          this.flat('sf_nova', p.x, p.y + GY, 220, 0.6, { grow: 1.6 });
        }
        break;
      case 'sora_od_end':
        if (p.form === 2)
          for (let i = 0; i < 8; i++)
            this.pop('sm_feather', p.x + (R() - 0.5) * 60, p.y + MID + (R() - 0.5) * 60, 22, 1.0, {
              vy: -50 - R() * 30,
              vx: (R() - 0.5) * 50,
              a: 0.8,
              grow: 0.6,
              rot: R() * 6,
              spin: 2,
            });
        break;
      default:
        break;
    }
  }
  destroy() {
    for (const q of this.pops) q.im.destroy();
    this.pops = [];
    for (const im of Object.values(this.slots)) im?.destroy();
    for (const b of this.bolts) b?.destroy();
    this.g.destroy();
  }
}
