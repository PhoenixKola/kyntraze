/** Celestial Familiars (view): draws every fighter's companion from the simulation's `fam` state alone (solo, local co-op slot 2, and the online
 * partner's snapshot view), so each player sees every beast. Body = ImageGen pose sheet (idle 0-3, move 4-7, windup 8, strike 9, recover 10, hit 11);
 * the Overdrive fusion, the re-forming, strike streaks, impacts and the hero-beast link are layered on top with the effect sprites. */
import { grayKey } from './vexTint';
import { kaiStyle } from './kai/kaiStyle';
import Phaser from 'phaser';
import type { Familiar, GameState } from '../../sim/GameState';
import { FAMILIARS, FAM_FORMS, FAM_MERGE, FAM_REFORM, FAM_SPAWN, famForm, famPalette, type FamiliarDef } from '../../content/familiars';
import type { HeroId } from '../../content/heroes';
import { vfxKey } from './fxPool';
import { activeRegistry } from '../../characters/resolve';
import { bodyKey, bodyManifest } from '../../bonds/assets';
import { bondOfHero, type BondStage } from '../../bonds/model';
import { lookOf } from '../../bonds/runtime';

export const FAM_KINDS = ['shot', 'burst', 'sigil'] as const;
export const FAM_FUSE_KINDS = ['wrap', 'crest', 'flare'] as const;
export const famFuseKey = (id: string, kind: string) => `fam-fuse-${id}-${kind}`;
export const famBodyKey = (id: string, form: number) => `fam-body-${id}-f${form}`;
export const famFxKey = (id: string, form: number, kind: string) => `fam-fx-${id}-f${form}-${kind}`;
/** the canonical companion id of a hero, from the active registry (so a hero registered later needs no entry here) */
export const FAM_HERO_ID = new Proxy({} as Record<HeroId, string>, { get: (_t, k) => activeRegistry().get(String(k))?.companion.id });
export { FAM_FORMS };
export const FAM_MANIFEST_KEY = 'fam-manifest',
  FAM_MANIFEST_URL = '/art/fam/manifest.json';
/** displayed width (px) of one 256 px frame */
const SIZE: Record<string, number> = { dragon: 112, fox: 108, phoenix: 138, guardian: 112, orvath: 142 };
/** a mature sheet fills more of its frame than the chibi Stage I sheet: this keeps the beast's world size within a deliberate step of the original */
const FIT: Record<string, number> = { dragon: 0.86, fox: 0.9, phoenix: 0.86, guardian: 0.88, orvath: 0.86 };
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 3;
interface Fx {
  img: Phaser.GameObjects.Image;
  life: number;
  max: number;
  kind: 'burst' | 'shot' | 'ring' | 'mote';
  s0: number;
  s1: number;
  a: number;
  vx?: number;
  vy?: number;
}
interface Man {
  fw: number;
  fh: number;
  px: number;
  py: number;
}
class FamView {
  readonly body: Phaser.GameObjects.Sprite;
  readonly glow: Phaser.GameObjects.Sprite;
  readonly sigil: Phaser.GameObjects.Image;
  readonly spirit: Phaser.GameObjects.Image;
  goneT = 0;
  readonly g: Phaser.GameObjects.Graphics;
  readonly link: Phaser.GameObjects.Graphics;
  readonly fx: Fx[] = [];
  x = 0;
  y = 0;
  fresh = true;
  prevMode = '';
  lastFx = -9;
  clock = Math.random() * 6;
  trail: { x: number; y: number }[] = [];
  shotSeen = new Set<number>();
  moteT = 0;
  speed = 0;
  id = '';
  m0x = 0;
  m0y = 0;
  ringT = 0;
  constructor(readonly scene: Phaser.Scene) {
    const blank = 'kp-blank';
    if (!scene.textures.exists(blank)) scene.textures.createCanvas(blank, 2, 2)!.refresh();
    this.body = scene.add.sprite(0, 0, blank).setVisible(false);
    this.glow = scene.add.sprite(0, 0, blank).setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
    this.sigil = scene.add.image(0, 0, blank).setVisible(false).setBlendMode(Phaser.BlendModes.ADD).setDepth(3.7);
    this.spirit = scene.add.image(0, 0, blank).setVisible(false).setBlendMode(Phaser.BlendModes.ADD).setDepth(3.65);
    this.g = scene.add.graphics().setDepth(3.6);
    this.link = scene.add.graphics().setDepth(10.6).setBlendMode(Phaser.BlendModes.ADD);
  }
  put(key: string, frame: number) {
    if (this.body.texture.key !== key || this.body.frame.name !== String(frame)) {
      this.body.setTexture(key, frame);
      this.glow.setTexture(key, frame);
    }
  }
  hide() {
    this.body.setVisible(false);
    this.glow.setVisible(false);
    this.sigil.setVisible(false);
    this.spirit.setVisible(false);
    this.goneT = 0;
    this.g.clear();
    this.link.clear();
    this.fresh = true;
    this.prevMode = '';
  }
  spawn(
    tex: string,
    x: number,
    y: number,
    kind: Fx['kind'],
    life: number,
    s0: number,
    s1: number,
    a: number,
    tint: number,
    depth = 10.7,
    rot = 0,
    ox = 0.5,
    oy = 0.5,
    vx = 0,
    vy = 0,
  ) {
    if (!this.scene.textures.exists(tex) || this.fx.length > 28) return;
    if (tex.startsWith('fam-fuse-') || tex.startsWith('fam-spirit-')) tex = grayKey(this.scene, tex); // the fusion art is painted orange: multiplying it by silver/blue lands on orange or olive, so shade it neutral and let the form tint colour it
    const img = this.scene.add
      .image(x, y, tex)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setDepth(depth)
      .setRotation(rot)
      .setOrigin(ox, oy)
      .setAlpha(a);
    this.fx.push({ img, life, max: life, kind, s0, s1, a, vx, vy });
  }
  tick(dt: number) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.life -= dt;
      if (f.life <= 0) {
        f.img.destroy();
        this.fx.splice(i, 1);
        continue;
      }
      const u = 1 - f.life / f.max;
      f.img.setScale(f.s0 + (f.s1 - f.s0) * easeOut(u)).setAlpha(f.a * (1 - u) ** (f.kind === 'mote' ? 1 : 1.6));
      if (f.vx || f.vy) {
        f.img.x += (f.vx ?? 0) * dt;
        f.img.y += (f.vy ?? 0) * dt;
      }
    }
  }
  destroy() {
    this.body.destroy();
    this.glow.destroy();
    this.sigil.destroy();
    this.spirit.destroy();
    this.g.destroy();
    this.link.destroy();
    for (const f of this.fx) f.img.destroy();
    this.fx.length = 0;
  }
}
interface Who {
  key: string /** growth stage drawn for this fighter (an online fighter shows the look its seat chose, from the server view) */;
  stage: BondStage;
  hero: HeroId;
  form: number;
  fam: Familiar | undefined;
  px: number;
  py: number;
  hp: number;
}
export class FamiliarLayer {
  private readonly views = new Map<string, FamView>();
  private man: Record<string, Man> | null = null;
  constructor(private readonly scene: Phaser.Scene) {
    const m = scene.cache.json.get(FAM_MANIFEST_KEY);
    if (m && typeof m === 'object') this.man = m as Record<string, Man>;
  }
  /** every fighter whose beast should be drawn: the local one, the local co-op partner (second slot) or the online partner (their server view) */
  private fighters(s: GameState): Who[] {
    const out: Who[] = [
      {
        key: 'a',
        stage: s.run.config.bondLook ?? lookOf(s.hero),
        hero: s.hero,
        form: famForm(s.hero, s.player.form),
        fam: s.fam,
        px: s.player.x,
        py: s.player.y,
        hp: s.player.hp,
      },
    ];
    if (s.party) {
      const b = s.party.slots[1].bag;
      out.push({
        key: 'b',
        stage: b.run.config.bondLook ?? lookOf(b.hero),
        hero: b.hero,
        form: famForm(b.hero, b.player.form),
        fam: b.fam,
        px: b.player.x,
        py: b.player.y,
        hp: b.player.hp,
      });
    } else {
      const n = (
        s as unknown as {
          partner?: { hero: HeroId; look?: BondStage; fam?: Familiar | null; player: { x: number; y: number; hp: number; form: number } };
        }
      ).partner;
      if (n && n.player)
        out.push({
          key: 'b',
          stage: n.look ?? 1,
          hero: n.hero,
          form: famForm(n.hero, n.player.form),
          fam: n.fam ?? undefined,
          px: n.player.x,
          py: n.player.y,
          hp: n.player.hp,
        });
    }
    return out;
  }
  update(s: GameState, dt: number, reduced: boolean) {
    const seen = new Set<string>(),
      run = s.phase !== 'dead';
    for (const w of this.fighters(s)) {
      const v =
          this.views.get(w.key) ??
          (() => {
            const n = new FamView(this.scene);
            this.views.set(w.key, n);
            return n;
          })(),
        def = FAMILIARS[w.hero],
        want = bodyKey(def.id, w.stage, w.form),
        tex = this.scene.textures.exists(want) ? want : famBodyKey(def.id, w.form),
        stage: BondStage = tex === want ? w.stage : 1;
      seen.add(w.key);
      const f = w.fam;
      if (!f || !run || w.hp <= 0 || !this.scene.textures.exists(tex)) {
        v.hide();
        v.tick(dt);
        continue;
      }
      this.draw(v, s, f, def, w, tex, stage, dt, reduced);
    }
    for (const [k, v] of this.views)
      if (!seen.has(k)) {
        v.destroy();
        this.views.delete(k);
      }
  }
  /** the fusion lands: a flash and ring on the hero's chest where the beast sank in */
  private fuse(v: FamView, def: FamiliarDef, w: Who) {
    const x = w.px,
      y = w.py - 30,
      pal = famPalette(w.hero, w.form),
      id = def.id;
    if (w.hero === 'kai' && w.form === 3) return; // Target C6: the beast sinks into the sternum and the incarnation's skin spreads from there (kai/apexIncarnation.ts); no wrap ring
    if (w.hero === 'kai') {
      v.spawn(famFuseKey(id, 'wrap'), x, y, 'ring', 0.7, 0.55, 0.12, 0.45, kaiStyle(w.form).mid, 10.6);
      return;
    } // Pass B: Kai's Overdrive dragon takes over from here (kaiDragon.ts); the flare and burst blobs hid him
    v.spawn(famFuseKey(id, 'wrap'), x, y, 'ring', 0.7, 0.55, 0.12, 0.9, pal.edge, 10.6);
    v.spawn(famFuseKey(id, 'crest'), x, y - 6, 'ring', 1.0, 0.25, 0.62, 0.8, pal.accent, 3.7);
    v.spawn(famFuseKey(id, 'flare'), x, w.py + 8, 'burst', 0.75, 0.35, 0.6, 0.85, pal.edge, 10.5, 0, 0.5, 0.96);
    v.spawn(famFxKey(id, w.form, 'burst'), x, y, 'burst', 0.42, 0.18, 0.62, 0.95, pal.edge, 10.8);
    v.spawn(famFxKey(id, w.form, 'sigil'), x, y + 26, 'ring', 0.55, 0.2, 0.75, 0.8, pal.accent, 3.8);
    if (id === 'dragon') {
      v.spawn(famFxKey(id, w.form, 'sigil'), x, y + 26, 'ring', 0.8, 0.3, 1.15, 0.6, pal.edge, 3.8);
      v.spawn(famFxKey(id, w.form, 'burst'), x, y - 6, 'burst', 0.6, 0.1, 0.9, 0.7, pal.accent, 10.9);
    } else if (id === 'fox')
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.34;
        v.spawn(famFxKey(id, w.form, 'shot'), x, y, 'shot', 0.34, 0.2, 0.55, 0.8, i % 2 ? pal.accent : pal.edge, 10.7, a, 0, 0.5);
      }
    else if (id === 'phoenix')
      for (let i = 0; i < 12; i++) {
        const a = i * 0.52;
        v.spawn(
          vfxKey('spark', false),
          x,
          y,
          'mote',
          0.9,
          0.35,
          0.05,
          0.9,
          i % 2 ? pal.accent : pal.edge,
          10.8,
          0,
          0.5,
          0.5,
          Math.cos(a) * 90,
          Math.sin(a) * 60 - 70,
        );
      }
    else {
      v.spawn(famFxKey(id, w.form, 'sigil'), x, y + 26, 'ring', 0.7, 0.45, 1.3, 0.7, pal.edge, 3.8);
      v.spawn(famFxKey(id, w.form, 'sigil'), x, y, 'ring', 0.5, 0.15, 0.7, 0.9, pal.accent, 10.8);
    }
  }
  private draw(
    v: FamView,
    s: GameState,
    f: Familiar,
    def: FamiliarDef,
    w: Who,
    tex: string,
    stage: BondStage,
    dt: number,
    reduced: boolean,
  ) {
    const m = this.man?.[bodyManifest(def.id, stage)],
      fw = m?.fw ?? 256,
      fh = m?.fh ?? 256,
      ox = (m?.px ?? 128) / fw,
      oy = (m?.py ?? 128) / fh,
      T = s.time,
      sc = ((SIZE[def.id] ?? 110) * (stage > 1 ? (bondOfHero(w.hero)?.stages[stage - 1].scale ?? 1) * (FIT[def.id] ?? 1) : 1)) / fw;
    v.clock += dt;
    v.id = def.id;
    const px0 = v.x,
      py0 = v.y,
      far = Math.hypot(f.x - v.x, f.y - v.y) > 300 || v.fresh;
    const k = far ? 1 : 1 - Math.exp(-dt * (f.mode === 'strike' || f.mode === 'windup' || f.mode === 'merge' ? 36 : 20));
    v.x += (f.x - v.x) * k;
    v.y += (f.y - v.y) * k;
    v.fresh = false;
    v.speed = dt > 0 ? Math.hypot(v.x - px0, v.y - py0) / dt : 0;
    const chestX = w.px,
      chestY = w.py - 30,
      pal = famPalette(w.hero, w.form),
      fk = (kind: string) => famFxKey(def.id, w.form, kind);
    // fusion path: each species travels to its hero's chest its own way (dragon corkscrews, fox leaps, phoenix banks in a wide circle, guardian glides and pulses)
    if (f.mode === 'merge' && v.prevMode === 'merge') {
      const u = clamp01(f.t / FAM_MERGE),
        e = u * u * (3 - 2 * u),
        r = 1 - e,
        ty = chestY + 14,
        bx = v.m0x + (chestX - v.m0x) * e;
      let by = v.m0y + (ty - v.m0y) * e,
        ox2 = 0;
      if (def.id === 'dragon') {
        const a = u * Math.PI * 4;
        ox2 = Math.cos(a) * 40 * r;
        by += Math.sin(a) * 22 * r;
      } else if (def.id === 'fox') by -= Math.sin(Math.PI * u) * 52;
      else if (def.id === 'phoenix') {
        const a = u * Math.PI * 2.4;
        ox2 = Math.cos(a) * 64 * r;
        by += Math.sin(a) * 28 * r - 10 * Math.sin(Math.PI * u);
      }
      v.x = bx + ox2;
      v.y = by;
    }
    // lifecycle transitions
    if (v.prevMode !== f.mode) {
      if (v.prevMode === 'merge' && f.mode === 'gone') this.fuse(v, def, w);
      if (f.mode === 'merge' && v.prevMode !== 'merge') {
        v.m0x = v.x;
        v.m0y = v.y;
        v.trail.length = 0;
        v.ringT = 0;
      }
      if (f.mode === 'merge' && v.prevMode !== 'merge')
        v.spawn(famFuseKey(def.id, 'wrap'), v.x, v.y, 'ring', FAM_MERGE, 0.28, 0.06, 0.7, pal.accent, 10.6);
      if (f.mode === 'merge' && v.prevMode !== 'merge') v.spawn(fk('sigil'), v.x, v.y + 14, 'ring', 0.5, 0.45, 0.2, 0.85, pal.accent, 3.8);
      if (f.mode === 'reform' && (v.prevMode === 'gone' || v.prevMode === 'merge' || v.prevMode === '') && w.hero === 'kai')
        v.spawn(fk('sigil'), v.x, v.y + 12, 'ring', 0.9, 0.25, 0.8, 0.45, pal.accent, 3.8);
      else if (f.mode === 'reform' && (v.prevMode === 'gone' || v.prevMode === 'merge' || v.prevMode === '')) {
        v.spawn(famFuseKey(def.id, 'flare'), v.x, v.y + 14, 'burst', 0.6, 0.3, 0.45, 0.8, pal.edge, 10.5, 0, 0.5, 0.96);
        v.spawn(fk('burst'), f.k ? chestX : v.x, f.k ? chestY : v.y - def.hover * 0.5, 'burst', 0.5, 0.14, 0.7, 0.9, pal.edge, 10.8);
        v.spawn(fk('sigil'), v.x, v.y + 12, 'ring', 0.9, 0.25, 0.8, 0.9, pal.accent, 3.8);
      }
      v.prevMode = f.mode;
    }
    v.spirit.setVisible(false);
    v.goneT = 0;
    if (f.mode === 'gone') {
      v.body.setVisible(false);
      v.glow.setVisible(false);
      v.sigil.setVisible(false);
      v.link.clear();
      v.g.clear();
      v.tick(dt);
      return;
    }
    // impacts and strike streaks from the sim's own ledger
    for (const q of f.fx)
      if (q.at > v.lastFx) {
        v.lastFx = Math.max(v.lastFx, q.at);
        const big = q.k === 3 || q.k === 4,
          rot = Math.atan2(q.y - (v.y - def.hover * 0.4), q.x - v.x);
        v.spawn(fk('burst'), q.x, q.y - 8, 'burst', big ? 0.4 : 0.26, big ? 0.16 : 0.1, big ? 0.55 : 0.28, 0.9, 0xffffff, 10.7);
        if (q.k <= 2 || q.k === 3)
          v.spawn(fk('shot'), q.x, q.y - 8, 'shot', 0.22, 0.34, 0.5, 0.85, 0xffffff, 10.6, q.k === 4 ? 0 : rot, 1, 0.5);
        if (q.k === 4) v.spawn(fk('sigil'), q.x, q.y + 6, 'ring', 0.45, 0.25, 0.8, 0.85, pal.accent, 3.8);
      }
    // frame, scale and alpha by mode
    const heroHurt = T - f.hurt < 0.28,
      moving = v.speed > 70;
    let frame = 0,
      alpha = 1,
      scl = 1,
      lift = def.hover,
      tilt = 0;
    const bob = Math.sin(v.clock * (moving ? 9 : 3.2)) * (moving ? 3 : 4.5) * (def.hover ? 1 : 0.3);
    if (f.mode === 'reform') {
      const u = clamp01(f.t / (f.k ? FAM_REFORM : FAM_SPAWN)),
        e = easeOut(u);
      alpha = e;
      scl = 0.35 + 0.65 * e;
      frame = Math.floor(v.clock * 8) % 4;
      lift = def.hover * e;
    } else if (f.mode === 'merge') {
      const u = clamp01(f.t / FAM_MERGE);
      alpha = 1 - u * u;
      scl = 1 - 0.78 * easeOut(u);
      frame = 4 + (Math.floor(v.clock * 14) % 4);
      lift = def.hover * (1 - u) + 14 * u;
      tilt = u * 0.9;
    } else if (f.mode === 'windup') {
      frame = 8;
      scl = 1 + 0.06 * clamp01(f.t / def.windup);
    } else if (f.mode === 'strike') {
      frame = 9;
      scl = 1.1;
    } else if (f.mode === 'recover') {
      frame = 10;
    } else if (heroHurt) frame = 11;
    else frame = moving ? 4 + (Math.floor(v.clock * 12) % 4) : Math.floor(v.clock * 6) % 4;
    const flip = f.face === -1,
      yy = v.y - lift + bob,
      dep = v.y > w.py ? 10.4 : 9.6;
    v.put(tex, frame);
    const origX = flip ? 1 - ox : ox,
      rot = flip ? -tilt : tilt;
    v.body
      .setVisible(true)
      .setOrigin(origX, oy)
      .setFlipX(flip)
      .setScale(sc * scl)
      .setPosition(Math.round(v.x), Math.round(yy))
      .setAlpha(alpha)
      .setRotation(rot)
      .setDepth(dep)
      .clearTint();
    // emergence / windup glow over the body
    const glowA =
      f.mode === 'reform'
        ? (1 - clamp01(f.t / (f.k ? FAM_REFORM : FAM_SPAWN))) * 0.85
        : f.mode === 'merge'
          ? clamp01(f.t / FAM_MERGE) * 0.8
          : f.mode === 'windup'
            ? 0.28 * clamp01(f.t / def.windup)
            : 0;
    if (glowA > 0.02) {
      v.glow
        .setVisible(true)
        .setOrigin(origX, oy)
        .setFlipX(flip)
        .setScale(sc * scl)
        .setPosition(Math.round(v.x), Math.round(yy))
        .setRotation(rot)
        .setDepth(dep + 0.01)
        .setAlpha(glowA);
      v.glow.tintMode = Phaser.TintModes.FILL;
      v.glow.setTint(pal.edge);
    } else v.glow.setVisible(false);
    // ground shadow and summon sigil
    v.g.clear();
    const sh = clamp01(1 - lift / 120);
    v.g.fillStyle(0x000000, 0.26 * alpha * sh).fillEllipse(v.x, v.y + 14, 52 * (0.7 + 0.3 * sh) * scl, 13 * scl);
    if (f.mode === 'reform') {
      const u = clamp01(f.t / (f.k ? FAM_REFORM : FAM_SPAWN));
      v.sigil
        .setTexture(fk('sigil'))
        .setVisible(true)
        .setPosition(v.x, v.y + 12)
        .setScale(0.28 + 0.16 * u)
        .setAlpha(0.8 * (1 - u) ** 1.4)
        .setTint(pal.accent)
        .setRotation(0);
    } else v.sigil.setVisible(false);
    // hero-beast bond: a thread during fusion / re-forming, a few drifting motes while it follows
    v.link.clear();
    if (f.mode === 'merge' || (f.mode === 'reform' && f.k === 1)) {
      const u = f.mode === 'merge' ? clamp01(f.t / FAM_MERGE) : 1 - clamp01(f.t / FAM_REFORM),
        a = f.mode === 'merge' ? 0.55 * (1 - u * 0.4) : 0.4 * u,
        bx = v.x,
        by = yy - 8;
      v.link.lineStyle(2.2, pal.edge, a);
      v.link.beginPath();
      v.link.moveTo(bx, by);
      v.link.lineTo(bx + (chestX - bx) * 0.5 + Math.sin(v.clock * 20) * 4, by + (chestY - by) * 0.5 + Math.cos(v.clock * 17) * 4);
      v.link.lineTo(chestX, chestY);
      v.link.strokePath();
    }
    if (f.mode === 'merge') {
      v.trail.push({ x: v.x, y: yy - 8 });
      if (v.trail.length > 16) v.trail.shift();
      for (let i = 1; i < v.trail.length; i++) {
        const q0 = v.trail[i - 1],
          q1 = v.trail[i],
          u2 = i / v.trail.length;
        v.link.lineStyle(1 + 7 * u2 * (1 - clamp01(f.t / FAM_MERGE) * 0.5), i % 2 ? pal.edge : pal.accent, 0.5 * u2);
        v.link.beginPath();
        v.link.moveTo(q0.x, q0.y);
        v.link.lineTo(q1.x, q1.y);
        v.link.strokePath();
      }
      if (def.id === 'guardian') {
        v.ringT -= dt;
        if (v.ringT <= 0) {
          v.ringT = 0.16;
          v.spawn(fk('sigil'), v.x, v.y + 12, 'ring', 0.35, 0.3, 0.7, 0.6, pal.accent, 3.8);
        }
      }
      if (!reduced) {
        v.moteT -= dt * 0.5;
        const a2 = v.clock * 53,
          r2 = 70 + (a2 % 1) * 40;
        if (Math.floor(v.clock * 40) % 2 === 0)
          v.spawn(
            vfxKey('spark', false),
            chestX + Math.cos(a2) * r2,
            chestY + Math.sin(a2) * r2 * 0.7,
            'mote',
            0.28,
            0.22,
            0.04,
            0.8,
            pal.edge,
            10.5,
            0,
            0.5,
            0.5,
            (-Math.cos(a2) * r2) / 0.28,
            (-Math.sin(a2) * r2 * 0.7) / 0.28,
          );
      }
    } else v.trail.length = 0;
    if (!reduced) {
      v.moteT -= dt;
      const active = f.mode === 'merge' || f.mode === 'reform' || (f.mode === 'follow' && moving && v.speed > 140);
      if (active && v.moteT <= 0) {
        v.moteT = f.mode === 'follow' ? 0.09 : 0.035;
        const a = v.clock * 37;
        v.spawn(
          vfxKey('spark', false),
          v.x - (flip ? -1 : 1) * 10 + Math.cos(a) * 8,
          yy + Math.sin(a) * 8,
          'mote',
          0.45,
          0.2,
          0.05,
          0.7,
          pal.edge,
          9.5,
          0,
          0.5,
          0.5,
          Math.cos(a) * 26,
          Math.sin(a) * 26 - 12,
        );
      }
    }
    v.tick(dt);
  }
  destroy() {
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
  }
}
