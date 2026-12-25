import { HeroRim } from './hero/HeroRim';
import { HeroMotion } from './hero/HeroMotion';
import { HeroTrails } from './hero/HeroTrails';
import { HeroSync } from './hero/HeroSync';
import { KaiFinisher } from './kai/finisherKai';
import type { KaiIgnition } from './kai/revealKai';
import { KaiPresence } from './kaiPresence';
import { KaiCombatFx } from './kaiCombatFx';
import type { RenFox } from './renFox';
import type { RenVfx } from './te/renVfx';
import type { SoraVfx } from './te/soraVfx';
import type { VexVfx } from './te/vexVfx';
import type { SoraPhoenix } from './soraPhoenix';
import type { VexFx } from './vexFx';
import { AUTO, FLY } from '../../content/kaiCombat';
import Phaser from 'phaser';
import { vfxKey } from './fxPool';
import type { GameState, InputState } from '../../sim/GameState';
import type { FighterView } from '../../sim/fighterView';
import { FormFx } from './formFx';
import { CometFx } from './cometFx';
import { ApexFx } from './stillfireFx';
import { AbilityFx } from './abilityFx';
import { KaiKitFx } from './kaiKitFx';
import { B32Fx } from './b32Fx';
import type { AshFx } from './ashFx';
import type { SeraFx } from './seraFx';
import { ContourController, registerContourFilter } from './contourFilter';
import type { HeroFxView } from './heroFxView';
import type { RegisteredHeroView } from './registeredHero';
import { HAIR_ANCHORS_KEY, HairDriver, type HairTable } from './hairRig';
import { HairLayer } from './hairLayer';
import { MotionSampler } from './motionSample';
import { FlightPresenter, flightTick, type FlightView } from '../../presentation/rush/flightPresentation';
import type { FlightFx } from './flightFx';
import type { RevealFx } from './revealFx';
import type { FormRegalia } from './formRegalia';
import type { FormPower } from './formPower';
import type { UltFx } from './ultFx';
import { OutfitLayer } from './outfitLayer';
import type { HeroAnimator } from '../../assets/heroAnimation';
import { EnemyRenderer } from './enemyRenderer';
import { BossRenderer } from './bossRenderer';
import { RivalRenderer } from './rivalRenderer';
import {
  KAI_ANCHORS_KEY,
  handAnchorWorld,
  type AnchorTable,
  type HandAnchor,
  KAI_F1_REGISTRY_KEY,
  KAI_F2_REGISTRY_KEY,
  KAI_F3_REGISTRY_KEY,
  KAI_GROUND_DY,
  KAI_REGISTRY_KEY,
  clipFrame,
  KAI_SCALE,
  KaiAnimator,
  kaiTextureKey,
  type KaiManifests,
} from '../../assets/kaiAnimation';
import type { AnimPose } from '../../assets/kaiTiming';
interface StrokeCtl {
  outerStrength: number;
  color: number;
  active?: boolean;
}
export class EntityRenderer {
  readonly rimLight = new HeroRim(this);
  readonly heroMotion = new HeroMotion(this);
  readonly trails = new HeroTrails(this);
  readonly others = new HeroSync(this);
  hero: Phaser.GameObjects.Sprite;
  legs: Phaser.GameObjects.Sprite;
  hoverY = 0;
  blinkGhosts: { spr: Phaser.GameObjects.Sprite; life: number; max: number }[] = [];
  private readonly manifests: KaiManifests;
  private readonly f1: KaiManifests | undefined;
  private readonly f2: KaiManifests | undefined;
  private readonly f3: KaiManifests | undefined;
  private readonly apexFx: ApexFx;
  private readonly cometFx: CometFx;
  private readonly formFx: FormFx;
  private readonly abilityFx: AbilityFx;
  private readonly kitFx: KaiKitFx;
  private readonly b32: B32Fx | null;
  ashFx: AshFx | null = null;
  seraFx: SeraFx | null = null;
  private readonly anchors: AnchorTable | undefined;
  hand: HandAnchor | null = null;
  private readonly enemies: EnemyRenderer | null;
  private readonly bosses: BossRenderer | null;
  private readonly rivals: RivalRenderer | null;
  private readonly animator: KaiAnimator;
  pose: AnimPose = { facing: 'south', clip: 'Idle', frame: 0, legs: null, form: 'base', events: [] };
  private lastShotId = 0;
  private lastSurgeEv = 0;
  lastHp = NaN;
  lastX = NaN;
  lastY = NaN;
  moveHold = 0;
  private flash = 0;
  baseScale = KAI_SCALE;
  ghosts: { spr: Phaser.GameObjects.Sprite; life: number }[] = [];
  heroDeadT = 0;
  heroAnim: HeroAnimator | null | undefined;
  heroFx: HeroFxView | null = null;
  heroBody: Phaser.GameObjects.Graphics | null = null;
  reg: RegisteredHeroView | null = null;
  private orbs = new Map<number, { gem: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }>();
  /** `partner` = the second fighter of local co-op: the same hero pipeline, but no world (enemies, bosses, pickups) and no shared ability-event layers, which the first renderer already draws once. */
  constructor(
    readonly scene: Phaser.Scene,
    readonly partner = false,
    private readonly ownKaiFx = false,
  ) {
    const manifests = scene.registry.get(KAI_REGISTRY_KEY) as KaiManifests | undefined;
    if (!manifests) throw new Error('Kai animation manifests were not loaded by BootScene');
    this.f1 = scene.registry.get(KAI_F1_REGISTRY_KEY) as KaiManifests | undefined;
    this.f2 = scene.registry.get(KAI_F2_REGISTRY_KEY) as KaiManifests | undefined;
    this.f3 = scene.registry.get(KAI_F3_REGISTRY_KEY) as KaiManifests | undefined;
    this.hairLayer = new HairLayer(scene);
    this.outfitLayer = new OutfitLayer(scene, scene.registry.get(HAIR_ANCHORS_KEY) as HairTable | undefined);
    this.hairTable = scene.registry.get(HAIR_ANCHORS_KEY) as HairTable | undefined;
    this.manifests = manifests;
    this.animator = new KaiAnimator(manifests, this.f1, this.f2, this.f3);
    this.cometFx = new CometFx(scene);
    this.kitFx = new KaiKitFx(scene, this.f3);
    this.b32 =
      partner || (import.meta.env.DEV && (window as unknown as { __KYNT_NO_B32__?: boolean }).__KYNT_NO_B32__) ? null : new B32Fx(scene);
    this.apexFx = new ApexFx(scene);
    this.formFx = new FormFx(scene);
    this.abilityFx = new AbilityFx(scene);
    this.enemies = partner ? null : new EnemyRenderer(scene);
    this.bosses = partner ? null : new BossRenderer(scene);
    this.rivals = partner ? null : new RivalRenderer(scene);
    this.anchors = scene.registry.get(KAI_ANCHORS_KEY) as AnchorTable | undefined;
    this.presence = new KaiPresence(scene);
    this.combatFx = new KaiCombatFx(scene);
    const k0 = kaiTextureKey('south', 'Idle'),
      k1 = kaiTextureKey('south', 'Run'),
      kai = scene.textures.exists(k0); // P06: Kai's base sheets load only when a Kai (or a placeholder) body fights; other bodies start on the blank texture and take their own sheets on the first sync
    this.hero = scene.add
      .sprite(1100, 800, kai ? k0 : '__DEFAULT', kai ? 0 : undefined)
      .setScale(KAI_SCALE)
      .setDepth(10);
    this.legs = scene.add
      .sprite(1100, 800, kai ? k1 : '__DEFAULT', kai ? 0 : undefined)
      .setScale(KAI_SCALE)
      .setDepth(9.9)
      .setVisible(false);
    // Rim + stroke run per sprite (as in B20). While the two layers are split (moving cast) they are switched off, because each layer's open waist edge would get its own glow; the aura layer below carries the glow of the UNION silhouette instead.
    registerContourFilter(scene.game);
    for (const spr of [this.hero, this.legs]) {
      spr.enableFilters();
      const ctl = new ContourController((spr.filters!.internal as unknown as { camera: unknown }).camera);
      (spr.filters!.internal as unknown as { add: (c: unknown) => void }).add(ctl);
      this.contour.push(ctl);
      this.rim.push(spr.filters!.internal.addGlow(0xd8f6ff, 1.6, 0, 1, false, 4, 2) as unknown as StrokeCtl);
    }
  }
  readonly hairDrv = new HairDriver();
  readonly hairLayer: HairLayer;
  readonly outfitLayer: OutfitLayer;
  readonly hairTable: HairTable | undefined;
  readonly contour: ContourController[] = [];
  readonly rim: StrokeCtl[] = [];
  /** B12: camera punch-in factor of the Form II reveal, and a pending visual hit-stop (ms) the scene turns into skipped sim ticks. */
  cameraZoom() {
    return this.cometFx.cameraZoom() * this.apexFx.cameraZoom() * (this.heroFx?.cameraZoom() ?? 1) * (this.reg?.fx.cameraZoom() ?? 1);
  }
  takeHitstop() {
    return Math.max(
      this.cometFx.takeHitstop(),
      this.apexFx.takeHitstop(),
      this.heroFx?.takeHitstop() ?? 0,
      this.reg?.fx.takeHitstop() ?? 0,
      this.b32?.takeHitstop() ?? 0,
      this.ashFx?.takeHitstop() ?? 0,
      this.renVfx?.takeHitstop() ?? 0,
      this.soraVfx?.takeHitstop() ?? 0,
      this.vexVfx?.takeHitstop() ?? 0,
      this.seraFx?.takeHitstop() ?? 0,
      this.power?.takeHitstop() ?? 0,
    );
  }
  /** Hero animation state, for the dev-only QA hook. */
  deathPresented() {
    if (this.reg) return this.reg.deathPresented();
    return this.heroFx ? (this.heroAnim ? this.heroAnim.deathPresented() : this.heroDeadT > 1) : this.animator.deathPresented();
  }
  /** QA-only size comparison; the shipped default stays KAI_SCALE. */
  setHeroScale(scale: number) {
    this.baseScale = this.fullScale = scale;
    this.hero.setScale(scale);
    this.legs.setScale(scale);
  }
  /** World position of Kai's fists for the frame on screen (Beam / Sphere clips only). */
  handAnchor() {
    return this.hand;
  }
  /** QA: the world point the beam/orb was last anchored to and whether it came from the sprite anchors or the sim fallback. */
  fxOrigin() {
    return this.abilityFx.lastOrigin;
  }
  debugPose() {
    return {
      inc: this.combatFx.inc.debug(),
      lift: this.liftNow,
      ...this.pose,
      visualForm: this.animator.visualForm,
      transforming: this.animator.transforming,
      texture: this.hairLayer.srcKey || this.hero.texture.key,
      frameIndex: Number(this.hairLayer.srcFrame || this.hero.frame.name),
      outfit: this.outfitLayer.shown,
      hair: { x: this.hairDrv.spring.x, y: this.hairDrv.spring.y, live: this.hairLayer.active },
      x: this.hero.x,
      y: this.hero.y,
      scale: this.baseScale,
    };
  }
  /** P03: one measured motion sample and one flight presentation per drawn fighter (both renderer paths and every animator read them) */
  readonly motionS = new MotionSampler();
  private readonly flightP = new FlightPresenter();
  flightV: FlightView = this.flightP.view;
  flightFx: FlightFx | null = null;
  hurtT = 0;
  ultFx: UltFx | null = null;
  revealFx: RevealFx | null = null;
  regalia: FormRegalia | null = null;
  power: FormPower | null = null;
  fullScale = KAI_SCALE;
  /** `state` is a read-only fighter view (see sim/fighterView): drawing never writes gameplay state */
  sync(state: FighterView, input: InputState, deltaMs = 0, reducedEffects = false) {
    this.heroMotion.trackVelocity(state, state.phase === 'running' ? Math.min(0.1, deltaMs / 1000) : 0);
    this.flightV = flightTick(
      this.flightP,
      state,
      this.motionS.view,
      state.phase === 'running' ? Math.min(0.1, deltaMs / 1000) : 0,
      reducedEffects,
      this.heroMotion.landSeen,
    );
    this.heroMotion.flightShadow(state);
    this.heroMotion.growStep(state, Math.min(0.1, deltaMs / 1000));
    this.rimLight.updateAura(state, Math.min(0.1, deltaMs / 1000));
    this.rimLight.updateStroke(state, Math.min(0.1, deltaMs / 1000), reducedEffects);
    if (state.hero !== 'kai') {
      this.others.syncHero(state, input, deltaMs, reducedEffects);
      this.syncWorld(state, deltaMs, reducedEffects);
      return;
    }
    const p = state.player;
    const dt = state.phase === 'running' || state.phase === 'dead' || state.phase === 'victory' ? Math.min(0.1, deltaMs / 1000) : 0;
    // hurt = the sim actually removed HP since the last render frame (never a proximity guess)
    const hurt = !Number.isNaN(this.lastHp) && p.hp < this.lastHp && p.hp > 0;
    this.lastHp = p.hp;
    this.hurtT = hurt ? 0.1 : Math.max(0, this.hurtT - dt);
    // actual displacement (not raw key state) decides Run, so pushing against a wall or obstacle idles; a short hold bridges frames with no sim tick
    if (Number.isNaN(this.lastX)) {
      this.lastX = p.x;
      this.lastY = p.y;
    }
    if (Math.hypot(p.x - this.lastX, p.y - this.lastY) > 0.05) this.moveHold = 0.1;
    else this.moveHold = Math.max(0, this.moveHold - dt);
    this.lastX = p.x;
    this.lastY = p.y;
    let target: { dx: number; dy: number } | null = null;
    let best = p.attackRange ** 2;
    for (const e of state.enemies) {
      const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
      if (e.hp > 0 && d <= best) {
        best = d;
        target = { dx: e.x - p.x, dy: e.y - p.y };
      }
    }
    let shot: { dx: number; dy: number } | null = null;
    for (const fx of state.impacts)
      if (fx.kind === 'shot' && fx.id > this.lastShotId) {
        this.lastShotId = fx.id;
        if (!shot) shot = { dx: (fx.targetX ?? p.x) - p.x, dy: (fx.targetY ?? p.y) - p.y };
      }
    let lunge = false;
    for (const ev of state.abilityEvents) if (ev.id > this.lastSurgeEv && ev.kind === 'surge_start') lunge = true;
    for (const ev of state.abilityEvents) this.lastSurgeEv = Math.max(this.lastSurgeEv, ev.id);
    const period = Math.max(0.16, p.attackPeriod * (p.form ? 0.75 : 1));
    this.pose = this.animator.update(
      {
        dt,
        alive: state.phase !== 'dead' && p.hp > 0,
        moving: (input.x !== 0 || input.y !== 0) && this.moveHold > 0,
        inputX: input.x,
        inputY: input.y,
        runSpeed: p.speed * (p.form === 3 ? 1.2 : p.form ? 1.16 : 1),
        lunge,
        dashing: p.dashRemaining > 0,
        dashX: p.dashDx,
        dashY: p.dashDy,
        dashRemaining: p.dashRemaining,
        hurt,
        form: p.form,
        cinema: state.cinema ? { t: state.cinema.t, dur: state.cinema.dur, commitAt: state.cinema.commitAt, to: state.cinema.to } : null,
        cast: state.cast
          ? {
              id: state.cast.id,
              kind: state.cast.kind,
              face: state.cast.face,
              t: state.cast.t,
              dur: state.cast.dur,
              dirX: state.cast.dirX,
              dirY: state.cast.dirY,
              released: state.cast.released,
              rt: state.cast.rt,
              form: state.cast.form,
            }
          : null,
        beat: this.beatKind(state, shot !== null),
        beatIdx:
          state.hero === 'kai'
            ? (state.hx.autoStep - 1 + AUTO[state.player.form as 0 | 1 | 2 | 3].beats.length) %
              AUTO[state.player.form as 0 | 1 | 2 | 3].beats.length
            : 0,
        flyT: p.flyT,
        flight: this.flightV,
        attackClock: p.attackClock,
        hasTarget: target !== null,
        targetDx: target?.dx ?? 0,
        targetDy: target?.dy ?? 0,
        shot,
      },
      period,
    );
    const set =
      this.pose.form === 'f3' && this.f3
        ? this.f3
        : this.pose.form === 'f3' && this.f2
          ? this.f2
          : this.pose.form === 'f2' && this.f2
            ? this.f2
            : this.pose.form === 'f1' && this.f1
              ? this.f1
              : this.manifests;
    const m = set[this.pose.facing];
    const fr = clipFrame(m, this.pose.clip);
    const artForm = this.pose.form === 'f3' && !this.f3 ? 'f2' : this.pose.form;
    const key = kaiTextureKey(this.pose.facing, this.pose.clip, artForm);
    if (this.hero.texture.key !== key && this.scene.textures.exists(key)) this.hero.setTexture(key);
    this.hero.setFrame(this.pose.frame);
    this.hero.setOrigin(fr.ox / fr.w, fr.oy / fr.h);
    this.liftNow = Math.round(this.flightV.lift * FLY.lift * (this.baseScale / 0.5));
    this.hero.setPosition(Math.round(p.x), Math.round(p.y + KAI_GROUND_DY) - this.liftNow);
    const dead = state.phase === 'dead' || p.hp <= 0;
    const alpha = !dead && this.pose.clip !== 'Transform' && p.invulnerable > 0 && Math.floor(state.time * 18) % 2 === 0 ? 0.86 : 1; // B08.1: i-frames never grey Kai out (was 0.56)
    const hitFlash = !dead && this.hurtT > 0; // P03: a clear white 0.1 s flash only when the sim really removed HP (a reveal's long i-frames used to paint the new form white)
    this.hero.setAlpha(alpha * this.apexFx.heroAlphaMul);
    this.hero.tintMode = Phaser.TintModes.MULTIPLY;
    this.legs.tintMode = Phaser.TintModes.MULTIPLY;
    if (hitFlash && !state.cast) {
      this.hero.setTint(0xffeef2);
      this.hero.tintMode = Phaser.TintModes.FILL;
      this.legs.setTint(0xffeef2);
      this.legs.tintMode = Phaser.TintModes.FILL;
    } else this.hero.clearTint(); // Form I is separate art (kaif1-* sheets), never a tint of the base
    // attacking while moving: the hero sprite is the upper-body layer (RunPunchUpper), the legs sprite is the leg-phase-matched RunLower layer from the same rig, drawn under it. No pixel crop.
    if (this.pose.legs !== null) {
      const lf = clipFrame(m, 'RunLower'),
        lkey = kaiTextureKey(this.pose.facing, 'RunLower', artForm);
      if (this.legs.texture.key !== lkey) this.legs.setTexture(lkey);
      this.legs.setFrame(this.pose.legs).setOrigin(lf.ox / lf.w, lf.oy / lf.h);
      this.legs
        .setPosition(this.hero.x, this.hero.y)
        .setAlpha(alpha * this.apexFx.heroAlphaMul)
        .setVisible(true);
      if (!(hitFlash && !state.cast)) this.legs.clearTint();
    } else this.legs.setVisible(false);
    this.heroMotion.hairStep(state, dt, 'kai', key, this.pose.frame, this.pose.clip, hurt, reducedEffects);
    this.heroMotion.applyMotion(state, dt, 'kai', reducedEffects, hurt, p.dashRemaining > 0, this.pose.clip, this.pose.facing);
    this.trails.ghostTrail(state, dt, this.hero.x, this.hero.y, 'kai', reducedEffects);
    for (const e of this.pose.events) {
      this.scene.events.emit('kai-form', e);
      if (e === 'form_commit' && this.pose.form === 'f2') this.flash = 0.06;
      else if (e === 'form_commit') {
        this.flash = 0.07;
        if (!reducedEffects) this.scene.cameras.main.shake(110, 0.0025);
      } // the reveal: a one-frame white-hot flash of the Form I sprite and a tiny camera kick
    }
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt);
      for (const spr of [this.hero, this.legs]) {
        spr.setTint(0xfff2cc);
        spr.tintMode = Phaser.TintModes.FILL;
      }
    } // sound hook: no licensed/original audio ships yet, an audio layer can subscribe to scene.events 'kai-form' ('form_start' | 'form_commit' | 'form_end')
    const emphasis = state.cast ? (state.cast.released ? 1 : 0.7) : p.dashRemaining > 0 ? 0.7 : 0; // heavier presence while charging, firing, throwing and dashing
    this.formFx.update(dt, this.hero.x, this.hero.y, this.baseScale / KAI_SCALE, this.pose.events, reducedEffects, emphasis);
    const dead2 = dead;
    this.hand = this.anchors
      ? handAnchorWorld(
          this.anchors,
          this.pose.form,
          this.pose.facing,
          this.pose.clip,
          this.pose.frame,
          this.hero.x,
          this.hero.y,
          this.baseScale,
        )
      : null;
    if (!this.partner || this.ownKaiFx) {
      this.abilityFx.update(dt, state, reducedEffects, this.animator.visualForm !== 'base', this.hand);
      this.kitFx.update(dt, state, reducedEffects, this.baseScale);
    }
    this.b32?.update(dt, state, reducedEffects, state.enemies.length > 45);
    const b32s = this.b32?.takeShake() ?? 0;
    if (b32s > 0 && !reducedEffects) this.scene.cameras.main.shake(100, b32s); // a Kai partner of a non-Kai runner draws their own ability layers (the first renderer draws Ren / Sora / Vex layers through heroFx)
    this.apexFx.update({
      dt,
      state,
      hero: this.hero,
      x: this.hero.x,
      y: this.hero.y,
      facing: this.pose.facing,
      reduced: reducedEffects,
      crowded: state.enemies.length > 45,
      f3: this.animator.visualForm === 'f3' && !dead2,
      moving: (input.x !== 0 || input.y !== 0) && this.moveHold > 0,
      speed: Math.hypot(p.vx, p.vy),
      dashing: p.dashRemaining > 0,
      hand: this.hand,
      events: this.pose.events,
    });
    this.cometFx.update({
      dt,
      state,
      hero: this.hero,
      x: this.hero.x,
      y: this.hero.y,
      facing: this.pose.facing,
      reduced: reducedEffects,
      crowded: state.enemies.length > 45,
      f2: this.animator.visualForm === 'f2' && !dead2 && p.form !== 3 && state.cinema?.to !== 3,
      moving: (input.x !== 0 || input.y !== 0) && this.moveHold > 0,
      speed: p.speed * (p.form ? 1.16 : 1),
      dashing: p.dashRemaining > 0,
      hand: this.hand,
      events: this.pose.events,
    });
    this.presence.update({
      dt,
      form: p.form as 0 | 1 | 2 | 3,
      on: state.hero === 'kai' && p.form > 0 && !dead2 && !state.cinema && this.hero.visible && !this.combatFx.inc.owns,
      hero: this.hero,
      srcKey: this.hairLayer.srcKey || this.hero.texture.key,
      srcFrame: this.hairLayer.srcKey ? this.hairLayer.srcFrame : this.pose.frame,
      scale: this.baseScale,
      dashing: p.dashRemaining > 0,
      casting: !!state.cast,
      reduced: reducedEffects,
      crowded: state.enemies.length > 45,
      hand: this.hand,
      running: state.phase === 'running',
    });
    this.combatFx.update({
      facing: this.pose.facing,
      srcKey: this.hairLayer.srcKey || this.hero.texture.key,
      srcFrame: this.hairLayer.srcKey ? this.hairLayer.srcFrame : this.pose.frame,
      dt,
      state,
      hero: this.hero,
      hand: this.hand,
      scale: this.baseScale,
      reduced: reducedEffects,
      running: state.phase === 'running',
      dead: dead2,
      crowded: state.enemies.length > 45,
    });
    this.heroMotion.flightFxStep(state, dt, reducedEffects);
    this.syncWorld(state, deltaMs, reducedEffects);
  }
  /** Kind of the auto beat that is about to fire (or just fired this frame), so the animator picks the matching strike clip. */
  private beatKind(state: GameState, fired: boolean): string | undefined {
    if (state.hero !== 'kai') return undefined;
    const prof = AUTO[state.player.form as 0 | 1 | 2 | 3],
      n = prof.beats.length,
      st = state.hx.autoStep;
    return prof.beats[(fired ? st - 1 + n : st) % n].kind;
  }
  renFox: RenFox | null = null;
  renVfx: RenVfx | null = null;
  soraVfx: SoraVfx | null = null;
  vexVfx: VexVfx | null = null;
  soraFx: SoraPhoenix | null = null;
  vexFx: VexFx | null = null;
  liftNow = 0;
  private readonly presence: KaiPresence;
  readonly combatFx: KaiCombatFx;
  private finisher: KaiFinisher | null = null;
  ignition: KaiIgnition | null = null;
  get kaiIgnition() {
    return this.ignition;
  }
  /** Pass D4: the one director for Kai's boss finishers (shared events, so only the first renderer draws them) */
  get kaiFinisher() {
    return this.finisher;
  }
  private syncWorld(state: GameState, deltaMs: number, reducedEffects: boolean) {
    if (this.partner) return;
    {
      const fdt = state.phase === 'running' || state.phase === 'dead' || state.phase === 'victory' ? Math.min(0.1, deltaMs / 1000) : 0;
      this.finisher ??= new KaiFinisher(this.scene);
      this.finisher.update(state, fdt, reducedEffects);
      const fs = this.finisher.takeShake();
      if (fs > 0 && !reducedEffects) this.scene.cameras.main.shake(160, fs);
    }
    this.enemies!.sync(state, deltaMs / 1000, reducedEffects);
    this.bosses!.sync(state, deltaMs / 1000, reducedEffects);
    this.rivals!.sync(state, deltaMs / 1000, reducedEffects);
    const activeOrbs = new Set<number>();
    for (const p of state.pickups) {
      activeOrbs.add(p.id);
      let orb = this.orbs.get(p.id);
      const tier = p.tier ?? (p.xp >= 3 ? 1 : 0);
      if (!orb) {
        const glow = this.scene.add
          .image(p.x, p.y, vfxKey('spark', false))
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(3.9)
          .setTint(tier === 3 ? 0xffd98a : tier === 2 ? 0xbfe8ff : 0x5fe3d6)
          .setScale([0.3, 0.4, 0.55, 0.9][tier])
          .setVisible(!reducedEffects);
        orb = { gem: this.scene.add.image(p.x, p.y, `xpgem${tier}`).setScale(0.5).setDepth(4), glow };
        this.orbs.set(p.id, orb);
      }
      const bob = Math.sin(p.age * 4 + p.id) * 3,
        fading = p.age > 38 ? (Math.sin(p.age * 18) > 0 ? 1 : 0.35) : 1; // the last seconds before a crystal fades flicker
      orb.gem.setPosition(Math.round(p.x), Math.round(p.y + bob)).setAlpha(fading);
      orb.glow.setPosition(Math.round(p.x), Math.round(p.y + bob)).setAlpha((0.55 + 0.25 * Math.sin(p.age * 5 + p.id)) * fading);
    }
    for (const [id, orb] of this.orbs)
      if (!activeOrbs.has(id)) {
        orb.gem.destroy();
        orb.glow.destroy();
        this.orbs.delete(id);
      }
  }
  enemyStats() {
    return { ...this.enemies!.stats(), boss: this.bosses!.stats() };
  }
  get heroSprite() {
    return this.hero;
  }
  destroy() {
    this.renVfx?.destroy();
    this.renVfx = null;
    this.soraVfx?.destroy();
    this.soraVfx = null;
    this.vexVfx?.destroy();
    this.vexVfx = null;
    this.finisher?.destroy();
    this.finisher = null;
    this.ignition?.destroy();
    this.ignition = null;
    this.flightFx?.destroy();
    this.flightFx = null;
    this.revealFx?.destroy();
    this.revealFx = null;
    this.ultFx?.destroy();
    this.ultFx = null;
    this.regalia?.destroy();
    this.regalia = null;
    this.power?.destroy();
    this.power = null;
    this.combatFx.destroy();
    this.presence.destroy();
    this.outfitLayer.destroy();
    this.kitFx.destroy();
    this.b32?.destroy();
    this.ashFx?.destroy();
    this.seraFx?.destroy();
    this.cometFx.destroy();
    this.apexFx.destroy();
    this.formFx.destroy();
    this.abilityFx.destroy();
    this.enemies?.destroy();
    this.bosses?.destroy();
    this.rivals?.destroy();
    this.hero.destroy();
    this.legs.destroy();
    for (const g of this.blinkGhosts) g.spr.destroy();
    this.heroFx?.destroy();
    this.renFox?.destroy();
    this.soraFx?.destroy();
    this.vexFx?.destroy();
    this.heroBody?.destroy();
    for (const g of this.ghosts) g.spr.destroy();
    for (const orb of this.orbs.values()) {
      orb.gem.destroy();
      orb.glow.destroy();
    }
    this.orbs.clear();
    this.hairLayer.destroy();
  }
}
