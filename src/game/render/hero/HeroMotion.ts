import { KaiIgnition } from '../kai/revealKai';
import type { CharacterId } from '../../../characters/catalog';
import type Phaser from 'phaser';
import type { GameState } from '../../../sim/GameState';
import { BodyMotion, styleFor } from '../bodyMotion';
import { HAIR_STYLE } from '../hairRig';
import { FlightFx, P03_FX_FORMS } from '../flightFx';
import { RevealFx } from '../revealFx';
import { FormRegalia } from '../formRegalia';
import { FormPower } from '../formPower';
import { FORMS, formIdOf, gatherOf, revealBeat } from '../../../presentation/forms/forms';
import { kaiStyle } from '../kai/kaiStyle';
import { UltFx } from '../ultFx';
import { animFolder } from '../../../characters/resolve';
import { KAI_GROUND_DY } from '../../../assets/kaiAnimation';
import type { EntityRenderer } from '../EntityRenderer';

/** the clips that perform an automatic strike; a new entry or a restart of one is one beat (render only) */
const STRIKE_CLIPS = new Set(['BasicPunch', 'RunPunchUpper', 'Lunge', 'Rampage']);

/** Lean, hover, growth and flight of the hero sprite. */
export class HeroMotion {
  constructor(private readonly view: EntityRenderer) {}

  private readonly motion = new BodyMotion();
  private strikeBeat = 0;
  private wasStrike = false;
  private lastStrikeFrame = -1;
  /** B23: the character's hair tips are deformed from real motion (hairRig); the roots stay pinned. */
  hairStep(state: GameState, dt: number, hero: CharacterId, key: string, frame: number, clip: string, hurt: boolean, reduced: boolean) {
    const p = state.player,
      st = HAIR_STYLE[styleFor(hero, p.form)],
      dead = state.phase === 'dead' || p.hp <= 0,
      cast = state.cast ?? state.hx.act;
    const o = this.view.hairDrv.update({
      dt,
      vx: this.velX,
      vy: this.velY,
      maxSpeed: p.speed * 1.2,
      frozen: !!state.cinema || clip === 'Transform' || state.phase !== 'running',
      reduced,
      style: st,
      released: !!cast && cast.released,
      hurt,
      hurtDir: this.view.pose.facing === 'east' ? -1 : 1,
      dead,
    });
    this.view.hairLayer.apply(this.view.hero, hero === 'astra' ? undefined : this.view.hairTable, key, frame, o.x, o.y, st.low, st.ramp);
    this.view.outfitLayer.update(this.view.hero, key, frame, this.view.pose.facing, hero, dead, dt);
  }
  /** B21.1: spring lean / squash / bob around the feet for the current hero state (identity while dead, in a reveal or frozen). */
  applyMotion(
    state: GameState,
    dt: number,
    hero: CharacterId,
    reduced: boolean,
    hurt: boolean,
    dashing: boolean,
    clip: string,
    facing: string,
  ) {
    const p = state.player,
      frozen = !!state.cinema || clip === 'Transform' || state.phase !== 'running',
      cast = state.cast ?? state.hx.act;
    const fr = Number(this.view.hero.frame.name),
      striking = STRIKE_CLIPS.has(clip);
    if (striking && (!this.wasStrike || fr < this.lastStrikeFrame)) this.strikeBeat++;
    this.wasStrike = striking;
    this.lastStrikeFrame = striking ? fr : -1;
    const m = this.motion.update({
      dt,
      strikeBeat: this.strikeBeat,
      flying: p.flyT > 0,
      facing: facing === 'east' ? 1 : facing === 'west' ? -1 : 0,
      style: styleFor(hero, p.form),
      vx: this.velX,
      vy: this.velY,
      maxSpeed: p.speed * 1.2,
      dashing,
      dashDx: p.dashDx,
      dashDy: p.dashDy,
      casting: !!cast,
      released: !!cast && cast.released,
      hurt,
      hurtDir: facing === 'east' ? -1 : 1,
      alive: p.hp > 0,
      frozen,
      reduced,
    });
    const bank = this.view.flightV.bank; // P03: rolls into the measured turn (the old velX/520 rolled on any sideways travel, never on a turn)
    for (const s of [this.view.hero, this.view.legs]) {
      s.setRotation(m.rot + bank).setScale(this.view.baseScale * m.sx, this.view.baseScale * m.sy);
    }
    // B28: Voidheart Exile hovers a few px above his GROUND collision feet (the shadow and every gameplay position stay on the ground); flight uses its own lift
    this.view.hoverY =
      (hero === 'vex' || hero === 'sora') && p.form === 2 && clip !== 'Hover' && p.flyT <= 0 && p.hp > 0 && !frozen
        ? -Math.round((6 + (reduced ? 0 : Math.sin(state.time * 1.8) * 1.8)) * (this.view.baseScale / 0.5))
        : 0;
    this.view.hero.y += m.dy + this.view.hoverY;
    this.view.legs.y = this.view.hero.y;
  }
  /** The sim only keeps player.vx/vy for Stillfire's glide, so the renderer derives the real velocity from displacement (eased; a teleport resets it). */
  private velX = 0;
  private velY = 0;
  trackVelocity(state: GameState, dt: number) {
    const v = this.view.motionS.update(state.player.x, state.player.y, dt, state.player.dashRemaining > 0);
    this.velX = v.vx;
    this.velY = v.vy;
  }
  readonly landSeen = { id: 0 };
  private shadowG: Phaser.GameObjects.Graphics | null = null;
  /** P03: the shared flight effects of this fighter, placed from the drawn body (feet at the sprite origin) and the ground point */
  flightFxStep(state: GameState, dt: number, reduced: boolean) {
    const p = state.player;
    this.view.flightFx ??= new FlightFx(this.view.scene, !this.view.partner);
    let folder: string | null = null;
    try {
      folder = animFolder(state.hero, p.form, 'rush');
    } catch {
      folder = null;
    }
    this.view.flightFx.update({
      dt,
      view: this.view.flightV,
      motion: this.view.motionS.view,
      form: folder && P03_FX_FORMS.has(folder) ? folder : null,
      hero: state.hero,
      formIndex: p.form,
      x: Math.round(p.x),
      gy: Math.round(p.y + KAI_GROUND_DY),
      bodyY: this.view.hero.y,
      scale: this.view.baseScale,
      reduced,
      crowded: state.enemies.length > 45,
      running: state.phase === 'running',
    });
    const sh = this.view.flightFx.takeShake();
    if (sh > 0 && !reduced) this.view.scene.cameras.main.shake(120, sh);
    this.view.revealFx ??= new RevealFx(this.view.scene, !this.view.partner);
    const folderOf = (f: number) => {
      try {
        const k = animFolder(state.hero, f, 'rush');
        return P03_FX_FORMS.has(k) && f > 0 ? k : null;
      } catch {
        return null;
      }
    };
    if (state.hero === 'kai') {
      this.view.ignition ??= new KaiIgnition(this.view.scene, !this.view.partner);
      this.view.ignition.update({
        dt,
        form: p.form,
        cinema: !!state.cinema,
        x: Math.round(p.x),
        gy: Math.round(p.y + KAI_GROUND_DY),
        bodyY: this.view.hero.y,
        k: this.view.baseScale / 0.5,
        reduced,
      });
      const is = this.view.ignition.takeShake();
      if (is > 0 && !reduced) this.view.scene.cameras.main.shake(140, is);
    }
    this.view.revealFx.update({
      upOwned: state.hero === 'kai',
      dt,
      cinema: state.cinema,
      form: p.form,
      folderOf,
      x: Math.round(p.x),
      gy: Math.round(p.y + KAI_GROUND_DY),
      bodyY: this.view.hero.y,
      scale: this.view.baseScale,
      reduced,
      running: state.phase === 'running',
      rimTint: state.hero === 'kai' ? kaiStyle(state.cinema?.to ?? p.form).mid : undefined,
    });
    const rs = this.view.revealFx.takeShake();
    if (rs > 0 && !reduced) this.view.scene.cameras.main.shake(160, rs);
    this.view.ultFx ??= new UltFx(this.view.scene, !this.view.partner);
    this.view.ultFx.update(state, dt, reduced, this.view.hero.y - Math.round((36 * this.view.baseScale) / 0.5));
    const us = this.view.ultFx.takeShake();
    if (us > 0 && !reduced) this.view.scene.cameras.main.shake(180, us);
    this.formStep(state, dt, reduced);
  }
  private formSeen = 0;
  private grow = 0;
  /** The body itself stands taller in a higher form (the sim's hit circle never changes). */
  growStep(state: GameState, dt: number) {
    const id = formIdOf(state.hero, state.player.form),
      c = state.cinema,
      want = id && !(c && revealBeat(c, FORMS[id].tier) !== 'land') ? 0.02 + 0.035 * FORMS[id].tier : 0;
    this.grow += (want - this.grow) * Math.min(1, dt * 9);
    this.view.baseScale = this.view.fullScale * (1 + this.grow);
  }
  /** What a transformation adds to every hero: the pieces that change the outline, and its weight in the arena. */
  private formStep(state: GameState, dt: number, reduced: boolean) {
    const p = state.player,
      c = state.cinema,
      to = c ? formIdOf(state.hero, c.to) : null,
      beat = c && to ? revealBeat(c, FORMS[to].tier) : null,
      dead = state.phase === 'dead' || p.hp <= 0,
      now = beat && beat !== 'land' ? 0 : p.form,
      id = dead ? null : formIdOf(state.hero, now),
      x = Math.round(p.x),
      gy = Math.round(p.y + KAI_GROUND_DY),
      crowded = state.enemies.length > 45;
    this.view.regalia ??= new FormRegalia(this.view.scene);
    this.view.power ??= new FormPower(this.view.scene, !this.view.partner);
    if (id && now !== this.formSeen)
      this.view.power.land(id, { x, gy, bodyY: this.view.hero.y, scale: this.view.baseScale, reduced }, c || !this.formSeen ? 1 : 0.62);
    this.formSeen = now;
    this.view.regalia.update({
      dt,
      id,
      drive: p.drive,
      x: this.view.hero.x,
      y: this.view.hero.y,
      scale: this.view.baseScale,
      facing: this.view.pose.facing,
      vx: this.velX,
      vy: this.velY,
      maxSpeed: p.speed * 1.2,
      dashing: p.dashRemaining > 0,
      striking: !!state.cast || !!state.hx.act || STRIKE_CLIPS.has(this.view.pose.clip),
      flying: p.flyT > 0,
      alpha: this.view.hero.visible ? this.view.hero.alpha : 0,
      bank: this.view.flightV.bank,
      yielded: p.odT > 0,
      crowded,
      reduced,
    });
    this.view.power.update({
      dt,
      id,
      to,
      gather: c && to && beat === 'gather' ? gatherOf(c, FORMS[to].tier) : 0,
      drive: p.drive,
      x,
      gy,
      bodyY: this.view.hero.y,
      scale: this.view.baseScale,
      flying: p.flyT > 0,
      dead,
      reduced,
      crowded,
    });
    const sh = this.view.power.takeShake();
    if (sh > 0 && !reduced) this.view.scene.cameras.main.shake(260, sh);
  }
  /** QA: what the current form wears and leaves on the floor */
  formStats() {
    return { ...this.view.regalia?.stats(), ...this.view.power?.stats(), grow: this.grow };
  }
  /** world-space contact shadow under an airborne (or landing) fighter: it stays on the ground and shrinks with height, so the lift reads */
  flightShadow(state: GameState) {
    const v = this.view.flightV,
      p = state.player;
    this.shadowG ??= this.view.scene.add.graphics().setDepth(4.6);
    this.shadowG.clear();
    if (v.lift <= 0.01 || p.hp <= 0) return;
    const k = v.shadow,
      x = Math.round(p.x),
      y = Math.round(p.y + KAI_GROUND_DY) + 2,
      w = 34 * (this.view.baseScale / 0.5);
    this.shadowG
      .fillStyle(0x000000, 0.34 * k)
      .fillEllipse(x, y, w * k, w * 0.32 * k)
      .fillStyle(0x000000, 0.16 * k)
      .fillEllipse(x, y, w * 1.35 * k, w * 0.44 * k);
  }
}
