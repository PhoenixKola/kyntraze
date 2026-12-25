import { HERO_AUDIO, HERO_ZAP } from './heroAudio';
import {
  type AbilitySound,
  COMBAT_MIX,
  FEEL_MIX,
  HERO_SOUNDS,
  heroSoundUrl,
  HEAVY_VARIANTS,
  LIGHT_VARIANTS,
  CRUNCHES,
} from './soundCatalog';
import type { CharacterId } from '../../characters/catalog';
import type { Impact } from '../../sim/GameState';
import type { AbilityEvent } from '../../sim/abilityEvents';
import type { AbilityAudio } from './abilityAudio';

/** Sounds of the heroes' abilities and of the blows they land. */
export class HeroVoice {
  constructor(private readonly audio: AbilityAudio) {}

  private pulseCycle = 0;

  /** Apply one sim event. Sounds follow the simulation (charge / release / pulse / burst ticks), never display frame callbacks. */
  handle(ev: AbilityEvent, form: number, hero: CharacterId = 'kai') {
    {
      const ha = HERO_AUDIO.get(hero);
      if (ha) {
        ha.handle({ play: (n, sl, v, r) => this.audio.play(n, sl, v, r), stop: (sl, f) => this.audio.stopSlot(sl, f ?? 0.05) }, ev, form);
        return;
      }
    }
    if (hero !== 'kai' && this.handleHero(ev, hero === 'vex' ? 'ren' : (hero as 'ren' | 'sora'))) return;
    const f1 = form >= 1 ? '_f1' : '';
    switch (ev.kind) {
      // B12 Form II: every voice is started and stopped by a sim event, so the sound follows the timeline exactly (and cancel / death / pause silence it through the shared slots)
      case 'form2_start':
        if (ev.n) {
          this.audio.play('form2_charge', 'charge', 1, 2.0 / 1.55);
        } else this.audio.play('dragon_windup', 'charge', 0.9, 0.6);
        break;
      case 'form2_break':
        this.audio.stopSlot('charge', 0.03);
        this.audio.play('form2_break', 'burst');
        break;
      case 'form2_commit':
        this.audio.play('form2_commit', 'fire');
        break;
      case 'form2_end':
        this.audio.stopSlot('aura', 0.1);
        this.audio.play('form2_end', 'misc', 0.8);
        break;
      case 'dragon_windup':
        this.audio.play('dragon_windup', 'charge');
        break;
      case 'dragon_launch':
        this.audio.stopSlot('charge', 0.02);
        this.audio.play('dragon_launch', 'fire');
        break;
      case 'dragon_hit':
        this.audio.play('dragon_hit', 'pulse', 1, 0.95 + Math.random() * 0.1);
        break;
      case 'comet_gather':
        this.audio.play('comet_gather', 'charge');
        break;
      case 'comet_fire':
        this.audio.stopSlot('charge', 0.03);
        this.audio.play('comet_fire', 'fire');
        break;
      case 'comet_end':
        this.audio.stopSlot('fire', 0.14);
        this.audio.play('comet_end', 'misc', 0.8);
        break;
      case 'finisher':
        this.audio.play('finisher', 'burst');
        break;
      case 'kai_finish':
        if ((ev.n ?? 0) >= 3) {
          this.audio.stopSlot('aura', 0.05);
          this.audio.play('finisher3', 'burst');
        } else this.audio.play('finisher', 'burst');
        break; // Pass D4: one cue per real Kai boss kill
      // B13 Form III: quiet and precise; the same slots, so charge / hover / beam voices can never outlive their sim state
      case 'form3_start':
        this.audio.stopSlot('aura', 0.05);
        this.audio.play('form3_silence', 'charge', ev.n ? 1 : 0.7, ev.n ? 1 : 1.4);
        break;
      case 'form3_omen':
        this.audio.play('form3_omen', 'misc', 0.8);
        break;
      case 'form3_commit':
        this.audio.stopSlot('charge', 0.05);
        this.audio.play('form3_reveal', 'fire', ev.n === 0 ? 0.9 : 1, 1);
        break;
      case 'form3_end':
        this.audio.stopSlot('aura', 0.12);
        this.audio.stopSlot('charge', 0.04);
        this.audio.play('form3_end', 'misc', 0.8);
        break;
      case 'form3_dash':
        this.audio.play('form3_dash', 'misc', 0.9, 0.95 + Math.random() * 0.1);
        break;
      case 'rift_charge':
        this.audio.play('rift_charge', 'charge', 0.85, 0.68);
        break;
      case 'rift_blink':
        this.audio.play('rift_blink', 'misc', 0.9);
        break;
      case 'rift_fire':
        this.audio.stopSlot('charge', 0.03);
        this.audio.play('rift_fire', 'fire', 0.7 + 0.15 * (ev.n ?? 0), 1.1 - 0.05 * (ev.n ?? 0));
        break;
      case 'rift_end':
        this.audio.stopSlot('fire', 0.1);
        this.audio.play('rift_end', 'misc', 0.7);
        break;
      case 'reversal_hit':
        this.audio.play(
          (['reversal_hit_a', 'reversal_hit_b', 'reversal_hit_c'] as const)[(ev.n ?? 0) % 3],
          'pulse',
          0.9,
          1 + 0.06 * (ev.n ?? 0),
        );
        break;
      case 'reversal_end':
        this.audio.play('reversal_end', 'burst', ev.n ? 0.9 : 0.4);
        break;
      case 'evasion':
        this.audio.play('evasion', 'misc', 1);
        break;
      case 'finisher3':
        this.audio.stopSlot('aura', 0.05);
        this.audio.play('finisher3', 'burst');
        break;
      case 'beam_charge':
        this.audio.play(`beam_charge${f1}` as AbilitySound, 'charge');
        break;
      case 'beam_fire':
        this.audio.stopSlot('charge', 0.04);
        this.audio.play(`beam_fire${f1}` as AbilitySound, 'fire');
        break;
      case 'beam_pulse':
        this.audio.play(`beam_pulse_${this.pulseCycle++ % 3}` as AbilitySound, 'pulse', ev.n ? 1 : 0.45, 0.97 + Math.random() * 0.06);
        break;
      case 'beam_end':
        this.audio.stopSlot('fire', 0.07);
        this.audio.stopSlot('pulse', 0.04);
        this.audio.play('beam_end', 'misc', 0.8);
        break;
      case 'cast_cancel':
        this.audio.stopSlot('aura', 0.05);
        this.audio.stopSlot('charge', 0.03);
        this.audio.stopSlot('fire', 0.04);
        this.audio.stopSlot('flight', 0.04);
        this.audio.play('cast_cancel', 'misc', 0.8);
        break;
      case 'sphere_gather':
        this.audio.play(`sphere_gather${f1}` as AbilitySound, 'charge');
        break;
      case 'sphere_launch':
        this.audio.stopSlot('charge', 0.06);
        this.audio.play('sphere_throw', 'misc');
        this.audio.play('sphere_flight', 'flight', 0.9);
        break;
      case 'sphere_burst':
        this.audio.stopSlot('flight', 0.03);
        this.audio.play(`sphere_burst${f1}` as AbilitySound, 'burst');
        break;
    }
  }

  private zapAt = -1;
  private autoCycle = 0;
  private heroLoading: Promise<void> | null = null;
  /** B19: Ren / Sora sounds are fetched on demand (first hero run), so Kai-only play never downloads them. Safe to call every frame. */
  loadHeroSounds(): Promise<void> {
    this.heroLoading ??= Promise.all(
      HERO_SOUNDS.map(async n => {
        try {
          this.audio.buffers.set(n, await this.audio.ctx.decodeAudioData(await this.audio.fetchBuffer(heroSoundUrl(n))));
        } catch {
          /* a missing sound must never break the game */
        }
      }),
    ).then(() => undefined);
    return this.heroLoading;
  }
  /** B19: Ren / Sora events. Every voice is started and stopped by a sim event and lives in the shared slots, so cancel / death / pause / level-up silence it exactly like Kai's. Returns false for kinds it does not own (cast_cancel stays shared). */
  private handleHero(ev: AbilityEvent, hero: 'ren' | 'sora'): boolean {
    const n = ev.n ?? 0,
      now = this.audio.ctx.currentTime;
    switch (ev.kind) {
      case 'ascend_start':
        this.audio.stopSlot('aura', 0.05);
        this.audio.play(hero === 'ren' ? 'ren_ascend_charge' : 'sora_ascend_charge', 'charge', n ? 1 : 0.85, n ? 1.6 / 1.55 : 2.0);
        return true; // n = 1: the first, long reveal; later ones are shorter
      case 'ascend_break':
        this.audio.stopSlot('charge', 0.03);
        this.audio.play(hero === 'ren' ? 'ren_ascend_break' : 'sora_ascend_break', 'burst');
        return true;
      case 'ascend_commit':
        this.audio.play(hero === 'ren' ? 'ren_ascend_commit' : 'sora_ascend_commit', 'fire');
        return true;
      case 'ascend_end':
        this.audio.stopSlot('aura', 0.1);
        this.audio.play(hero === 'ren' ? 'ren_ascend_end' : 'sora_ascend_end', 'misc', 0.8);
        return true;
      case 'auto_finisher':
        this.audio.play('ren_auto_fin', 'burst', 0.85);
        return true;
      case 'auto_hit':
        if (now - this.zapAt >= HERO_ZAP.minGap) {
          this.zapAt = now;
          this.audio.play(this.autoCycle++ % 2 ? 'ren_auto_b' : 'ren_auto_a', 'zap', 0.7, 0.96 + Math.random() * 0.08);
        }
        return true;
      case 'needle_fire':
        if (now - this.zapAt >= HERO_ZAP.minGap) {
          this.zapAt = now;
          this.audio.play('needle_fire', 'zap', 0.55, 0.94 + Math.random() * 0.12);
        }
        return true;
      case 'hero_q':
        if (hero === 'ren') this.audio.play('ren_q_start', 'misc', 0.8);
        return true;
      case 'hero_q_beat': {
        const last = (n & 128) !== 0,
          beat = n >> 8;
        if (last) this.audio.play('ren_q_fin', 'burst');
        else this.audio.play('ren_q_beat', 'pulse', 0.85, 1 + 0.045 * beat);
        return true;
      }
      case 'rush_start':
        this.audio.play('rush_start', 'fire', 0.85);
        return true;
      case 'rush_hop':
        this.audio.play('rush_hop', 'misc', 0.7, 0.92 + 0.06 * (n % 4));
        return true;
      case 'rush_strike':
        this.audio.play('rush_strike', 'burst', 0.8 + 0.2 * Math.min(1, n / 3), 0.95 + Math.random() * 0.1);
        return true;
      case 'rush_end':
        this.audio.stopSlot('fire', 0.05);
        this.audio.play('rush_end', 'misc', 0.6);
        return true;
      case 'bloodstar_crouch':
        this.audio.play('bloodstar_crouch', 'charge', 0.85);
        return true;
      case 'bloodstar_leap':
        this.audio.stopSlot('charge', 0.04);
        this.audio.play('bloodstar_leap', 'fire');
        return true;
      case 'bloodstar_slam':
        this.audio.stopSlot('fire', 0.03);
        this.audio.play('bloodstar_slam', 'burst');
        this.audio.play('bloodstar_ring', 'misc', 0.7);
        this.audio.eventDuck = { until: now + 1.4, level: 0.55 };
        return true;
      case 'bloodstar_ring':
        return true; // the ring is part of the slam tail
      case 'bloodstar_rebound':
        this.audio.play('bloodstar_rebound', 'flight', 0.9);
        return true;
      case 'bloodstar_end':
        this.audio.stopSlot('fire', 0.05);
        return true;
      case 'volley_fire':
        this.audio.play('volley_fire', 'fire', 0.85, Math.max(0.85, 1 - 0.02 * (n - 7)));
        return true;
      case 'lance_charge':
        this.audio.play('lance_charge', 'charge', 0.8);
        return true;
      case 'lance_tier':
        this.audio.play('lance_tier', 'misc', 0.7, 1 + 0.12 * (n - 1));
        return true;
      case 'lance_fire':
        this.audio.stopSlot('charge', 0.04);
        this.audio.play('lance_fire', 'fire', 0.75 + 0.1 * n, 1.05 - 0.05 * n);
        return true;
      case 'lance_pulse':
        this.audio.play('lance_pulse', 'pulse', n ? 0.55 : 0.3, 0.97 + Math.random() * 0.06);
        return true;
      case 'lance_end':
        this.audio.stopSlot('fire', 0.1);
        this.audio.stopSlot('pulse', 0.04);
        this.audio.play('lance_end', 'misc', 0.7);
        return true;
      case 'horizon_summon':
        this.audio.play('horizon_summon', 'charge', 0.9);
        return true;
      case 'horizon_converge':
        this.audio.stopSlot('charge', 0.08);
        this.audio.play('horizon_converge', 'flight', 0.9);
        return true;
      case 'horizon_burst':
        this.audio.stopSlot('flight', 0.02);
        this.audio.play('horizon_burst', 'burst', n ? 0.95 : 0.6);
        this.audio.eventDuck = { until: now + 1.0, level: 0.6 };
        return true;
      case 'horizon_end':
        this.audio.play('horizon_end', 'misc', 0.5);
        return true;
      default:
        return false;
    }
  }

  private variant = new Map<string, number>();
  private lastXp = -1;
  private xpRate = 1;
  /** One sim impact -> sound. Light hits are quiet, short and rate-limited; heavy / boss / block / hurt are distinct and each get their own gap so none can mask another. A kill is covered by its enemy_death sound, so a killing blow plays the heavy hit only when it was heavy. */
  handleImpact(e: Impact, px: number, py: number) {
    const d = Math.hypot(e.x - px, e.y - py);
    if (d > COMBAT_MIX.hearRange && e.kind !== 'hurt' && e.kind !== 'revive') return;
    const fall = Math.max(0.35, 1 - d / COMBAT_MIX.hearRange),
      now = this.audio.ctx.currentTime;
    const gate = (k: string, gap: number) => {
      if (now - (this.audio.lastHitAt.get(k) ?? -1) < gap) return false;
      this.audio.lastHitAt.set(k, now);
      return true;
    };
    const rate = FEEL_MIX.rateLo + Math.random() * (FEEL_MIX.rateHi - FEEL_MIX.rateLo),
      pick = <T extends string>(xs: readonly T[]) => {
        const n = this.variant.get(xs[0]) ?? 0;
        this.variant.set(xs[0], n + 1);
        return xs[n % xs.length];
      };
    if (e.kind === 'xp') {
      const streak = now - this.lastXp < 0.4 ? Math.min(1.7, this.xpRate * 1.05) : 1;
      this.lastXp = now;
      this.xpRate = streak;
      if (gate('xp', 0.045)) this.audio.play('xp_pickup', 'ui', 0.8, streak);
    } else if (e.kind === 'hurt') {
      if (gate('hurt', 0.12)) this.audio.play('player_hurt', 'hurt', COMBAT_MIX.hurt * (e.heavy ? 1 : 0.8), rate);
    } else if (e.kind === 'revive') this.audio.play('revive', 'misc', 0.9);
    else if (e.kind === 'form') {
      this.audio.play('form1_ignite', 'burst', 0.95);
      this.audio.eventDuck = { until: this.audio.ctx.currentTime + 1.1, level: 0.5 };
    } else if (e.kind === 'block') {
      if (gate('block', 0.1)) this.audio.play('block_deflect', 'hit', COMBAT_MIX.block * fall, rate);
    } else if (e.kind === 'hit') {
      if (e.boss) {
        if (gate('boss', COMBAT_MIX.minGapHeavy)) this.audio.play('hit_boss', 'hit', COMBAT_MIX.boss * fall, rate);
      } else if (e.heavy) {
        if (gate('heavy', COMBAT_MIX.minGapHeavy)) this.audio.play(pick(HEAVY_VARIANTS), 'hit', COMBAT_MIX.heavy * fall, rate);
      } else if (gate('light', COMBAT_MIX.minGapLight)) this.audio.play(pick(LIGHT_VARIANTS), 'hit', COMBAT_MIX.light * fall, rate);
      if (e.kill && !e.boss && gate('kill', FEEL_MIX.minGapKill))
        this.audio.play(e.heavy ? 'kill_heavy' : pick(CRUNCHES), 'kill', (e.heavy ? FEEL_MIX.crunchHeavy : FEEL_MIX.crunch) * fall, rate);
    }
  }
}
