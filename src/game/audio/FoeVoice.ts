import { type EnemySound, type BossSound, ENEMY_MIX, BOSS_MIX, ARENA_MIX } from './soundCatalog';
import {
  B22Sfx,
  B22_EVENT_SFX,
  RIFT_SFX,
  EVENT_SFX,
  RIVAL_SFX,
  famSfx,
  ashSfx,
  b32Sfx,
  seraSfx,
  kaiCombatSfx,
  renCombatSfx,
  signatureSfx,
  soraCombatSfx,
  vexCombatSfx,
} from './b22Sfx';
import type { EnemyEvent, GameState } from '../../sim/GameState';
import type { AbilityAudio } from './abilityAudio';

import { isRiftKind } from '../../content/riftEnemies';
/** Sounds of enemies, bosses and the newer arenas. */
export class FoeVoice {
  constructor(private readonly audio: AbilityAudio) {}

  /** One enemy event -> sound. Only attacks near the player are heard, loudness falls with distance, and the same sound cannot restart within a few ms. */
  handleEnemy(ev: EnemyEvent, px: number, py: number) {
    if ((ev.kind === 'hazard_warn' || ev.kind === 'hazard_fire') && (ev.tag === 'surge' || ev.tag === 'pylon')) {
      const d = Math.hypot(ev.x - px, ev.y - py),
        g = ARENA_MIX.level * Math.max(ARENA_MIX.minGain, 1 - d / ARENA_MIX.hearRange);
      this.audio.play(
        ev.tag === 'surge'
          ? ev.kind === 'hazard_warn'
            ? 'surge_warn'
            : 'surge_fire'
          : ev.kind === 'hazard_warn'
            ? 'pylon_charge'
            : 'pylon_pulse',
        'boss',
        g,
      );
      return;
    }
    if ((isRiftKind(ev.enemy) || ev.tag === 'mortar_shell') && ev.kind !== 'enemy_death') {
      const r = (ev.tag && RIFT_SFX[ev.tag]) || RIFT_SFX[`${ev.enemy}:${ev.kind}`],
        d = Math.hypot(ev.x - px, ev.y - py);
      if (r && ev.kind !== 'hazard_warn' && d <= ENEMY_MIX.hearRange) this.b22Play(r, Math.max(0.25, 1 - d / ENEMY_MIX.hearRange));
      return;
    }
    const boss =
      ev.enemy === 'warden' || ev.enemy === 'seraph' || ev.kind === 'hazard_fire' || ev.kind === 'enemy_phase' || ev.kind === 'enemy_intro';
    const d = Math.hypot(ev.x - px, ev.y - py),
      mix = boss ? BOSS_MIX : ENEMY_MIX;
    if (d > mix.hearRange) return;
    const gain = mix.level * Math.max(mix.minGain, 1 - d / mix.hearRange);
    const say = (n: EnemySound | BossSound, v = 1) => {
      const now = this.audio.ctx.currentTime,
        last = this.audio.lastEnemy.get(n) ?? -1;
      if (now - last < mix.minGap) return;
      this.audio.lastEnemy.set(n, now);
      this.audio.play(n, boss ? 'boss' : 'enemy', gain * v);
    };
    const tag = ev.tag ?? '',
      k = ev.enemy;
    switch (ev.kind) {
      case 'enemy_intro':
        this.audio.music?.stinger('stinger_boss', 0.9);
        this.audio.eventDuck = { until: this.audio.ctx.currentTime + 2.2, level: 0.5 };
        say('boss_warning', 0.9);
        say(k === 'warden' ? 'warden_roar' : 'seraph_arrive');
        break;
      case 'enemy_phase':
        say(k === 'warden' ? 'warden_roar' : 'seraph_phase');
        break;
      case 'enemy_hurt':
        say(k === 'warden' ? 'warden_hurt' : 'seraph_hurt', 0.8);
        break;
      case 'enemy_block':
        say('aegis_block', 0.9);
        break;
      case 'hazard_fire':
        if (tag === 'rupture' || tag === 'residue') say('rupture_burst', 0.9);
        break;
      case 'enemy_telegraph':
        if (k === 'warden') say(tag === 'rupture' ? 'rupture_warn' : tag === 'rush' ? 'charge_wind' : 'sweep_wind');
        else if (k === 'seraph')
          say(tag === 'ring' || tag === 'spiral' ? 'seraph_ring_wind' : tag === 'blink' ? 'seraph_blink_out' : 'seraph_volley_wind');
        else
          say(
            k === 'pursuer'
              ? 'pursuer_wind'
              : k === 'flanker'
                ? 'flanker_wind'
                : k === 'bruiser'
                  ? 'bruiser_wind'
                  : k === 'aegis'
                    ? 'aegis_brace'
                    : k === 'cantor'
                      ? 'cantor_charge'
                      : 'ranged_charge',
          );
        break;
      case 'enemy_strike':
        if (k === 'warden') {
          if (tag === 'sweep') say('sweep_hit');
          else if (tag === 'rush_end') say('charge_hit');
        } else if (k === 'seraph') {
          if (tag === 'blink_in') say('seraph_blink_in');
        } else if (k === 'pursuer') say('lunge');
        else if (k === 'flanker') say('slash');
        else if (k === 'aegis') say('aegis_ram');
        break;
      case 'enemy_slam':
        say('bruiser_slam', 1.3);
        break;
      case 'enemy_shot':
        if (k === 'seraph') say(tag === 'ring' ? 'seraph_ring_burst' : tag === 'spiral' ? 'seraph_spiral_pulse' : 'seraph_volley_fire');
        else say(k === 'cantor' ? 'cantor_fire' : 'ranged_shot');
        break;
      case 'enemy_shot_hit':
        say('bolt_hit', 0.8);
        break;
      case 'enemy_death':
        if (k === 'warden') say('warden_death');
        else if (k === 'seraph') say('seraph_death');
        else if (k === 'cantor') {
          say('death_small', 0.8);
          say('cantor_aura_off', 0.7);
        } else say(k === 'bruiser' || k === 'aegis' ? 'death_heavy' : 'death_small', k === 'bruiser' || k === 'aegis' ? 1.1 : 0.8);
        break;
    }
  }
  /** B22 sounds: runtime-synthesised recipes (see b22Sfx.ts), one per B22 sim event; only while the run is live, each id once. */
  private readonly b22sfx = new B22Sfx();
  private b22Last = new Map<string, number>();
  b22Play(name: string, gain = 1, rate = 1) {
    const ctx = this.audio.ctx as unknown as AudioContext;
    if (!this.audio.busSfx || typeof ctx.createBuffer !== 'function') return;
    const now = this.audio.ctx.currentTime;
    if (now - (this.b22Last.get(name) ?? -9) < 0.06) return;
    this.b22Last.set(name, now);
    const buf = this.b22sfx.buffer(ctx, name);
    if (!buf) return;
    const src = this.audio.ctx.createBufferSource(),
      g = this.audio.ctx.createGain();
    (src as unknown as { buffer: AudioBuffer }).buffer = buf;
    if (rate !== 1) (src as unknown as AudioBufferSourceNode).playbackRate.value = rate;
    g.gain.value = gain * 0.8;
    src.connect(g as never);
    g.connect(this.audio.busSfx as never);
    src.start(0);
  }
  b22Enemy(ev: { kind: string; enemy: string; tag?: string }) {
    if (isRiftKind(ev.enemy)) return;
    const realm = [
      'sky_lancer',
      'halo_scribe',
      'citadel_bulwark',
      'rift_mimic',
      'phase_harrier',
      'singularity_husk',
      'halo_sigil',
    ].includes(ev.enemy);
    if (ev.kind === 'enemy_phase') this.b22Play('boss_phase');
    else if (ev.kind === 'enemy_strike' && ev.tag && /open|fold_open|mirror_open|harmony_break|evade_open|_down/.test(ev.tag))
      this.b22Play(ev.tag.includes('down') ? 'boss_break' : 'boss_open');
    else if (realm && ev.kind === 'enemy_strike') this.b22Play(ev.enemy === 'phase_harrier' ? 'phase_blink' : 'lance_strike', 0.7);
    else if (ev.kind === 'enemy_block' && ev.tag === 'mirror_break') this.b22Play('boss_break');
    else if (ev.kind === 'nemesis' && ev.tag) {
      const r = RIVAL_SFX[ev.tag.split(':')[0]];
      if (r) this.b22Play(r[0], r[1]);
    } // phase is voiced by its enemy_phase twin
  }
  private autoKey = -1;
  private autoId = -9;
  b22Sync(s: GameState) {
    if (!s.b22 || s.phase !== 'running') return;
    for (const ev of s.b22.ev) {
      if (ev.id <= this.audio.b22Cur) continue;
      this.audio.b22Cur = ev.id;
      if (ev.kind === 'ult_start') {
        this.audio.music?.stinger('stinger_ult', 0.85);
        this.audio.eventDuck = { until: this.audio.ctx.currentTime + 1.2, level: 0.5 };
      }
      const r = B22_EVENT_SFX[ev.kind] ?? signatureSfx(ev.kind);
      if (r) this.b22Play(r);
    }
    for (const ev of s.abilityEvents) {
      if (ev.id <= this.audio.b22Ab) continue;
      this.audio.b22Ab = ev.id;
      if (ev.kind === 'kai_auto') {
        const key = (ev.n ?? 0) & 255;
        if (key === this.autoKey && ev.id - this.autoId <= 1) {
          this.autoId = ev.id;
          continue;
        }
        this.autoKey = key;
        this.autoId = ev.id;
      }
      const r =
        famSfx(ev.kind) ??
        seraSfx(ev.kind, ev.n ?? 0) ??
        ashSfx(ev.kind, ev.n ?? 0) ??
        b32Sfx(ev.kind, ev.n ?? 0, ev.b) ??
        EVENT_SFX[ev.kind] ??
        kaiCombatSfx(ev.kind, ev.n ?? 0) ??
        renCombatSfx(ev.kind, ev.n ?? 0) ??
        soraCombatSfx(ev.kind, ev.n ?? 0) ??
        vexCombatSfx(ev.kind, ev.n ?? 0);
      if (r) this.b22Play(r);
    }
  }
}
