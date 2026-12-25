/** A unit on the duel table: its own card, alive. The figure breathes, stands out over the frame and turns with the pointer; the scene moves the whole card. It only draws. */
import Phaser from 'phaser';
import { ASSET_BASE } from '../../app/assetBase';
import { viewerLooks } from '../../bonds/cosmetic';
import { ART } from '../content/artList';
import { CARD } from '../content/cards';
import FITS from '../content/living.json';
import type { CardDef, Side } from '../core/types';
import { CARD_SHADER, QUAD } from './cardShader';
import { ALLEGIANCE_TINT, BOSSES, KITS } from './kits';
import { CARD_H, CARD_W, TEAM, cardAt } from './layout';

type Vec4 = [number, number, number, number];
const FIT = FITS as unknown as Record<string, [number, number, number]>;
export const LIVING = Object.keys(FIT);
const rgb = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

/** This device's chosen companion bodies, read once per duel. Viewer-local: the card, its rules and what the opponent sees are unchanged. */
let looks: Record<string, number> | null = null;
export const resetLooks = () => {
  looks = null;
};
const GROWS = ['dragon', 'fox', 'phoenix', 'guardian', 'orvath'];
/** the painting a card stands on the table with */
export function pictureOf(def: string): string {
  const c = CARD[def],
    id = c.base ?? def,
    a = c.actor;
  if (a?.kind !== 'familiar') return id;
  looks ??= viewerLooks(GROWS);
  const grown = `${id}_s${looks[a.art] ?? 1}`;
  return FIT[grown] ? grown : id;
}
export type FrameKind = 'unit' | 'epic' | 'champion' | 'awakened';
export const frameKind = (c: CardDef): FrameKind =>
  c.kind === 'form' || c.kind === 'overdrive'
    ? 'awakened'
    : c.kind === 'champion'
      ? 'champion'
      : c.rarity === 'epic' || c.rarity === 'rare'
        ? 'epic'
        : 'unit';
const frameKey = (c: CardDef, side: Side) => `lg-uf-${frameKind(c)}${side ? '_foe' : ''}`;
/** [texture key, url] of everything a card needs to stand on a side */
export function cardImages(def: string, side: Side): [string, string][] {
  const p = pictureOf(def),
    c = CARD[def],
    out: [string, string][] = [
      [frameKey(c, side), `${ASSET_BASE}art/legends/living/uf_${frameKind(c)}${side ? '_foe' : ''}.webp`],
      [`lg-back-${side}`, `${ASSET_BASE}art/legends/b53/${side ? 'back_foe' : 'back_you'}.webp`],
    ];
  if (FIT[p] || ART.has(p)) out.push([`lg-card-${p}`, `${ASSET_BASE}art/legends/cards/${p}.webp`]);
  if (FIT[p]) out.push([`lg-liv-${p}`, `${ASSET_BASE}art/legends/living/${p}.webp`]);
  return out;
}

/** One drawn card (or only its figure): plain numbers the scene can tween. */
export class CardQuad {
  x = 0;
  y = 0;
  size = 1;
  angle = 0;
  yaw = 0;
  pitch = 0;
  alpha = 1;
  gone = 0;
  dim = 0;
  /** the figure steps out of the frame: its size and offset */ pop = 1;
  popX = 0;
  popY = 0;
  /** 1 or 0: draw the card, draw the figure */ frame = 1;
  figure = 1;
  glow: Vec4 = [1, 1, 1, 0];
  flat: Vec4 = [1, 1, 1, 0];
  aura: Vec4;
  shell: Vec4 = [0, 0, 0, 0];
  marks: Vec4 = [0, 0, 0, 0];
  life = 1;
  clock = 0;
  shine = -400;
  readonly body: Phaser.GameObjects.Shader | Phaser.GameObjects.Image;
  private readonly rim: Phaser.GameObjects.Image | null = null;
  constructor(
    readonly scene: Phaser.Scene,
    readonly def: string,
    readonly side: Side,
    readonly scale: number,
    seed: number,
  ) {
    const c = CARD[def],
      p = pictureOf(def),
      t = scene.textures,
      art = t.exists(`lg-card-${p}`) ? `lg-card-${p}` : 'lg-blank',
      living = !!FIT[p] && art !== 'lg-blank' && t.exists(`lg-liv-${p}`),
      fit = FIT[p] ?? [170, 0, 0],
      tint = rgb(ALLEGIANCE_TINT[c.allegiance]),
      team = rgb(TEAM[side]),
      key = (k: string) => (t.exists(k) ? k : 'lg-blank');
    const stage = c.kind === 'overdrive' ? 3 : c.kind === 'form' ? Math.min(3, c.stage ?? 1) : 0;
    this.aura = [
      ...(BOSSES[def] ? rgb(BOSSES[def].tint) : KITS[def] ? rgb(KITS[def].tint) : tint),
      stage ? 0.75 + 0.15 * stage : c.kind === 'champion' ? 0.4 : BOSSES[def] ? 0.55 : 0.14,
    ];
    if (!(scene.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) {
      this.body = scene.add.image(0, 0, art);
      this.rim = scene.add.image(0, 0, key(frameKey(c, side)));
      return;
    }
    this.body = scene.add
      .shader(
        {
          name: 'lg-living-card',
          fragmentSource: CARD_SHADER,
          setupUniforms: (u: (n: string, v: unknown) => void) => {
            u('uArt', 0);
            u('uLiv', 1);
            u('uFrame', 2);
            u('uBack', 3);
            u('uHas', living ? 1 : 0);
            u('uFit', fit);
            u('uSeed', seed);
            u('uTeam', team);
            u('uT', this.clock / 1000);
            u('uLife', this.life);
            u('uTurn', [this.yaw, this.pitch]);
            u('uShow', [this.frame, this.figure]);
            u('uPop', [this.pop, this.popX, this.popY]);
            u('uGlow', this.glow);
            u('uFlat', this.flat);
            u('uAura', this.aura);
            u('uShell', this.shell);
            u('uMarks', this.marks);
            u('uGone', this.gone);
            u('uDim', this.dim);
            u('uAlpha', this.alpha);
            u('uShine', this.shine);
          },
        } as unknown as Phaser.Types.GameObjects.Shader.ShaderQuadConfig,
        0,
        0,
        QUAD.w,
        QUAD.h,
        [art, living ? `lg-liv-${p}` : 'lg-blank', key(frameKey(c, side)), key(`lg-back-${side}`)],
      )
      .setOrigin(0.5, QUAD.cy / QUAD.h);
  }
  get active() {
    return this.body.active;
  }
  /** writes the numbers to the drawn object */
  draw() {
    const s = this.size * this.scale,
      b = this.body;
    if (!b.active) return;
    b.setPosition(this.x, this.y)
      .setAngle(this.angle)
      .setVisible(this.alpha > 0.004 && this.gone < 1 && s > 0.01);
    if (!this.rim) {
      b.setScale(s);
      return;
    }
    const a = this.alpha * (1 - this.gone);
    (b as Phaser.GameObjects.Image).setDisplaySize(CARD_W * s * 0.92, CARD_H * s * 0.92).setAlpha(a);
    this.rim
      .setPosition(this.x, this.y)
      .setAngle(this.angle)
      .setDisplaySize(199.5 * s, 204.8 * s)
      .setAlpha(a);
  }
  depth(d: number) {
    this.body.setDepth(d);
    this.rim?.setDepth(d + 0.01);
    return this;
  }
  destroy() {
    this.body.destroy();
    this.rim?.destroy();
  }
}

export class LivingCard extends CardQuad {
  home: { x: number; y: number; scale: number };
  readonly hero: boolean;
  readonly familiar: boolean;
  readonly ranged: boolean;
  /** the scene is moving it: no idle drift, no pointer tilt */ busy = false;
  dead = false;
  exhausted = false;
  barrier = false;
  ward = false;
  guard = 0;
  brand = 0;
  trace = 0;
  oath = 0;
  weight = 0;
  /** 0..1 height above the table */ lift = 0;
  private readonly shadow: Phaser.GameObjects.Image;
  private tiltX = 0;
  private tiltY = 0;
  private near = 0;
  constructor(
    scene: Phaser.Scene,
    readonly iid: number,
    readonly card: string,
    side: Side,
    readonly slot: number,
  ) {
    super(scene, card, side, cardAt(side, slot).scale, (iid * 7.31) % 50);
    const a = CARD[card].actor!;
    this.hero = a.kind === 'hero';
    this.familiar = a.kind === 'familiar';
    this.ranged = a.kind === 'hero' ? !!KITS[card]?.ranged : !!(a as { ranged?: boolean }).ranged;
    this.home = cardAt(side, slot);
    this.x = this.home.x;
    this.y = this.home.y;
    this.clock = (iid % 17) * 700;
    this.shadow = scene.add.image(this.x, this.y, 'lg-glow').setTint(0);
    this.raise(false);
    this.draw();
  }
  /** the middle of the figure, where blows land and effects gather */
  get chest() {
    return { x: this.x, y: this.y - 14 * this.home.scale * this.size };
  }
  /** the table under the card's lower edge */
  get foot() {
    return { x: this.x, y: this.y + 62 * this.home.scale };
  }
  hit(level: number, colour = 0xffffff) {
    this.glow = [...rgb(colour), Math.max(this.glow[3], Math.min(1, level))];
  }
  raise(on: boolean) {
    const d = (on ? 60 : this.side === 0 ? 30 : 12) + this.x / 5000;
    this.shadow.setDepth(on ? 11 : d - 2);
    this.depth(d);
  }
  /** back to rest at once: every pose and place */
  settle() {
    Object.assign(this, {
      x: this.home.x,
      y: this.home.y,
      size: 1,
      angle: 0,
      yaw: 0,
      pitch: 0,
      alpha: 1,
      gone: 0,
      pop: 1,
      popX: 0,
      popY: 0,
      frame: 1,
      figure: 1,
      lift: 0,
      busy: false,
      dead: false,
    });
    this.raise(false);
  }
  update(dt: number, still: boolean, point: { x: number; y: number } | null) {
    if (!this.active) return;
    this.clock += dt;
    this.life = still ? 0 : 1;
    const k = 1 - Math.exp(-dt / 90),
      ease = (from: number, to: number) => from + (to - from) * k;
    const dx = point ? (point.x - this.home.x) / (70 * this.home.scale) : 9,
      dy = point ? (point.y - this.home.y) / (92 * this.home.scale) : 9,
      over = !this.busy && !still && Math.abs(dx) < 1 && Math.abs(dy) < 1;
    this.near = ease(this.near, over ? 1 : 0);
    this.tiltX = ease(this.tiltX, over ? dx * 0.34 : 0);
    this.tiltY = ease(this.tiltY, over ? dy * 0.24 : 0);
    const tired = this.exhausted && !this.busy && !this.dead;
    this.dim = ease(this.dim, tired ? 0.62 : 0);
    this.shell = [
      ease(this.shell[0], this.barrier ? 1 : 0),
      ease(this.shell[1], this.ward ? 1 : 0),
      this.guard > 0 ? (this.side === 0 ? 1 : -1) : 0,
      0,
    ];
    this.marks = [this.brand, this.trace, this.oath, this.weight];
    if (this.glow[3] > 0) this.glow = [this.glow[0], this.glow[1], this.glow[2], Math.max(0, this.glow[3] - dt / 260)];
    const sweep = (this.clock % 7000) / 1500;
    this.shine = still ? -400 : over ? this.tiltX * 260 : sweep < 1 ? -170 + 340 * sweep : -400;
    const rest = !this.busy && !this.dead,
      t = this.clock / 1000,
      yaw = this.yaw,
      pitch = this.pitch,
      y = this.y,
      size = this.size;
    if (rest) {
      this.yaw += this.tiltX + (still ? 0 : Math.sin(t * 0.8) * 0.045);
      this.pitch += this.tiltY + (tired ? -0.3 : 0);
      this.y += still ? 0 : Math.sin(t * 1.15) * 1.6 - this.near * 3;
      this.size *= 1 + this.near * 0.045 - (tired ? 0.03 : 0);
    }
    this.draw();
    const up = this.lift + this.near * 0.2,
      s = this.home.scale;
    this.shadow
      .setPosition(this.x + 10 * up * s, this.y + (16 + 34 * up) * s)
      .setDisplaySize((210 + 50 * up) * s * this.size, (250 + 30 * up) * s * this.size)
      .setAlpha(this.frame * this.alpha * (1 - this.gone) * (0.85 - 0.35 * Math.min(1, up)))
      .setVisible(this.body.visible);
    Object.assign(this, { yaw, pitch, y, size });
  }
  destroy() {
    super.destroy();
    this.shadow.destroy();
  }
}
