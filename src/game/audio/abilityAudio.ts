import { HeroVoice } from './HeroVoice';
import { FoeVoice } from './FoeVoice';
import { registerHeroAudio, HERO_AUDIO, HERO_ZAP, musicArena } from './heroAudio';
import {
  UI_SOUNDS,
  TRIM,
  ABILITY_SOUNDS,
  soundUrl,
  ENEMY_SOUNDS,
  enemySoundUrl,
  BOSS_SOUNDS,
  bossSoundUrl,
  ARENA_SOUNDS,
  arenaSoundUrl,
  COMBAT_SOUNDS,
  combatSoundUrl,
  B21_SOUNDS,
  b21SoundUrl,
  uiSoundUrl,
  type UiSound,
  type B21Sound,
  B21_MIX,
  type AbilitySound,
  type EnemySound,
  type BossSound,
  type ArenaSound,
  type CombatSound,
  type HeroSound,
  ENEMY_MIX,
  BOSS_MIX,
  COMBAT_MIX,
  FEEL_MIX,
  COUNTER_VOICE,
} from './soundCatalog';
import { streakMark } from '../../sim/Streak';
import type { GameState } from '../../sim/GameState';
import { RunMusic } from './RunMusic';
import { MusicDirector, STINGERS, type MusicCue } from './music';
import { TechVoice } from './techVoice';
import { UPGRADES } from '../../content/upgrades';

/** Minimal slice of the Web Audio API the ability sounds need; real code passes a browser AudioContext, tests pass a fake. */
export interface GainLike {
  gain: { value: number; setTargetAtTime(v: number, t: number, tc: number): void };
  connect(n: unknown): void;
  disconnect(): void;
}
export interface SourceLike {
  buffer: unknown;
  playbackRate: { value: number };
  onended: (() => void) | null;
  connect(n: unknown): void;
  start(when?: number, offset?: number): void;
  stop(when?: number): void;
  disconnect(): void;
}
export interface CtxLike {
  state: string;
  currentTime: number;
  destination: unknown;
  createGain(): GainLike;
  createBufferSource(): SourceLike;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  decodeAudioData(b: ArrayBuffer): Promise<unknown>;
}
const UI_SET: ReadonlySet<string> = new Set(UI_SOUNDS.filter(n => n !== 'xp_pickup' && n !== 'drive_ready'));
/** User mix: every value 0..1. Trims keep the default mix sensible (score under effects, UI under both). */
export interface Volumes {
  master: number;
  music: number;
  sfx: number;
  ui: number;
}
const DEFAULT_VOLUMES: Volumes = { master: 1, music: 0.7, sfx: 1, ui: 0.8 };
/** Voice slots: a new sound in a slot replaces the old one (no stacked charge swells, one beam body, one burst). `pulse` allows two overlapping zaps. */
/** A hero registered after B64 brings its own sound list (original, loaded with the others) and an event handler; the shared mixer, buses, voice caps, mute and volume apply unchanged. */
import { ASTRA_AUDIO } from './astraAudio';
registerHeroAudio('astra', ASTRA_AUDIO);
type Slot =
  'cue' | 'zap' | 'ui' | 'hit' | 'kill' | 'hurt' | 'charge' | 'fire' | 'flight' | 'burst' | 'pulse' | 'misc' | 'enemy' | 'boss' | 'aura';
const MAX_PULSE_VOICES = 2;

interface Voice {
  src: SourceLike;
  gain: GainLike;
  slot: Slot;
  name: string;
}

export class AbilityAudio {
  readonly heroes = new HeroVoice(this);
  readonly foes = new FoeVoice(this);
  readonly score = new RunMusic(this);
  buffers = new Map<string, unknown>();
  voices = new Set<Voice>();
  private master: GainLike | null = null;
  private busMusic: GainLike | null = null;
  busSfx: GainLike | null = null;
  private busUi: GainLike | null = null;
  private volumes: Volumes = { ...DEFAULT_VOLUMES };
  music: MusicDirector | null = null;
  private wantCue: MusicCue | null = null;
  private lastEvent = 0;
  private muted = false;
  private loading: Promise<void> | null = null;
  private lastPhase = '';
  private nextHover = 0;
  /** QA: every sound that actually started, in order. */
  readonly started: string[] = [];
  constructor(
    readonly ctx: CtxLike,
    readonly fetchBuffer: (url: string) => Promise<ArrayBuffer>,
  ) {}

  /** Runtime-synth hook (Fracture Nexus ambience): the real context and the music / sfx / ui buses, once unlocked. */
  get synthGraph(): { ctx: AudioContext; music: AudioNode; sfx: AudioNode; ui: AudioNode } | null {
    return this.master && this.busMusic && this.busSfx && this.busUi
      ? {
          ctx: this.ctx as unknown as AudioContext,
          music: this.busMusic as unknown as AudioNode,
          sfx: this.busSfx as unknown as AudioNode,
          ui: this.busUi as unknown as AudioNode,
        }
      : null;
  }
  get activeVoices() {
    return this.voices.size;
  }
  get loaded() {
    return this.buffers.size;
  }
  get state() {
    return this.ctx.state;
  }

  /** Call from a user gesture (keydown / pointerdown): resumes the context and decodes the sounds once. */
  unlock(): Promise<void> {
    void this.ctx.resume().catch(() => undefined);
    if (!this.master) {
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volumes.master * TRIM.master;
      this.master.connect(this.ctx.destination);
      const bus = (v: number) => {
        const g = this.ctx.createGain();
        g.gain.value = v;
        g.connect(this.master!);
        return g;
      };
      this.busMusic = bus(this.volumes.music * TRIM.music);
      this.busSfx = bus(this.volumes.sfx * TRIM.sfx);
      this.busUi = bus(this.volumes.ui * TRIM.ui);
      this.music = new MusicDirector(this.ctx, this.busMusic, this.fetchBuffer);
      void this.music.preload(['title', ...STINGERS]).then(() => {
        if (this.wantCue) this.music?.setCue(this.wantCue, 0.8);
      });
      if (this.wantCue) this.music.setCue(this.wantCue, 0.8);
    }
    this.loading ??= Promise.all(
      [
        ...ABILITY_SOUNDS.map(n => [n, soundUrl(n)] as const),
        ...ENEMY_SOUNDS.map(n => [n, enemySoundUrl(n)] as const),
        ...BOSS_SOUNDS.map(n => [n, bossSoundUrl(n)] as const),
        ...ARENA_SOUNDS.map(n => [n, arenaSoundUrl(n)] as const),
        ...COMBAT_SOUNDS.map(n => [n, combatSoundUrl(n)] as const),
        ...B21_SOUNDS.map(n => [n, b21SoundUrl(n)] as const),
        ...UI_SOUNDS.map(n => [n, uiSoundUrl(n)] as const),
        ...[...HERO_AUDIO.values()].flatMap(h => h.sounds.map(n => [n, h.url(n)] as const)),
      ].map(async ([n, url]) => {
        try {
          this.buffers.set(n, await this.ctx.decodeAudioData(await this.fetchBuffer(url)));
        } catch {
          /* a missing sound must never break the game */
        }
      }),
    ).then(() => undefined);
    return this.loading;
  }

  setMuted(m: boolean) {
    if (m === this.muted) return;
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volumes.master * TRIM.master, this.ctx.currentTime, 0.01);
    if (m) this.stopAll(0.02);
  }
  /** Settings sliders: smooth, immediate, also for sounds already playing (the buses carry the level). */
  setVolumes(v: Partial<Volumes>) {
    const clean = (x: number | undefined, d: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? (x as number) : d));
    const t = this.ctx.currentTime;
    this.volumes = {
      master: clean(v.master ?? this.volumes.master, 1),
      music: clean(v.music ?? this.volumes.music, 0.7),
      sfx: clean(v.sfx ?? this.volumes.sfx, 1),
      ui: clean(v.ui ?? this.volumes.ui, 0.8),
    };
    if (this.master && !this.muted) this.master.gain.setTargetAtTime(this.volumes.master * TRIM.master, t, 0.02);
    this.busMusic?.gain.setTargetAtTime(this.volumes.music * TRIM.music, t, 0.02);
    this.busSfx?.gain.setTargetAtTime(this.volumes.sfx * TRIM.sfx, t, 0.02);
    this.busUi?.gain.setTargetAtTime(this.volumes.ui * TRIM.ui, t, 0.02);
  }
  get volume() {
    return { ...this.volumes };
  }
  /** Menu / scene music request; applied as soon as the context is unlocked by a real gesture. */
  setCue(cue: MusicCue | null, fadeS = 1.4) {
    this.wantCue = cue;
    this.music?.setCue(cue, fadeS);
  }
  /** A UI sound (hover / click / toggle ...). Honours mute and the UI slider; keeps its own tiny voice cap. */
  ui(name: UiSound, vol = 1, rate = 1) {
    this.play(name, 'ui', vol, rate);
  }

  private lastCue = new Map<string, number>();
  /** B21 accent, fired by a presentation layer exactly when its visual lands. */
  cue(name: B21Sound, vol = 1, rate = 1) {
    const now = this.ctx.currentTime,
      last = this.lastCue.get(name) ?? -9;
    if (now - last < B21_MIX.minGap) return;
    this.lastCue.set(name, now);
    this.play(name, 'cue', vol, rate);
  }
  lastEnemy = new Map<string, number>();
  private lastEnemyEvent = 0;
  play(
    name: AbilitySound | EnemySound | BossSound | ArenaSound | CombatSound | UiSound | HeroSound | B21Sound | (string & {}),
    slot: Slot,
    vol = 1,
    rate = 1,
  ) {
    const buf = this.buffers.get(name);
    if (!buf || !this.master || this.muted) return;
    if (slot === 'ui') {
      if ([...this.voices].filter(v => v.slot === 'ui').length >= 4) return;
    } else if (slot === 'enemy') {
      if ([...this.voices].filter(v => v.slot === 'enemy').length >= ENEMY_MIX.maxVoices) return;
    } else if (slot === 'boss') {
      if ([...this.voices].filter(v => v.slot === 'boss').length >= BOSS_MIX.maxVoices) return;
    } else if (slot === 'hit') {
      if ([...this.voices].filter(v => v.slot === 'hit').length >= COMBAT_MIX.maxHitVoices) return;
    } else if (slot === 'kill') {
      if ([...this.voices].filter(v => v.slot === 'kill').length >= FEEL_MIX.maxKillVoices) return;
    } else if (slot === 'cue') {
      if ([...this.voices].filter(v => v.slot === 'cue').length >= B21_MIX.maxVoices) return;
    } else if (slot === 'zap') {
      if ([...this.voices].filter(v => v.slot === 'zap').length >= HERO_ZAP.maxVoices) return;
    } else if (slot === 'pulse') {
      if ([...this.voices].filter(v => v.slot === 'pulse').length >= MAX_PULSE_VOICES) return;
    } else this.stopSlot(slot, 0.03);
    const src = this.ctx.createBufferSource(),
      gain = this.ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = rate;
    gain.gain.value = vol;
    src.connect(gain);
    gain.connect((UI_SET.has(name) ? this.busUi : this.busSfx) ?? this.master);
    const v: Voice = { src, gain, slot, name };
    src.onended = () => {
      this.voices.delete(v);
      try {
        src.disconnect();
        gain.disconnect();
      } catch {
        /* already gone */
      }
    };
    this.voices.add(v);
    this.started.push(name);
    src.start();
  }
  private stopVoice(v: Voice, fadeS: number) {
    this.voices.delete(v);
    const t = this.ctx.currentTime;
    try {
      v.gain.gain.setTargetAtTime(0, t, Math.max(0.004, fadeS / 4));
      v.src.stop(t + fadeS + 0.02);
    } catch {
      /* already stopped */
    }
  }
  stopSlot(slot: Slot, fadeS: number) {
    for (const v of [...this.voices]) if (v.slot === slot) this.stopVoice(v, fadeS);
  }
  /** Cancelled / dead / muted / disposed: nothing may keep sounding. */
  stopAll(fadeS = 0.04, keepUi = false) {
    for (const v of [...this.voices]) if (!(keepUi && v.slot === 'ui')) this.stopVoice(v, fadeS);
  }
  private lastImpact = 0;
  lastHitAt = new Map<string, number>();

  nextAmbient = 0;
  private nextCrackle = 0;
  victorySeen = -1;
  lastDrive = 0;
  lastBosses = 0;
  finalWarned = false;
  eventDuck = { until: 0, level: 1 };
  lastDuck = -1;
  preloaded = '';
  /** The score follows the simulation: arena theme, boss themes while a boss is alive, victory / defeat, ducking for pause, level-up, boss warnings and transformation reveals. */
  lastForm = 0;
  lastAnnounceAt = -1;
  lastIntensity = -1;
  sentIntensity = -1;

  /** Per render frame: feed new sim events, follow the run phase (pause freezes sound, death silences casts). */
  sync(s: GameState) {
    if (s.hero !== 'kai' && this.master) void this.heroes.loadHeroSounds();
    if (s.phase !== this.lastPhase) {
      // the context stays running (music + UI keep playing); sim-driven effect voices are cut so nothing from a frozen moment lingers
      void this.ctx.resume().catch(() => undefined);
      if (s.phase !== 'running') this.stopAll(s.phase === 'dead' ? 0.06 : 0.04, true);
      if (this.lastPhase === 'running' && s.phase === 'paused') this.ui('ui_pause');
      else if (this.lastPhase === 'paused' && s.phase === 'running') this.ui('ui_resume');
      else if (s.phase === 'upgrade' && this.lastPhase !== 'upgrade') {
        this.music?.stinger('stinger_levelup', 0.8);
        const rar = s.upgradeOffers.map(id => UPGRADES.find(u => u.id === id)?.rarity);
        if (rar.includes('epic')) this.ui('lv_epic', 0.9);
        else if (rar.includes('rare')) this.ui('lv_epic', 0.5, 0.82);
      } // B20: Rare offers get a lower, softer take of the same chime
      this.lastPhase = s.phase;
    }
    this.score.driveMusic(s);
    if (s.phase === 'running') this.score.ambient(musicArena(s.arenaId), s.time);
    if (s.phase === 'running' && s.hero !== 'kai' && s.player.form === 1 && !s.cinema && s.time >= this.nextHover) {
      this.nextHover = s.time + 1.9;
      this.play(s.hero === 'ren' ? 'ren_aura' : 'sora_aura', 'aura', 0.55);
    } // B19: the transformed state's very soft sustained bed, re-armed from the sim clock like Kai's hover
    if (s.phase === 'running' && s.hero === 'kai' && s.player.form === 3 && !s.cinema && s.time >= this.nextHover) {
      this.nextHover = s.time + 1.9;
      this.play('aura_hover', 'aura', 0.55);
    } // B13: a very soft sustained hover tone, re-armed from the sim clock so pause / death / form end silence it
    if (s.phase === 'running' && s.player.form === 2 && !s.cinema && s.time >= this.nextCrackle) {
      this.nextCrackle = s.time + 2.4 + Math.random() * 3;
      this.play('aura_crackle', 'aura', 0.55);
    } // a quiet low crackle while Form II burns
    for (const im of s.impacts) {
      if (im.id <= this.lastImpact) continue;
      this.lastImpact = im.id;
      if (s.phase === 'running') this.heroes.handleImpact(im, s.player.x, s.player.y);
    }
    for (const ev of s.abilityEvents) {
      if (ev.id <= this.lastEvent) continue;
      this.lastEvent = ev.id;
      if (s.phase === 'running') this.tech.handle(ev, this.ctx.currentTime);
      if (s.phase === 'running' && (ev.kind === 'kai_dodge' || ev.kind === 'hero_dodge')) {
        this.play('perfect_dodge', 'misc', FEEL_MIX.dodge);
        this.eventDuck = { until: this.ctx.currentTime + 0.5, level: 0.6 };
      } else if (s.phase === 'running' && ev.kind === 'kai_counter') this.play('counter_hit', 'hit', FEEL_MIX.counter);
      else if (s.phase === 'running' && (ev.kind === 'hero_counter' || ev.kind === 'hero_counter_after')) {
        const [name, gain, rate] = COUNTER_VOICE[s.hero]?.[ev.kind === 'hero_counter' ? 0 : 1] ?? ['counter_hit', 1, 1];
        this.play(name, 'hit', FEEL_MIX.counter * gain, rate);
      }
      if (s.phase === 'running' || (s.phase === 'victory' && (ev.kind === 'finisher' || ev.kind === 'kai_finish')))
        this.heroes.handle(ev, s.hero === 'kai' ? (s.cast?.form ?? s.sphere?.form ?? s.player.form) : s.player.form === 1 ? 1 : 0, s.hero);
    }
    const mark = s.streak && s.time <= s.streak.until ? streakMark(s.streak.n) : 0;
    if (mark > this.lastMark && s.phase === 'running') this.play('drive_ready', 'ui', 0.75, Math.min(1.5, 1.05 + mark * 0.003));
    this.lastMark = mark;
    for (const ev of s.enemyEvents) {
      if (ev.id <= this.lastEnemyEvent) continue;
      this.lastEnemyEvent = ev.id;
      if (s.phase === 'running') {
        this.foes.handleEnemy(ev, s.player.x, s.player.y);
        this.foes.b22Enemy(ev);
      }
    }
    this.foes.b22Sync(s);
  }
  private lastMark = 0;
  private readonly tech = new TechVoice(this);
  b22Cur = 0;
  b22Ab = 0;
  /** A synthesised accent the picture owns (a transformation's painting, landing and end), fired exactly when it shows. */
  accent(name: string, gain = 1, rate = 1) {
    if (!this.muted) this.foes.b22Play(name, gain, rate);
  }
  /** Scene teardown (retry / home): reset per-run counters and cut effect voices. The context, buses and score survive so the next scene (or the menu) continues the music. */
  dispose() {
    this.nextHover = 0;
    this.nextAmbient = 0;
    this.nextCrackle = 0;
    this.lastEvent = 0;
    this.lastImpact = 0;
    this.lastHitAt.clear();
    this.lastEnemyEvent = 0;
    this.b22Cur = 0;
    this.b22Ab = 0;
    this.lastEnemy.clear();
    this.lastPhase = '';
    this.lastBosses = 0;
    this.victorySeen = -1;
    this.lastDrive = 0;
    this.lastMark = 0;
    this.lastForm = 0;
    this.lastAnnounceAt = -1;
    this.lastIntensity = -1;
    this.sentIntensity = -1;
    this.music?.setIntensity(0);
    this.finalWarned = false;
    this.eventDuck = { until: 0, level: 1 };
    this.lastDuck = -1;
    this.preloaded = '';
    this.music?.setDuck(1, 0.3);
    this.stopAll(0.01, true);
  }
}

let shared: AbilityAudio | null = null;
/** One AudioContext for the whole page (retries create new scenes, not new contexts). Returns null where Web Audio is unavailable. */
export function sharedAbilityAudio(): AbilityAudio | null {
  if (shared) return shared;
  const Ctor = (globalThis as unknown as { AudioContext?: new () => CtxLike }).AudioContext;
  if (!Ctor) return null;
  shared = new AbilityAudio(new Ctor(), async url => (await fetch(url)).arrayBuffer());
  return shared;
}
