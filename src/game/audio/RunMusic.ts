import { musicArena, VICTORY_BEAT_S } from './heroAudio';
import { type ArenaSound, FEEL_MIX, ARENA_MIX } from './soundCatalog';
import { isBoss } from '../../content/enemies';
import type { Enemy, GameState } from '../../sim/GameState';
import { rhythmPhase } from '../../sim/runRhythm';
import { LAYERED, type MusicCue } from './music';
import type { AbilityAudio } from './abilityAudio';

/** Chooses the music and its intensity from the state of the run. */
export class RunMusic {
  constructor(private readonly audio: AbilityAudio) {}

  /** A rare, quiet distant accent for the arena (not a soundtrack): one of two sounds every ~14-30 s of running time. Render-side randomness only; the sim never sees it. */
  ambient(arena: 'gloam' | 'ashen' | 'aetherfall' | 'paradox', time: number) {
    if (arena === 'aetherfall' || arena === 'paradox') return; // realm ambience is part of the realm score (b22 audio)
    if (this.audio.nextAmbient === 0) {
      this.audio.nextAmbient = time + 10 + Math.random() * 10;
      return;
    }
    if (time < this.audio.nextAmbient) return;
    this.audio.nextAmbient = time + ARENA_MIX.ambientMin + Math.random() * (ARENA_MIX.ambientMax - ARENA_MIX.ambientMin);
    if (this.audio.voices.size > 0) return;
    this.audio.play(`amb_${arena}_${Math.random() < 0.5 ? 'a' : 'b'}` as ArenaSound, 'misc', ARENA_MIX.ambient);
  }

  private lastNemStage = 0;
  private lastNemFuse = 0;
  /** 0..1 heat of the fight for the music's intensity stem: a crowd near the hero, a boss (hotter as it weakens), the rhythm's swarm, low health, a high form. Quantised so the stem is only re-targeted on a real change. */
  private intensity(s: GameState, boss: Enemy | undefined) {
    if (s.phase !== 'running') return (this.audio.lastIntensity = 0);
    const p = s.player,
      near = s.enemies.reduce(
        (n, e) => n + (e.hp > 0 && Math.abs(e.x - p.x) < FEEL_MIX.near && Math.abs(e.y - p.y) < FEEL_MIX.near ? 1 : 0),
        0,
      );
    let x = Math.min(1, near / FEEL_MIX.crowd);
    if (boss) x = Math.max(x, 0.55 + 0.45 * (1 - boss.hp / Math.max(1, boss.maxHp)));
    if (rhythmPhase(s) === 'swarm') x = Math.max(x, 0.85);
    if (p.hp < p.maxHp * 0.3) x = Math.max(x, 0.7);
    if (p.form >= 2) x = Math.max(x, 0.6);
    if (Math.abs(x - this.audio.lastIntensity) >= FEEL_MIX.eps || (x === 0) !== (this.audio.lastIntensity === 0))
      this.audio.lastIntensity = x;
    return this.audio.lastIntensity;
  }
  driveMusic(s: GameState) {
    const m = this.audio.music;
    if (!m) return;
    if (this.audio.preloaded !== s.arenaId) {
      this.audio.preloaded = s.arenaId;
      const base = [musicArena(s.arenaId), 'warden', 'seraph'];
      void m.preload([
        ...base,
        ...base.filter(c => LAYERED.has(c)).map(c => `${c}_hi`),
        'victory',
        'defeat',
        'stinger_transform',
        'stinger_ult',
        'stinger_surge',
        ...(s.plan?.rival ? [s.plan.rival.id, 'stinger_boss', 'stinger_final_warning'] : []),
      ]);
    }
    const boss = s.enemies.find(e => e.hp > 0 && isBoss(e.kind) && !e.part);
    if (s.phase === 'victory') {
      // B17: the Seraph's death is staged for ~2 s; the score drops to a near-silent beat, then the victory theme enters on the shimmer
      if (this.audio.victorySeen < 0) this.audio.victorySeen = this.audio.ctx.currentTime;
      if (this.audio.ctx.currentTime - this.audio.victorySeen < VICTORY_BEAT_S) m.setCue(null, 0.5);
      else m.setCue('victory', 0.15);
    } else if (s.phase === 'dead') m.setCue('defeat', 0.5);
    else m.setCue(boss ? (boss.kind as MusicCue) : musicArena(s.arenaId), boss ? 0.9 : 2.4);
    if (s.nem && boss && s.phase === 'running') {
      // B67: a rival's transformations and its earned fusion get a short sting over the duel theme
      const st = boss.ex?.stage ?? 0,
        fz = boss.ex?.fuse ?? 0;
      if (st > this.lastNemStage) {
        m.stinger('stinger_boss', 0.8);
        this.audio.eventDuck = { until: this.audio.ctx.currentTime + 1.6, level: 0.5 };
      }
      if (fz === 1 && this.lastNemFuse !== 1) {
        m.stinger('stinger_final_warning', 0.7);
        this.audio.eventDuck = { until: this.audio.ctx.currentTime + 2, level: 0.5 };
      }
      this.lastNemStage = st;
      this.lastNemFuse = fz;
    } else {
      this.lastNemStage = 0;
      this.lastNemFuse = 0;
    }
    if (s.time < 5) {
      this.audio.finalWarned = false;
      this.audio.lastBosses = s.bossesDefeated;
    }
    if (s.phase === 'running') {
      if (s.hero === 'kai' && s.player.drive >= 65 && this.audio.lastDrive < 65 && s.player.form === 0) this.audio.ui('drive_ready', 0.9);
      else if (s.player.drive >= 100 && this.audio.lastDrive < 100) this.audio.ui('drive_ready', 0.9, 1.25);
      this.audio.lastDrive = s.player.drive;
      if (s.bossesDefeated > this.audio.lastBosses && s.phase === 'running') {
        m.stinger('stinger_reward');
        this.audio.eventDuck = { until: this.audio.ctx.currentTime + 2.5, level: 0.55 };
      }
      this.audio.lastBosses = s.bossesDefeated;
      if (!this.audio.finalWarned && s.time >= 870 && s.time < 900 && !boss) {
        this.audio.finalWarned = true;
        m.stinger('stinger_final_warning');
        this.audio.eventDuck = { until: this.audio.ctx.currentTime + 4, level: 0.45 };
      }
      if (s.player.form > this.audio.lastForm) {
        m.stinger('stinger_transform', 0.8);
        this.audio.eventDuck = { until: this.audio.ctx.currentTime + 1.4, level: Math.min(this.audio.eventDuck.level, 0.55) };
      }
      const an = s.announce;
      if (an && an.at !== this.audio.lastAnnounceAt) {
        this.audio.lastAnnounceAt = an.at;
        if (an.id.startsWith('rhythm_champ_down')) m.stinger('stinger_reward', 0.7);
        else if (an.id.startsWith('rhythm_')) m.stinger('stinger_surge', 0.75);
      }
    }
    this.audio.lastForm = s.phase === 'running' || s.phase === 'upgrade' || s.phase === 'paused' ? s.player.form : 0;
    const heat = this.intensity(s, boss);
    if (heat !== this.audio.sentIntensity) {
      this.audio.sentIntensity = heat;
      m.setIntensity(heat);
    }
    // duck level = the strictest of: phase, transformation reveal, recent event
    let level = s.phase === 'paused' ? 0.3 : s.phase === 'upgrade' ? 0.5 : 1;
    if (s.cinema) level = Math.min(level, s.cinema.to === 3 ? (s.cinema.first ? 0.04 : 0.15) : s.cinema.first ? 0.3 : 0.5);
    if (this.audio.ctx.currentTime < this.audio.eventDuck.until) level = Math.min(level, this.audio.eventDuck.level);
    if (Math.abs(level - this.audio.lastDuck) > 0.001) {
      m.setDuck(level, level < this.audio.lastDuck ? 0.08 : 0.5);
      this.audio.lastDuck = level;
    }
  }
}
