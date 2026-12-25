import { RenFox } from '../renFox';
import { RenVfx } from '../te/renVfx';
import { SoraVfx } from '../te/soraVfx';
import { VexVfx } from '../te/vexVfx';
import { SoraPhoenix } from '../soraPhoenix';
import { VexFx } from '../vexFx';
import { FLY } from '../../../content/kaiCombat';
import Phaser from 'phaser';
import type { GameState, InputState } from '../../../sim/GameState';
import { AshFx } from '../ashFx';
import { SeraFx } from '../seraFx';
import { HeroFxView } from '../heroFxView';
import { RegisteredHeroView } from '../registeredHero';
import { renderProfileOf } from '../../../assets/heroProfile';
import { outfitCovers } from '../../../assets/skin';
import {
  HERO_ANCHORS_KEY,
  HERO_REGISTRY_KEY,
  HeroAnimator,
  heroTextureKey,
  rigOf,
  type HeroActView,
  type HeroArt,
  type HeroForm,
} from '../../../assets/heroAnimation';
import { handAnchorWorld, type AnchorTable, KAI_GROUND_DY, clipFrame, type KaiManifests } from '../../../assets/kaiAnimation';
import type { EntityRenderer } from '../EntityRenderer';

/** Draws every hero but Kai from the state of the run. */
export class HeroSync {
  constructor(private readonly view: EntityRenderer) {}

  private heroAnchors: AnchorTable | undefined;
  private lastRipEv = 0;
  private riposteAt = -99;
  /** B19: Ren / Sora. The character sprite is drawn from the hero sheets when they exist (HeroAnimator over the same sheet contract as Kai); a flat dev body stands in only while a hero has no sheets. The effects layer is always the sim projection in heroFxView. */
  syncHero(state: GameState, input: InputState, deltaMs: number, reduced: boolean) {
    const p = state.player,
      dt = state.phase === 'running' || state.phase === 'dead' || state.phase === 'victory' ? Math.min(0.1, deltaMs / 1000) : 0,
      hero = state.hero as HeroArt;
    const hurt = !Number.isNaN(this.view.lastHp) && p.hp < this.view.lastHp && p.hp > 0;
    this.view.lastHp = p.hp;
    this.view.hurtT = hurt ? 0.1 : Math.max(0, this.view.hurtT - dt);
    if (Number.isNaN(this.view.lastX)) {
      this.view.lastX = p.x;
      this.view.lastY = p.y;
    }
    if (Math.hypot(p.x - this.view.lastX, p.y - this.view.lastY) > 0.05) this.view.moveHold = 0.1;
    else this.view.moveHold = Math.max(0, this.view.moveHold - dt);
    this.view.lastX = p.x;
    this.view.lastY = p.y;
    const prof = renderProfileOf(state.hero);
    if (prof) {
      // B65: a hero registered after B64 is drawn by its own view; there is no fall-through to Ren / Sora art
      this.view.reg ??= new RegisteredHeroView(this.view.scene, state.hero, prof, this.view.partner);
      this.view.heroBody ??= this.view.scene.add.graphics().setDepth(4.4);
      this.view.heroBody.clear();
      this.view.reg.update(state, input, dt, this.view.hero, this.view.legs, this.view.heroBody, this.view.baseScale, {
        hurt,
        moving: (input.x !== 0 || input.y !== 0) && this.view.moveHold > 0,
        reduced,
        crowded: state.enemies.length > 45,
        flight: this.view.flightV,
        speed: this.view.motionS.view.speed,
      });
      this.view.pose = {
        facing: this.view.reg.pose.facing,
        clip: 'Idle',
        frame: this.view.reg.pose.frame,
        legs: null,
        form: 'base',
        events: [],
      };
      const at = this.view.reg.pose;
      this.view.outfitLayer.update(
        this.view.hero,
        this.view.hero.texture.key,
        at.frame,
        at.facing,
        state.hero,
        !outfitCovers(state.hero, at.stage) || state.phase === 'dead' || p.hp <= 0,
        dt,
      );
      const sh = this.view.reg.fx.takeShake();
      if (sh > 0 && !reduced) this.view.scene.cameras.main.shake(110, sh);
      this.view.heroMotion.flightFxStep(state, dt, reduced);
      return;
    }
    if (!this.view.heroFx) {
      this.view.heroFx = new HeroFxView(this.view.scene, rigOf(hero), hero);
      this.view.heroBody = this.view.scene.add.graphics().setDepth(10);
    }
    if (this.view.heroAnim === undefined) {
      const b = this.view.scene.registry.get(HERO_REGISTRY_KEY(hero, 'base')) as KaiManifests | undefined;
      this.view.heroAnim = b
        ? new HeroAnimator(
            hero,
            b,
            this.view.scene.registry.get(HERO_REGISTRY_KEY(hero, 'f1')) as KaiManifests | undefined,
            this.view.scene.registry.get(HERO_REGISTRY_KEY(hero, 'f2')) as KaiManifests | undefined,
          )
        : null;
      this.heroAnchors = this.view.scene.registry.get(HERO_ANCHORS_KEY(hero)) as AnchorTable | undefined;
    }
    const fx = this.view.heroFx,
      body = this.view.heroBody!,
      x = Math.round(p.x),
      y = Math.round(p.y + KAI_GROUND_DY),
      dead = state.phase === 'dead' || p.hp <= 0,
      anim = this.view.heroAnim;
    body.clear();
    if (anim) {
      for (const ev of state.abilityEvents)
        if (ev.id > this.lastRipEv) {
          this.lastRipEv = ev.id;
          if (ev.kind === 'parry_perfect' || ev.kind === 'reversal_riposte') this.riposteAt = state.time;
        }
      const c = state.hx.act,
        view: HeroActView | null = c
          ? {
              riposte: state.time - this.riposteAt,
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
      const pose = anim.update({
        dt,
        alive: !dead,
        moving: (input.x !== 0 || input.y !== 0) && this.view.moveHold > 0,
        inputX: input.x,
        inputY: input.y,
        runSpeed: p.speed * (p.form ? 1.1 : 1),
        dashing: p.dashRemaining > 0,
        dashX: p.dashDx,
        dashY: p.dashDy,
        dashRemaining: p.dashRemaining,
        hurt,
        form: p.form,
        cinema: state.cinema ? { t: state.cinema.t, dur: state.cinema.dur, commitAt: state.cinema.commitAt } : null,
        act: view,
        strike: state.hx.strike,
        fury: this.view.trails.furyView(state),
        flyT: p.flyT,
        flight: this.view.flightV,
      });
      this.view.pose = pose;
      const form: 'base' | 'f1' = pose.form === 'f1' ? 'f1' : 'base';
      // one appearance for BOTH body layers: Voidheart Exile (Vex f2) resolves its upper, legs and anchors from the same set
      const wantF2 =
          (hero === 'vex' && p.form === 2) ||
          ((hero === 'ren' || hero === 'sora') && (p.form === 2 || (state.cinema?.to === 2 && pose.clip === 'Transform'))),
        look: HeroForm = wantF2 && form === 'f1' && this.view.scene.registry.get(HERO_REGISTRY_KEY(hero, 'f2')) ? 'f2' : form,
        set = this.view.scene.registry.get(HERO_REGISTRY_KEY(hero, look)) as KaiManifests,
        m = set[pose.facing],
        fr = clipFrame(m, pose.clip),
        key = heroTextureKey(hero, pose.facing, pose.clip, look);
      if (this.view.hero.texture.key !== key) this.view.hero.setTexture(key);
      this.view.liftNow = Math.round(this.view.flightV.lift * FLY.lift * (this.view.baseScale / 0.5)); // P03: Ren, Sora and Vex now leave the ground in flight (they used to fly at ground level)
      this.view.hero
        .setFrame(pose.frame)
        .setOrigin(fr.ox / fr.w, fr.oy / fr.h)
        .setPosition(x, y - this.view.liftNow)
        .setVisible(true);
      const hitFlash = !dead && this.view.hurtT > 0 && !state.hx.act,
        alpha = !dead && pose.clip !== 'Transform' && p.invulnerable > 0 && Math.floor(state.time * 18) % 2 === 0 ? 0.86 : 1;
      this.view.hero.setAlpha(alpha);
      this.view.hero.tintMode = Phaser.TintModes.MULTIPLY;
      this.view.legs.tintMode = Phaser.TintModes.MULTIPLY;
      if (hitFlash) {
        this.view.hero.setTint(0xffeef2);
        this.view.hero.tintMode = Phaser.TintModes.FILL;
      } else this.view.hero.clearTint(); // Voidheart Exile is its own recoloured sheet set (vexf2-*), not a tint
      if (pose.legs !== null) {
        const lf = clipFrame(m, 'RunLower'),
          lkey = heroTextureKey(hero, pose.facing, 'RunLower', look);
        if (this.view.legs.texture.key !== lkey) this.view.legs.setTexture(lkey);
        this.view.legs
          .setFrame(pose.legs)
          .setOrigin(lf.ox / lf.w, lf.oy / lf.h)
          .setPosition(x, y - this.view.liftNow - (hero === 'ren' && pose.facing === 'north' ? Math.round(3 * this.view.baseScale) : 0))
          .setAlpha(alpha)
          .setVisible(true);
        if (hitFlash) {
          this.view.legs.setTint(0xffeef2);
          this.view.legs.tintMode = Phaser.TintModes.FILL;
        } else this.view.legs.clearTint();
      } else this.view.legs.setVisible(false);
      this.view.heroMotion.hairStep(state, dt, hero, key, pose.frame, pose.clip, hurt, reduced);
      this.view.heroMotion.applyMotion(state, dt, hero, reduced, hurt, p.dashRemaining > 0, pose.clip, pose.facing);
      this.view.trails.ghostTrail(state, dt, x, y, rigOf(hero), reduced);
      this.view.trails.blinkTrail(state, dt, reduced);
      this.view.heroMotion.flightFxStep(state, dt, reduced);
      this.view.hand = this.heroAnchors
        ? handAnchorWorld(
            this.heroAnchors,
            look === 'f2' && (hero === 'vex' || hero === 'ren') ? 'f2' : form,
            pose.facing,
            pose.clip,
            pose.frame,
            x,
            y - this.view.liftNow + this.view.hoverY,
            this.view.baseScale,
          )
        : null;
    } else {
      this.view.hero.setVisible(false);
      this.view.legs.setVisible(false);
      this.view.heroDeadT = dead ? this.view.heroDeadT + dt : 0;
      const ren = hero === 'ren';
      body.fillStyle(0x000000, 0.3).fillEllipse(x, y, 36, 12);
      if (!dead) {
        body.fillStyle(ren ? (p.form ? 0xb8141c : 0x4a1018) : p.form ? 0x2a78e0 : 0x16264f, 1).fillRoundedRect(x - 14, y - 62, 28, 56, 8);
        body.fillStyle(ren ? 0xffd2a8 : 0xe8f3ff, 1).fillCircle(x, y - 66, 11);
        body
          .fillStyle(0xffffff, 0.9)
          .fillTriangle(
            x + p.aimX * 22,
            y - 36 + p.aimY * 12,
            x + p.aimX * 12 - p.aimY * 6,
            y - 36 + p.aimY * 6 + p.aimX * 6,
            x + p.aimX * 12 + p.aimY * 6,
            y - 36 + p.aimY * 6 - p.aimX * 6,
          );
      } // dev placeholder body, only while a hero has no sheets
    }
    if (hero === 'vex') {
      this.view.vexFx ??= new VexFx(this.view.scene);
      this.view.vexFx.update({
        dt,
        state,
        hero: this.view.hero,
        hand: this.view.hand,
        scale: this.view.baseScale,
        reduced,
        running: state.phase === 'running',
        dead,
        crowded: state.enemies.length > 45,
        facing: this.view.pose.facing,
        shake: !this.view.partner,
      });
    }
    if (hero === 'sora') {
      this.view.soraFx ??= new SoraPhoenix(this.view.scene);
      this.view.soraFx.update({
        dt,
        state,
        hero: this.view.hero,
        hand: this.view.hand,
        scale: this.view.baseScale,
        reduced,
        running: state.phase === 'running',
        dead,
        crowded: state.enemies.length > 45,
        facing: this.view.pose.facing,
        shake: !this.view.partner,
      });
    }
    if (hero === 'ren') {
      this.view.renFox ??= new RenFox(this.view.scene);
      this.view.renFox.update({
        dt,
        state,
        hero: this.view.hero,
        hand: this.view.hand,
        scale: this.view.baseScale,
        reduced,
        running: state.phase === 'running',
        dead,
        crowded: state.enemies.length > 45,
        facing: this.view.pose.facing,
        shake: !this.view.partner,
      });
    }
    if (hero === 'sora') {
      this.view.seraFx ??= new SeraFx(this.view.scene, !this.view.partner);
      this.view.seraFx.update(dt, state, reduced, state.enemies.length > 45, this.view.pose.facing, -this.view.liftNow);
      const sh = this.view.seraFx.takeShake();
      if (sh > 0 && !reduced) this.view.scene.cameras.main.shake(100, sh);
    }
    if (hero === 'ren') {
      this.view.ashFx ??= new AshFx(this.view.scene, !this.view.partner);
      this.view.ashFx.update(dt, state, reduced, state.enemies.length > 45, this.view.pose.facing, this.view.hero, this.view.baseScale);
      const ash = this.view.ashFx.takeShake();
      if (ash > 0 && !reduced) this.view.scene.cameras.main.shake(100, ash);
    }
    if (hero === 'ren') {
      this.view.renVfx ??= new RenVfx(this.view.scene, !this.view.partner);
      this.view.renVfx.update(state, {
        dt,
        reduced,
        crowded: state.enemies.length > 45,
        hand: this.view.hand?.m ?? null,
        feetX: x,
        feetY: y,
        lift: this.view.liftNow,
      });
      const rv = this.view.renVfx.takeShake();
      if (rv > 0 && !reduced) this.view.scene.cameras.main.shake(110, rv);
    } // Target Pass E: Ren's ability presenter (every form, every move)
    if (hero === 'sora') {
      this.view.soraVfx ??= new SoraVfx(this.view.scene, !this.view.partner);
      this.view.soraVfx.update(state, {
        dt,
        reduced,
        crowded: state.enemies.length > 45,
        hand: this.view.hand?.m ?? null,
        feetX: x,
        feetY: y,
        lift: this.view.liftNow,
      });
      const sv = this.view.soraVfx.takeShake();
      if (sv > 0 && !reduced) this.view.scene.cameras.main.shake(110, sv);
    } else if (this.view.soraVfx) this.view.soraVfx.clear();
    if (hero === 'vex') {
      this.view.vexVfx ??= new VexVfx(this.view.scene, !this.view.partner);
      this.view.vexVfx.update(state, {
        dt,
        reduced,
        crowded: state.enemies.length > 45,
        hand: this.view.hand?.m ?? null,
        feetX: x,
        feetY: y,
        lift: this.view.liftNow,
      });
      const xv = this.view.vexVfx.takeShake();
      if (xv > 0 && !reduced) this.view.scene.cameras.main.shake(110, xv);
    } else if (this.view.vexVfx) this.view.vexVfx.clear();
    fx.update(state, dt, reduced, state.enemies.length > 45, x, y);
    const sh = fx.takeShake();
    if (sh > 0 && !reduced) this.view.scene.cameras.main.shake(110, sh);
  }
}
