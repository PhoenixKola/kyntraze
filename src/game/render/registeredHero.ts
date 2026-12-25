/** Draws a hero registered after B64 (Astra): the character sprite from the stage set the ProfileAnimator picks, a contact shadow, hit flash and
 * invulnerability flicker, and the hero's own effect layer. Everything is read from the authoritative state; no per-hero branch lives in EntityRenderer
 * except the one that hands over to this class. A hero whose manifests failed to load never gets a substitute body: BootScene stops with the hero, stage
 * and clip named. */
import Phaser from 'phaser';
import type { GameState, InputState } from '../../sim/GameState';
import {
  PROFILE_REGISTRY_KEY,
  ProfileAnimator,
  profileClipFrame,
  profileTextureKey,
  stageCount,
  stageValue,
  type HeroRenderProfile,
  type ProfilePose,
  type ProfileSet,
} from '../../assets/heroProfile';
import type { HeroActView } from '../../assets/heroAnimation';
import { KAI_GROUND_DY } from '../../assets/kaiAnimation';
import { AstraFxView } from './astraFx';
import type { FlightView } from '../../presentation/rush/flightPresentation';

export interface HeroFxLike {
  update(s: GameState, dt: number, reduced: boolean, crowded: boolean, wx: number, wy: number): void;
  takeShake(): number;
  cameraZoom(): number;
  takeHitstop(): number;
  destroy(): void;
}
const FX = new Map<string, (scene: Phaser.Scene, mine: boolean) => HeroFxLike>();
export function registerHeroFx(hero: string, make: (scene: Phaser.Scene, mine: boolean) => HeroFxLike) {
  if (FX.has(hero)) throw new Error(`hero fx for "${hero}" is already registered`);
  FX.set(hero, make);
}
registerHeroFx('astra', (scene, mine) => new AstraFxView(scene, mine));

export class RegisteredHeroView {
  readonly anim: ProfileAnimator;
  readonly fx: HeroFxLike;
  pose: ProfilePose;
  private t = 0;
  constructor(
    private readonly scene: Phaser.Scene,
    readonly hero: string,
    readonly profile: HeroRenderProfile,
    partner: boolean,
  ) {
    const sets: ProfileSet[] = [];
    for (let st = 0; st < stageCount(hero); st++) {
      const set = scene.registry.get(PROFILE_REGISTRY_KEY(hero, st)) as ProfileSet | undefined;
      if (!set) throw new Error(`${hero}: sheet set for stage ${st} was not loaded by BootScene`);
      sets.push(set);
    }
    this.anim = new ProfileAnimator(profile, sets);
    this.pose = this.anim.pose();
    const make = FX.get(hero);
    if (!make) throw new Error(`${hero}: no effect layer registered (registerHeroFx)`);
    this.fx = make(scene, !partner);
  }
  private hurtT = 0;
  private breathW = 0;
  deathPresented() {
    return this.anim.deathPresented();
  }
  /** One frame: advance the animator, place the sprite, draw the shadow and effects. `ground` draws the contact shadow. */
  update(
    state: GameState,
    input: InputState,
    dt: number,
    sprite: Phaser.GameObjects.Sprite,
    legs: Phaser.GameObjects.Sprite,
    ground: Phaser.GameObjects.Graphics,
    scale: number,
    o: {
      hurt: boolean;
      moving: boolean;
      reduced: boolean;
      crowded: boolean;
      riposte?: number;
      /** P03: the shared flight presentation and measured travel speed of this fighter */ flight: FlightView;
      speed: number;
    },
  ): { x: number; y: number } {
    const p = state.player,
      c = state.hx.act,
      dead = state.phase === 'dead' || p.hp <= 0;
    this.t += dt;
    this.hurtT = o.hurt ? 0.1 : Math.max(0, this.hurtT - dt);
    const view: HeroActView | null = c
      ? {
          id: c.id,
          act: c.act,
          t: c.t,
          dur: c.dur,
          face: c.face,
          released: c.released,
          moving: c.moving,
          beats: c.beats,
          hop: c.hop,
          hops: c.hops.length,
          hopT: c.hopT,
          charge: c.charge,
        }
      : null;
    const pose = this.anim.update({
      dt,
      alive: !dead,
      moving: o.moving,
      inputX: input.x,
      inputY: input.y,
      runSpeed: p.speed,
      dashing: p.dashRemaining > 0,
      dashX: p.dashDx,
      dashY: p.dashDy,
      dashRemaining: p.dashRemaining,
      hurt: o.hurt,
      form: p.form,
      flying: p.flyT > 0,
      flight: o.flight,
      cinema: state.cinema
        ? ({ t: state.cinema.t, dur: state.cinema.dur, commitAt: state.cinema.commitAt, to: state.cinema.to } as never)
        : null,
      act: view,
      strike: state.hx.strike,
      od: p.odT > 0,
    });
    this.pose = pose;
    const set = this.scene.registry.get(PROFILE_REGISTRY_KEY(this.hero, pose.stage)) as ProfileSet,
      m = set[pose.facing],
      fr = profileClipFrame(m, pose.clip),
      key = profileTextureKey(this.hero, pose.stage, pose.facing, pose.clip);
    const st = this.profile.stages,
      stage = pose.clip === 'Transform' || pose.clip === 'Death' ? 0 : pose.stage,
      lifted = !dead && !state.cinema ? stageValue(st?.hover, stage, 0) + Math.sin(this.t * 2.2) * stageValue(st?.bob, stage, 0) : 0;
    const x = Math.round(p.x),
      gy = Math.round(p.y + KAI_GROUND_DY),
      y = gy - Math.round((lifted + (dead ? 0 : o.flight.lift * (this.profile.flyLift ?? 0))) * (scale / 0.5));
    if (sprite.texture.key !== key) sprite.setTexture(key);
    this.breathW += ((pose.clip === 'Idle' && !dead && !state.cinema ? 1 : 0) - this.breathW) * Math.min(1, dt * 6); // pose-sheet idles hold few keys: a slow breath from the feet keeps the figure alive between them
    const br = o.reduced ? 0 : this.breathW * Math.sin(this.t * 2.6);
    this.bank = dead ? 0 : o.flight.bank; // P03: the measured turn (p.vx is 0 on this movement path, so the old bank never moved)
    sprite
      .setFrame(pose.frame)
      .setOrigin(fr.ox / fr.w, fr.oy / fr.h)
      .setPosition(x, y)
      .setVisible(true)
      .setScale(scale * (1 - 0.006 * br), scale * (1 + 0.016 * br))
      .setRotation(this.bank);
    legs.setVisible(false);
    const hitFlash = !dead && this.hurtT > 0 && !state.hx.act,
      alpha = !dead && pose.clip !== 'Transform' && p.invulnerable > 0 && Math.floor(state.time * 18) % 2 === 0 ? 0.86 : 1;
    sprite.setAlpha(alpha);
    sprite.tintMode = Phaser.TintModes.MULTIPLY;
    if (hitFlash) {
      sprite.setTint(0xffeef2);
      sprite.tintMode = Phaser.TintModes.FILL;
    } else sprite.clearTint();
    const sh = 1 - Math.min(1, (gy - y) / 40) * 0.35;
    ground.fillStyle(0x000000, 0.34 * sh).fillEllipse(x, gy + 2, 40 * sh, 12 * sh);
    (this.fx as { scale?: number }).scale = scale;
    this.fx.update(state, dt, o.reduced, o.crowded, x, y);
    this.silhouettes(state, dt, sprite, x, y, scale, o.reduced, o.speed);
    return { x, y };
  }
  /** Afterimage silhouettes in the colour of her hair for the form she is in, on dashes and fast flight only (running transformed left a smeared flat-colour trail). */
  private bank = 0;
  private ghosts: { spr: Phaser.GameObjects.Sprite; life: number }[] = [];
  private ghostClock = 0;
  private silhouettes(
    state: GameState,
    dt: number,
    sprite: Phaser.GameObjects.Sprite,
    x: number,
    y: number,
    scale: number,
    reduced: boolean,
    speed: number,
  ) {
    const p = state.player,
      f = p.form,
      moving = speed > 60,
      dashing = p.dashRemaining > 0,
      flying = p.flyT > 0,
      fast = dashing || (flying && moving),
      cap = reduced ? 3 : 9;
    this.ghostClock -= dt;
    if (fast && this.ghostClock <= 0 && sprite.visible && state.phase === 'running') {
      this.ghostClock = dashing ? 0.026 : 0.055;
      let g = this.ghosts.find(q => q.life <= 0);
      if (!g && this.ghosts.length < cap) {
        g = { spr: this.scene.add.sprite(0, 0, sprite.texture.key, 0).setDepth(9.2), life: 0 };
        this.ghosts.push(g);
      }
      if (g) {
        g.life = dashing ? 0.3 : 0.2;
        g.spr
          .setTexture(sprite.texture.key, sprite.frame.name)
          .setOrigin(sprite.originX, sprite.originY)
          .setPosition(x, y)
          .setScale(scale)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(stageValue(this.profile.stages?.silhouette, f, 0xffffff));
        g.spr.tintMode = Phaser.TintModes.MULTIPLY;
      }
    }
    for (const g of this.ghosts) {
      if (g.life > 0) {
        g.life -= dt;
        g.spr.setVisible(g.life > 0).setAlpha(Math.max(0, g.life / 0.3) * (f === 0 ? 0.6 : 0.45));
      } else g.spr.setVisible(false);
    }
  }
  destroy() {
    this.fx.destroy();
    for (const g of this.ghosts) g.spr.destroy();
    this.ghosts.length = 0;
  }
}
