import { artFor } from '../../bonds/runtime';
import { installShakePolicy } from '../render/cameraKick';
import { MasteryFx } from '../render/masteryFx';
import { P03_DEFERRED } from '../render/flightFx';
import { BURN_AT, FORMS, formIdOf, landAt, revealBeat, type FormId } from '../../presentation/forms/forms';
import { isTouch } from '../../ui/touch';
import { formReveal } from '../../ui/revealStore';
import { CombatReadout } from '../render/combatReadout';
import { loadSave } from '../../sim/SaveSystem';
import { progressConfig } from '../../sim/heroProgress';
import Phaser from 'phaser';
import { isHeroId, type HeroId } from '../../content/heroes';
import { applyHero, NO_CONFIG } from '../../sim/RunConfig';
import { Simulation } from '../../sim/Simulation';
import { FixedStep } from '../../sim/FixedStep';
import type { GameBridge } from '../../bridge/GameBridge';
import { InputController } from '../input/InputController';
import { EntityRenderer } from '../render/EntityRenderer';
import { EffectsRenderer } from '../render/EffectsRenderer';
import { followPlayer, fitZoom } from '../render/CameraController';
import { planCoopCamera, splitViewports } from '../render/coopCamera';
import { REVEAL_ACCENT } from '../../presentation/rush/advancedFx';
import { Presentation } from '../render/arenaArt';
import { Ambience, ArenaHazardView, ArenaProps, createArenaFloor } from '../render/arenaWorld';
import { RemoteSimulation } from '../../net/RemoteSimulation';
import { FamiliarLayer } from '../render/familiarFx';
import { blankPartnerView, partnerView } from '../../net/snapshot';
import type { GameState, InputState } from '../../sim/GameState';
import { slotPlayer } from '../../sim/CoopSystem';
import { FighterProjection } from '../../sim/fighterView';
import { RING_TINT, formKey } from '../render/contourFilter';
import { B22Overlay } from '../render/realmWorld';
import { RealmProps } from '../render/realm/RealmProps';
import { createRealmFloor } from '../render/realm/realmFloor';
import { ARENAS as ARENA_DEFS, type ArenaId } from '../../content/arenas';
import { ArenaMarks } from '../render/arenaMarks';
import { LfLayer } from '../render/livingFractures';
import { OdysseyLayer } from '../render/odysseyLayer';
import { loadClassicSet, loadOdysseyShared } from '../render/odysseyWorld';
import { spawnEvent } from '../../sim/LivingFractures';
import { LightLayer } from '../render/lightLayer';
import { WorldFeel } from '../render/worldFeel';
import { TechFx } from '../render/techFx';
import { DodgeFx } from '../render/dodgeFx';
import { EvoFx } from '../render/evoFx';
import { DebugOverlay } from '../render/debugOverlay';
import { startEncounter, spawnBoss } from '../../sim/BossAiSystem';
import { addEnemy } from '../../sim/EntityRegistry';
import { ENEMIES, isBoss as isBossKind, type MobKind } from '../../content/enemies';
import { damageEnemy } from '../../sim/CombatSystem';
import { sharedAbilityAudio, type AbilityAudio } from '../audio/abilityAudio';
import type { B21Sound } from '../audio/soundCatalog';
/** presentation hold after the finale boss falls (render time only; the sim is already in the victory phase) */
const VICTORY_CELEBRATE_MS = 1800,
  VICTORY_RESULTS_MS = 4300;
const SLOWMO = { dodgeMs: 460, dodgeK: 0.28 } as const;
/** Kai's ultimate cinematic: push-in over the first beat, a slow creep while the strikes land, a short freeze on every strike, freeze + slow-motion + flash on the cannon, and a snap out past neutral. */
const ULT_CINEMA = {
  pushT: 0.45,
  push: 1.14,
  creep: 0.04,
  cannonT: 1.7,
  release: 0.96,
  dim: 0.34,
  strikeStopMs: 55,
  cannonStopMs: 130,
  cannonSlowMs: 380,
  cannonSlowK: 0.4,
} as const;
export class ArenaScene extends Phaser.Scene {
  private simulation!: Simulation;
  private controller!: InputController;
  private entityRenderer!: EntityRenderer;
  private partnerRenderer: EntityRenderer | null = null;
  private readonly views = [new FighterProjection(), new FighterProjection()];
  private pview: GameState | null = null;
  private partnerHero: HeroId | null = null;
  private fx!: EffectsRenderer;
  private presentation!: Presentation;
  private fixed = new FixedStep();
  private readout: CombatReadout | null = null;
  private publishClock = 0;
  private offerSig = '';
  private calmed = false;
  private victoryClock = -1;
  private celebrated = false;
  private disposed = false;
  private debug: DebugOverlay | null = null;
  private props: ArenaProps | null = null;
  private ambience: Ambience | null = null;
  private hazardView: ArenaHazardView | null = null;
  private audio: AbilityAudio | null = null;
  private marks: ArenaMarks | null = null;
  private floorLights: LightLayer | null = null;
  private evoFx: EvoFx | null = null;
  private readonly onCue = (name: B21Sound, vol?: number, rate?: number) => {
    this.audio?.cue(name, vol ?? 1, rate ?? 1);
  };
  private readonly unlockAudio = () => {
    void this.audio?.unlock();
  };
  private hitstopLeft = 0;
  /** a short presentation slow-motion (a perfect dodge, the ultimate's release): solo local runs only, the sim just receives scaled ticks */
  private slowLeft = 0;
  private slowK = 1;
  private slowCur = 0;
  private ultCur = 0;
  /** Reduced Effects setting OR the OS-level prefers-reduced-motion request: both calm the presentation (never the simulation). */
  private get reduced() {
    return this.bridge.calm();
  }
  private lastPtrX = NaN;
  private lastPtrY = NaN;
  private lastInput: InputState = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false };
  constructor(
    private readonly bridge: GameBridge,
    private readonly seed: number,
    private arena: ArenaId = 'gloam',
  ) {
    super({ key: 'ArenaScene' });
  }
  create() {
    const net = this.bridge.getNet();
    this.simulation = net
      ? (new RemoteSimulation(net, this.seed, this.arena) as unknown as Simulation)
      : new Simulation(
          this.seed,
          this.arena,
          this.bridge.getUnlocks().cometheart,
          !!this.bridge.getUnlocks().stillfire,
          this.bridge.getRunConfig(),
        );
    this.bridge.putBack(this.simulation);
    const applyZoom = () => this.cameras.main.setZoom(fitZoom(this.scale.width, this.scale.height));
    applyZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, applyZoom);
    installShakePolicy(this.cameras.main, {
      reduced: () => this.reduced,
      shared: () => {
        const st = this.simulation.state as unknown as { party?: unknown; partner?: unknown };
        return !!st.party || !!st.partner;
      },
      strength: () => this.bridge.getSettings().effects,
    });
    this.time.delayedCall(1500, () => {
      const later = (this.registry.get(P03_DEFERRED) ?? []) as [string, string][];
      let queued = 0;
      for (const [k, u] of later)
        if (!this.textures.exists(k)) {
          this.load.image(k, u);
          queued++;
        }
      if (queued) this.load.start();
    }); // after the first frames, so decoding never delays the HUD
    this.createArena();
    this.entityRenderer = new EntityRenderer(this);
    this.fx = new EffectsRenderer(this);
    this.worldFeel = new WorldFeel(this);
    this.readout = new CombatReadout(this);
    this.fams = new FamiliarLayer(this);
    this.controller = new InputController(
      () => this.bridge.togglePause(),
      () => {
        if (this.bridge.getSettings().pauseOnBlur) this.bridge.pause();
      },
      () => this.bridge.pause(),
    );
    {
      const hp = this.bridge.getPartner();
      if (hp) {
        const sv = loadSave();
        this.simulation.joinPartner(
          {
            ...NO_CONFIG,
            hero: hp,
            ...progressConfig(sv, hp),
            ...(this.simulation.state.plan.bondArts ? { bondArt: artFor(hp) ?? undefined } : {}),
          },
          'local',
          ['P1', 'P2'],
        );
        this.controller.coop = true;
      }
    }
    this.bridge.bind(this.simulation);
    this.bridge.setInjector(code => this.controller?.inject(code));
    this.bridge.setTouch(this.controller);
    this.audio = sharedAbilityAudio();
    this.events.on('b21-cue', this.onCue);
    this.audio?.setMuted(this.bridge.getSettings().mute);
    window.addEventListener('keydown', this.unlockAudio);
    window.addEventListener('pointerdown', this.unlockAudio);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.dispose());
    window.dispatchEvent(new CustomEvent('kyntraze-ready'));
    this.game.events.once(Phaser.Core.Events.DESTROY, () => this.dispose());
    // QA-only escape hatch: dev server AND explicit ?qa=1; never a shipping cheat.
    const qs = new URLSearchParams(window.location.search);
    if (import.meta.env.DEV && qs.get('qa') === '1') {
      if (qs.get('form3') === '1') {
        const st = this.simulation.state;
        st.cometUnlocked = true;
        st.apexUnlocked = true;
        st.apexGate = 0;
        st.player.drive = 100;
      } // QA / owner route: Cometheart + Stillfire Apex unlocked, no time gate, Drive full (F = tap the selected form, hold F to choose)
      if (qs.get('form2') === '1') {
        const st = this.simulation.state;
        st.cometUnlocked = true;
        st.player.drive = 100;
      } // QA / owner route: Cometheart unlocked and Drive full (F awakens it)
      {
        const qh = qs.get('hero');
        if (isHeroId(qh)) {
          const st = this.simulation.state,
            asc = qs.get('ascend') === '1';
          applyHero(st, qh, asc || st.heroFormUnlocked);
          if (asc) {
            st.player.drive = 100;
            if (qh === 'vex') {
              st.b22.vex.forms = [true, true];
              st.heroFormUnlocked = true;
            }
          }
        }
      } // B19 QA / owner route: ?qa=1&hero=ren|sora[&ascend=1] (form unlocked, Drive full, F awakens it)
      if (qs.get('debug') === 'hit') this.debug = new DebugOverlay(this);
      const enc = qs.get('encounter');
      if (enc) startEncounter(this.simulation.state, enc as Parameters<typeof startEncounter>[1]);
      (
        window as Window & {
          __KYNT_QA__?: {
            grantXp: (offers?: string[]) => void;
            heroPose: () => unknown;
            heroScreen: () => { x: number; y: number };
            setHeroScale: (n: number) => void;
            sim: () => unknown;
            spawn: (kind: string, dx?: number, dy?: number) => void;
            enemyStats: () => unknown;
            encounter: (id: string) => void;
            arenaHazard: () => void;
            scene: () => unknown;
            hand: () => unknown;
            form: () => unknown;
            fxOrigin: () => unknown;
            audio: () => unknown;
          };
        }
      ).__KYNT_QA__ = {
        grantXp: (offers?: string[]) => this.bridge.debugGrantXp(offers as never),
        heroPose: () => this.entityRenderer.debugPose(),
        heroScreen: () => {
          const c = this.cameras.main,
            q = this.simulation.state.player,
            r = this.game.canvas.getBoundingClientRect(),
            k = r.width / this.scale.width;
          return {
            x: r.left + r.width / 2 + (q.x - c.midPoint.x) * c.zoom * k,
            y: r.top + r.height / 2 + (q.y - 40 - c.midPoint.y) * c.zoom * k,
          };
        },
        hand: () => this.entityRenderer.handAnchor(),
        form: () => this.entityRenderer.heroMotion.formStats(),
        fxOrigin: () => this.entityRenderer.fxOrigin(),
        audio: () => ({
          state: this.audio?.state ?? 'none',
          loaded: this.audio?.loaded ?? 0,
          active: this.audio?.activeVoices ?? 0,
          started: [...(this.audio?.started ?? [])],
          cue: this.audio?.music?.cue ?? null,
          musicLog: [...(this.audio?.music?.log ?? [])],
          volume: this.audio?.volume,
        }),
        setHeroScale: (n: number) => this.entityRenderer.setHeroScale(n),
        sim: () => this.simulation.state,
        spawn: (kind: string, dx = 120, dy = 0) => {
          const st = this.simulation.state;
          if (isBossKind(kind as never)) {
            const b = spawnBoss(st, kind as never);
            if (b) {
              st.player.x = b.x - dx;
              st.player.y = b.y - dy;
            }
            return;
          }
          const d = ENEMIES[kind as MobKind];
          addEnemy(st, {
            kind: kind as MobKind,
            x: st.player.x + dx,
            y: st.player.y + dy,
            hp: d.hp,
            maxHp: d.hp,
            radius: d.radius,
            speed: 0,
            damage: 0,
            touchCooldown: 0,
            attackCd: 99,
            aimX: -1,
            aimY: 0,
            mode: 'move',
            stepId: 'qa',
          } as never);
        },
        enemyStats: () => this.entityRenderer.enemyStats(),
        scene: () => this,
        arenaHazard: () => {
          this.simulation.state.arenaHazard.nextAt = this.simulation.state.time;
        },
        encounter: (id: string) => startEncounter(this.simulation.state, id as Parameters<typeof startEncounter>[1]),
      };
      (window as unknown as { __KYNT_QA__: Record<string, unknown> }).__KYNT_QA__.lfSpawn = (kind: string, dx = 260, dy = 0) => {
        const st = this.simulation.state;
        return spawnEvent(st, kind as never, { x: st.player.x + dx, y: st.player.y + dy })?.id ?? null;
      };
      (window as unknown as { __KYNT_QA__: Record<string, unknown> }).__KYNT_QA__.killBoss = (kind: string) => {
        const b = this.simulation.state.enemies.find(e => e.kind === kind && e.hp > 0);
        if (b) {
          if (b.ai) b.ai.invuln = false;
          damageEnemy(this.simulation.state, b, 1e9);
        }
      };
    }
  }
  /** B55 Odyssey: the world swap. `worldIx` is the stage epoch the visible world was built for; a stage change destroys the old arena's objects, loads the next realm's art, rebuilds, and only then answers the ready handshake. */
  private floorImg: Phaser.GameObjects.Image | null = null;
  private oLayer: OdysseyLayer | null = null;
  private worldIx = 0;
  private swapping = false;
  private destroyWorld() {
    this.floorImg?.destroy();
    this.floorImg = null;
    this.props?.destroy();
    this.props = null;
    this.realmProps?.destroy();
    this.realmProps = null;
    this.ambience?.destroy();
    this.ambience = null;
    this.hazardView?.destroy();
    this.hazardView = null;
    this.marks?.destroy();
    this.marks = null;
  }
  private buildWorld() {
    const proc = !!ARENA_DEFS[this.arena].procedural;
    if (proc) {
      this.floorImg = createRealmFloor(this, this.arena);
      this.realmProps = new RealmProps(this, this.arena);
    } else {
      this.floorImg = createArenaFloor(this, this.arena);
      this.props = new ArenaProps(this, this.arena);
      this.ambience = new Ambience(this, this.arena);
      this.hazardView = new ArenaHazardView(this);
    }
    this.marks = new ArenaMarks(this, this.arena);
  }
  private async swapWorld(ix: number, arena: ArenaId) {
    this.swapping = true;
    this.destroyWorld();
    try {
      await loadOdysseyShared(this);
      await loadClassicSet(this, arena, null);
    } catch {
      /* a missing realm file leaves the procedural fallback; the sim's ready timeout bounds the wait */
    }
    if (this.disposed) return;
    this.arena = arena;
    this.buildWorld();
    this.worldIx = ix;
    this.swapping = false;
    this.bridge.odyReadyAll(ix);
  }
  private fams: FamiliarLayer | null = null;
  private lfLayer: LfLayer | null = null;
  private b22: B22Overlay | null = null;
  private realmProps: RealmProps | null = null;
  private createArena() {
    const proc = !!ARENA_DEFS[this.arena].procedural;
    if (proc) {
      this.floorImg = createRealmFloor(this, this.arena);
      this.realmProps = new RealmProps(this, this.arena);
    } else {
      this.floorImg = createArenaFloor(this, this.arena);
      this.props = new ArenaProps(this, this.arena);
      this.ambience =
        import.meta.env.DEV && new URLSearchParams(window.location.search).get('noamb') === '1' ? null : new Ambience(this, this.arena);
      this.hazardView = new ArenaHazardView(this);
    }
    this.b22 = new B22Overlay(this);
    this.lfLayer = new LfLayer(this);
    this.marks = new ArenaMarks(this, this.arena);
    this.floorLights = new LightLayer(this);
    this.evoFx = new EvoFx(this);
    this.presentation = new Presentation(this);
  }
  update(_time: number, delta: number) {
    if (this.disposed || !this.simulation) return;
    // Sample action key presses per authoritative simulation tick so 120Hz displays
    // cannot swallow a dash/Q/F press on a frame without a fixed step.
    {
      const ptr = this.input.activePointer,
        w = this.cameras.main.getWorldPoint(ptr.x, ptr.y),
        pl = this.simulation.state.player,
        dx = w.x - pl.x,
        dy = w.y - (pl.y + 6),
        d = Math.hypot(dx, dy),
        moved = ptr.x !== this.lastPtrX || ptr.y !== this.lastPtrY || ptr.isDown;
      this.lastPtrX = ptr.x;
      this.lastPtrY = ptr.y;
      this.controller.setPointerAim(d > 14 && !isTouch() ? { x: dx / d, y: dy / d, d } : null, moved && !isTouch());
      this.controller.selectorOpen = pl && this.simulation.state.selector.open;
    } // B13: Silver Rift aim
    let simDelta = delta;
    if (this.hitstopLeft > 0) {
      this.hitstopLeft -= delta;
      simDelta = 0;
      this.controller.hold();
    } else if (this.slowLeft > 0) {
      this.slowLeft -= delta;
      simDelta = delta * this.slowK;
    } // B12: a visual hit-stop is just skipped sim ticks (the sim itself is never slowed or edited)
    {
      const od = this.simulation.state.odyssey;
      if (od) {
        if (!this.oLayer) {
          this.oLayer = new OdysseyLayer(this);
          void loadOdysseyShared(this);
        }
        if (od.ix !== this.worldIx && !this.swapping) void this.swapWorld(od.ix, od.node.arena as ArenaId);
      }
    }
    this.fixed.tick(simDelta, dt => {
      this.lastInput = this.controller.read();
      if (this.simulation.state.party) this.simulation.step(dt, this.lastInput, this.controller.readP2());
      else this.simulation.step(dt, this.lastInput);
    });
    const s = this.simulation.state;
    this.cameras.main.setZoom(fitZoom(this.scale.width, this.scale.height) * this.entityRenderer.cameraZoom() * this.ultCinema(s, delta));
    {
      const P = s.party;
      if (P) this.coopCamera(s);
      else {
        this.setSplit(false);
        followPlayer(this.cameras.main, s.player.x, s.player.y);
      }
    }
    const twoFighters = !!s.party || !!(s as unknown as { partner?: unknown }).partner;
    this.entityRenderer.sync(
      this.views[0].of(s, 0, twoFighters),
      this.lastInput,
      simDelta === 0 && s.phase === 'running' ? 0 : this.slowLeft > 0 ? simDelta : delta,
      this.reduced,
    ); // each fighter's renderer draws a read-only view holding only that fighter's effects
    this.hitstopLeft = Math.max(this.hitstopLeft, this.entityRenderer.takeHitstop());
    this.formMoment(s, delta);
    this.formHeard(s);
    this.watchSlowmo(s);
    for (const ev of s.b22.ev) {
      if (ev.id <= this.revealCur) continue;
      this.revealCur = ev.id;
      const a = REVEAL_ACCENT[ev.kind];
      if (a && !this.reduced) {
        if (a.shake > 0) this.cameras.main.shake(a.shakeMs, a.shake);
        if (a.flash) this.cameras.main.flash(a.flash.ms, ...a.flash.rgb, true);
      }
    }
    (this.maFx ??= new MasteryFx(this)).update(s, this.reduced, this.audio, Math.min(0.05, delta / 1000), this.entityRenderer.heroSprite);
    (this.dodgeFx ??= new DodgeFx(this)).update(
      s,
      Math.min(0.05, (this.slowLeft > 0 ? simDelta : delta) / 1000),
      this.reduced,
      this.entityRenderer.heroSprite,
    );
    (this.techFx ??= new TechFx(this)).update(s, Math.min(0.05, (this.slowLeft > 0 ? simDelta : delta) / 1000), this.reduced);
    if (s.phase === 'dead' && this.entityRenderer.deathPresented()) this.bridge.markDeathShown();
    const hp = this.entityRenderer.debugPose(),
      k0 = formKey(s.hero, s.player.form) ?? (s.hero === 'kai' && s.hx.kk?.surge ? 'surge' : null);
    this.presentation.update(s, hp.x, hp.y + (hp.lift ?? 0), hp.visualForm !== 'base', this.reduced, k0 ? RING_TINT[k0] : null);
    if (s.party) {
      this.partnerRenderer ??= new EntityRenderer(this, true, s.party.slots[1].bag.hero === 'kai');
      const d = s.party.slots[1].down,
        in1 = s.party.slots[1].input,
        pr = this.partnerRenderer,
        v1 = this.views[1].of(s, 1);
      pr.sync(v1, in1, simDelta === 0 && s.phase === 'running' ? 0 : delta, this.reduced);
      const q = pr.debugPose(),
        k = formKey(v1.hero, v1.player.form);
      this.presentation.partner(q.x, q.y, k ? RING_TINT[k] : 0xbff4ff, true, d.downed);
    } else {
      const np = (s as unknown as { partner?: { hero: HeroId; down: { downed: boolean } } }).partner;
      if (np && this.simulation instanceof RemoteSimulation) {
        // online: the other player is drawn by the same hero pipeline, from a read-only view of their server state
        if (this.partnerHero !== np.hero) {
          this.partnerRenderer?.destroy();
          this.partnerRenderer = null;
          this.partnerHero = np.hero;
        }
        this.partnerRenderer ??= new EntityRenderer(this, true, np.hero === 'kai');
        this.pview ??= blankPartnerView(s.seed, s.arenaId);
        const dt = (simDelta === 0 && s.phase === 'running' ? 0 : delta) / 1000,
          pv = partnerView(s, this.pview, np, dt),
          pr = this.partnerRenderer;
        pr.sync(
          pv.view,
          { x: pv.moveX * (pv.moveX || pv.moveY ? 1 : 0), y: pv.moveY, dash: false, q: false, f: false, beam: false, sphere: false },
          dt * 1000,
          this.reduced,
        );
        const q = pr.debugPose(),
          k = formKey(pv.view.hero, pv.view.player.form);
        this.presentation.partner(q.x, q.y, k ? RING_TINT[k] : 0xbff4ff, true, np.down.downed);
      } else {
        this.pview = null;
        this.partnerHero = null;
        this.presentation.partner(0, 0, 0, false, false);
      }
    }
    this.oLayer?.update(s, s.phase === 'running' ? delta / 1000 : 0, this.reduced);
    this.fams?.update(s, s.phase === 'running' && simDelta > 0 ? delta / 1000 : 0, this.reduced);
    this.b22?.update(s, s.phase === 'running' ? delta / 1000 : 0, this.reduced);
    this.lfLayer?.update(s, s.phase === 'running' ? delta / 1000 : 0, this.reduced);
    this.props?.update(s, this.time.now / 1000);
    this.ambience?.update(this.time.now / 1000, this.reduced);
    this.hazardView?.sync(s, s.phase === 'running' ? delta / 1000 : 0, this.reduced);
    this.marks?.update(s, delta / 1000, this.reduced);
    this.floorLights?.update(s, delta / 1000, this.reduced);
    this.evoFx?.update(s, delta / 1000, this.reduced);
    if (s.phase === 'victory') {
      // the Seraph's death is staged for ~2.8 s (suspension, shimmer, dissolve): the gold celebration waits for the shimmer and the results screen for the end of the dissolve
      if (this.victoryClock < 0) {
        this.victoryClock = 0;
        this.celebrated = false;
      }
      this.victoryClock += delta;
      if (!this.celebrated && this.victoryClock >= VICTORY_CELEBRATE_MS) {
        this.celebrated = true;
        this.celebrate(s.player.x, s.player.y);
      }
      if (this.victoryClock > VICTORY_RESULTS_MS) this.bridge.markVictoryShown();
    } else this.victoryClock = -1;
    this.debug?.draw(s);
    this.fx.render(s, this.reduced);
    if (this.worldFeel) this.worldFeel.grade.strength = this.bridge.getSettings().effects;
    this.worldFeel?.update(
      s,
      Math.min(0.05, (simDelta === 0 && s.phase === 'running' ? 0 : delta) / 1000),
      this.reduced,
      twoFighters || this.splitOn,
    );
    this.readout?.update(s, s.phase === 'running' && simDelta > 0 ? delta / 1000 : 0, this.reduced);
    this.audio?.setMuted(this.bridge.getSettings().mute);
    this.audio?.sync(s);
    this.publishClock += delta;
    if (twoFighters && !this.calmed) {
      this.calmed = true;
      const cam = this.cameras.main,
        orig = cam.shake.bind(cam);
      cam.shake = ((ms?: number, k?: number | Phaser.Math.Vector2, force?: boolean) =>
        orig(Math.min(ms ?? 100, 90), typeof k === 'number' ? Math.min(k * 0.3, 0.0012) : k, force)) as typeof cam.shake;
    } // co-op: two fighters' hits stack into constant shaking, so every camera shake is softened
    const sig = s.phase === 'upgrade' ? this.bridge.offerSignature() : '';
    if (
      ((s.phase === 'running' || s.phase === 'odyssey') && this.publishClock >= 100) ||
      this.bridge.snapshot().phase !== s.phase ||
      (s.phase === 'upgrade' && sig !== this.offerSig)
    ) {
      this.publishClock = 0;
      this.offerSig = sig;
      this.bridge.publish();
    }
  }
  private maFx: MasteryFx | null = null;
  worldFeel: WorldFeel | null = null;
  private dodgeFx: DodgeFx | null = null;
  private techFx: TechFx | null = null;
  /** A perfect dodge drops the world to a crawl for a beat; the ultimate's release holds a heavier freeze. Never online or in co-op (one shared clock). */
  private watchSlowmo(s: Simulation['state']) {
    for (const ev of s.abilityEvents) {
      if (ev.id <= this.slowCur) continue;
      this.slowCur = ev.id;
      if (s.party || this.simulation instanceof RemoteSimulation || s.phase !== 'running') continue;
      if (ev.kind === 'kai_dodge' || ev.kind === 'hero_dodge') {
        this.slowLeft = Math.max(this.slowLeft, SLOWMO.dodgeMs);
        this.slowK = SLOWMO.dodgeK;
      }
    }
    for (const ev of s.b22.ev) {
      if (ev.id <= this.ultCur) continue;
      this.ultCur = ev.id;
      if (s.hero !== 'kai' || s.party || this.simulation instanceof RemoteSimulation || s.phase !== 'running' || s.b22.ult.act?.variant)
        continue;
      if (ev.kind === 'ult_strike') this.hitstopLeft = Math.max(this.hitstopLeft, ULT_CINEMA.strikeStopMs);
      else if (ev.kind === 'ult_cannon') {
        this.hitstopLeft = Math.max(this.hitstopLeft, ULT_CINEMA.cannonStopMs);
        this.slowLeft = ULT_CINEMA.cannonSlowMs;
        this.slowK = ULT_CINEMA.cannonSlowK;
        if (!this.reduced) this.cameras.main.flash(160, 255, 244, 228, true);
      }
    }
  }
  private paintFor = '';
  private paintLeft = 0;
  private paintForm = -1;
  private heardForm = 0;
  private burnHeard = 9;
  /** The sound of a transformation: air and a rising note as the painting opens, a floor drop with a crack as the hero lands (deeper and longer in higher forms), a warning when Drive runs low, and the light going out. */
  private formSound(what: 'paint' | 'land' | 'burn' | 'out', id: FormId | null) {
    const k = id ? FORMS[id].tier : 1,
      rate = 1.16 - 0.12 * k;
    if (what === 'paint') {
      this.audio?.accent('form_paint', 0.75, rate);
      this.audio?.accent('form_paint_hi', 0.6, rate);
    } else if (what === 'land') {
      this.audio?.accent('form_drop', 0.7 + 0.1 * k, rate);
      this.audio?.accent('form_crack', 0.6 + 0.08 * k, rate);
      if (k > 1) this.audio?.accent('form_shine', 0.4 + 0.1 * k, k > 2 ? 0.8 : 1);
    } else this.audio?.accent(what === 'burn' ? 'form_burn' : 'form_out', what === 'burn' ? 0.5 : 0.75, 1);
  }
  private formHeard(s: Simulation['state']) {
    const c = s.cinema,
      to = c ? formIdOf(s.hero, c.to) : null,
      now = (c && to && revealBeat(c, FORMS[to].tier) !== 'land') || this.paintLeft > 80 ? this.heardForm : s.player.form;
    if (now !== this.heardForm) {
      if (now) this.formSound('land', formIdOf(s.hero, now));
      else if (s.phase === 'running') this.formSound('out', null);
      this.heardForm = now;
      this.burnHeard = 0;
    }
    const step = !now ? 9 : s.player.drive < BURN_AT * 0.4 ? 2 : s.player.drive < BURN_AT ? 1 : 0;
    if (now && step > this.burnHeard) this.formSound('burn', null);
    this.burnHeard = step;
  }
  private readonly painted = new Set<string>();
  /** Puts the painted reveal on screen at the right beat: on the sim's frozen clock when there is one; a form that starts at once holds the picture for a moment (solo) or shows a slim band over the fight (co-op). */
  private formMoment(s: Simulation['state'], delta: number) {
    const c = s.cinema,
      form = s.player.form,
      was = this.paintForm;
    this.paintForm = form;
    if (c) {
      const id = formIdOf(s.hero, c.to);
      if (!id) return;
      const beat = revealBeat(c, FORMS[id].tier);
      if (beat === 'gather') this.paintFor = '';
      else if (beat === 'paint' && this.paintFor !== id) {
        this.paintFor = id;
        this.painted.add(id);
        this.formSound('paint', id);
        formReveal.show(id, c.first ? 'full' : 'band', this.reduced);
      } else if (this.paintFor === id && c.t >= landAt(c) - 0.13) formReveal.leave();
      return;
    }
    if (this.paintLeft > 0) {
      this.paintLeft -= delta;
      if (this.paintLeft <= 0 || form === 0) {
        this.paintLeft = 0;
        formReveal.leave();
      }
    } else if (this.paintFor) {
      this.paintFor = '';
      formReveal.leave();
    }
    const id = formIdOf(s.hero, form);
    if (!id || was < 0 || was === form || s.phase !== 'running') return;
    const seen = this.painted.has(id),
      again = seen || was > 0,
      together = !!s.party || this.simulation instanceof RemoteSimulation;
    if (was > 0 && seen && !together) return;
    this.painted.add(id);
    this.paintLeft = together ? 700 : again ? 460 : 980;
    this.formSound('paint', id);
    formReveal.show(id, together ? 'slim' : again ? 'band' : 'full', this.reduced);
    if (!together) this.hitstopLeft = Math.max(this.hitstopLeft, this.paintLeft - 60);
  }
  private ultZ = 1;
  private ultDim: Phaser.GameObjects.Graphics | null = null;
  private ultDimA = 0;
  /** Celestial Dragonbreaker as a cinematic (Kai's standard ultimate, solo): the camera pushes in while the strikes land, the arena floor dims around him, and the cannon snaps the frame back out. Returns the zoom factor. */
  private ultCinema(s: Simulation['state'], delta: number): number {
    const a = s.b22.ult.act,
      on = s.hero === 'kai' && !!a && !a.variant && !s.party && !this.reduced,
      dt = Math.min(0.05, delta / 1000);
    let z = 1,
      dim = 0;
    if (on && a) {
      const t = a.t,
        e = (u: number) => u * u * (3 - 2 * u),
        C = ULT_CINEMA;
      if (t < C.pushT) {
        z = 1 + (C.push - 1) * e(t / C.pushT);
        dim = C.dim * e(t / C.pushT);
      } else if (t < C.cannonT) {
        z = C.push + (C.creep * (t - C.pushT)) / (C.cannonT - C.pushT);
        dim = C.dim;
      } else {
        z = C.release;
        dim = 0;
      }
    }
    const k = z < this.ultZ && on && a && a.t >= ULT_CINEMA.cannonT ? 1 : 1 - Math.exp(-dt * 7);
    this.ultZ += (z - this.ultZ) * k;
    this.ultDimA += (dim - this.ultDimA) * (1 - Math.exp(-dt * (dim > this.ultDimA ? 5 : 9)));
    if (this.ultDimA > 0.005) {
      const g = (this.ultDim ??= this.add.graphics().setScrollFactor(0).setDepth(3.35));
      g.clear();
      g.fillStyle(0x02040a, this.ultDimA);
      g.fillRect(-4000, -4000, 8000, 8000);
      g.setVisible(true);
    } else this.ultDim?.setVisible(false);
    return this.ultZ;
  }
  private revealCur = 0;
  private cam2: Phaser.Cameras.Scene2D.Camera | null = null;
  private splitOn = false;
  /** Shared view while close; automatic left/right split (one camera per fighter) when far apart, with hysteresis. */
  private coopCamera(s: Simulation['state']) {
    const o = slotPlayer(s, 1),
      d = Math.hypot(s.player.x - o.x, s.player.y - o.y),
      W = this.scale.width,
      H = this.scale.height,
      plan = planCoopCamera(this.splitOn, d, this.bridge.getSettings().coopSplit, W),
      cam = this.cameras.main,
      zoom = this.entityRenderer.cameraZoom();
    this.setSplit(plan.split);
    if (!plan.split) {
      cam.setZoom(fitZoom(W, H) * zoom * plan.zoomFactor);
      followPlayer(cam, (s.player.x + o.x) / 2, (s.player.y + o.y) / 2);
      return;
    }
    const v = splitViewports(W, H),
      c2 = this.cam2!;
    cam.setViewport(v.left.x, v.left.y, v.left.w, v.left.h);
    c2.setViewport(v.right.x, v.right.y, v.right.w, v.right.h);
    const z = fitZoom(v.left.w, v.left.h) * zoom;
    cam.setZoom(z);
    c2.setZoom(z);
    followPlayer(cam, s.player.x, s.player.y);
    followPlayer(c2, o.x, o.y);
  }
  private setSplit(on: boolean) {
    if (on === this.splitOn) return;
    this.splitOn = on;
    if (on) {
      this.cam2 ??= this.cameras.add(0, 0, 1, 1, false, 'p2cam');
      this.cam2.setVisible(true).setBackgroundColor('#101a29');
      this.cam2.setRoundPixels(true);
    } else {
      this.cam2?.setVisible(false);
      this.cameras.main.setViewport(0, 0, this.scale.width, this.scale.height);
    }
  }
  /** Finale beat: a white-gold flash, a camera kick and three expanding gold shock rings from Kai (rings only with effects on). */
  private celebrate(x: number, y: number) {
    const reduced = this.reduced;
    if (reduced) return;
    this.cameras.main.flash(600, 255, 232, 170);
    this.cameras.main.shake(380, 0.004);
    for (let i = 0; i < 3; i++) {
      const ring = this.add
        .circle(x, y + 10, 14)
        .setStrokeStyle(4 - i, i === 1 ? 0x9ff7ff : 0xffd98a, 0.8)
        .setFillStyle(0, 0)
        .setDepth(30)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.2);
      this.tweens.add({
        targets: ring,
        scale: 18 + i * 5,
        alpha: 0,
        duration: 1200 + i * 300,
        delay: i * 260,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });
    }
  }
  private dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.scale.off(Phaser.Scale.Events.RESIZE);
    formReveal.clear();
    this.worldFeel?.destroy();
    this.worldFeel = null;
    this.bridge.setTouch(null);
    this.bridge.setInjector(null); // the bridge outlives the run (App keeps it until the next one): its injector must not keep this scene and its game alive
    this.events.off('b21-cue', this.onCue);
    window.removeEventListener('keydown', this.unlockAudio);
    window.removeEventListener('pointerdown', this.unlockAudio);
    this.audio?.dispose();
    this.controller?.destroy();
    this.maFx?.destroy();
    this.maFx = null;
    this.dodgeFx?.destroy();
    this.dodgeFx = null;
    this.techFx?.destroy();
    this.techFx = null;
    this.entityRenderer?.destroy();
    this.partnerRenderer?.destroy();
    this.partnerRenderer = null;
    this.fx?.destroy();
    this.fams?.destroy();
    this.readout?.destroy();
    this.presentation?.destroy();
    this.debug?.destroy();
    this.props?.destroy();
    this.realmProps?.destroy();
    this.oLayer?.destroy();
    this.floorImg = null;
    this.b22?.destroy();
    this.lfLayer?.destroy();
    this.ambience?.destroy();
    this.hazardView?.destroy();
    this.marks?.destroy();
    this.floorLights?.destroy();
    this.evoFx?.destroy();
    this.bridge.unbind();
    delete (window as Window & { __KYNT_QA__?: unknown }).__KYNT_QA__;
  }
}
