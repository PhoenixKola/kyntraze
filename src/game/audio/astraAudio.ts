/** Astra's sound map (B65): which authored sample answers which sim event. Pure data and one handler; the loader, mute / volume buses and voice slots are the shared AbilityAudio's. Files: public/audio/astra (scripts/astra-synth.py). */
import { ASTRA, EV } from '../../content/astraKit';
import type { HeroAudio } from './abilityAudio';
export const ASTRA_SOUNDS = [
  'shard_launch',
  'shard_hit',
  'shard_finisher',
  'crush_charge',
  'crush_snap',
  'crush_slam',
  'crush_lift',
  'orbit_start',
  'orbit_hit',
  'orbit_release',
  'orbit_end',
  'horizon_cast',
  'horizon_absorb',
  'horizon_collapse',
  'horizon_well',
  'ult_cast',
  'ult_lift',
  'ult_slam',
  'od_start',
  'od_end',
  'coil_strike',
  'coil_pulse',
  'ascend_charge',
  'ascend_break',
  'ascend_commit',
  'ascend_end',
  'hub_chime',
] as const;
const N = (n: string) => `astra_${n}`;
export const ASTRA_AUDIO: HeroAudio = {
  sounds: ASTRA_SOUNDS.map(N),
  url: n => `${import.meta.env.BASE_URL}audio/astra/${n.replace(/^astra_/, '')}.wav`,
  handle(api, ev, form) {
    const f = Math.min(2, form),
      pitch = 1 + f * 0.04;
    switch (ev.kind) {
      case EV.volley:
        api.play(N('shard_launch'), 'fire', 0.7, pitch);
        return true;
      case EV.shard_hit:
        api.play(N('shard_hit'), 'hit', 0.6, pitch);
        return true;
      case EV.finisher:
        api.play(N('shard_finisher'), 'burst', 0.85, pitch);
        return true;
      case EV.crush_cast:
        api.play(N('crush_charge'), 'charge', 0.9, 1);
        return true;
      case EV.crush_pull:
        api.play(N('crush_lift'), 'pulse', 0.55, 1);
        return true;
      case EV.crush_snap:
        api.stop('charge', 0.03);
        api.play(N('crush_snap'), 'burst', 0.95, pitch);
        return true;
      case EV.crush_slam:
        api.stop('charge', 0.03);
        api.play(N('crush_slam'), 'burst', 1, 1);
        return true;
      case EV.orbit_start:
        api.play(N('orbit_start'), 'fire', 0.85, pitch);
        return true;
      case EV.orbit_hit:
        api.play(N('orbit_hit'), 'hit', 0.55, 0.95 + Math.min(0.2, (ev.n ?? 0) * 0.02));
        return true;
      case EV.orbit_release:
        api.play(N('orbit_release'), 'burst', 0.9, 1);
        return true;
      case EV.orbit_end:
        api.play(N('orbit_end'), 'misc', 0.6, 1);
        return true;
      case EV.horizon_cast:
        api.play(N('horizon_cast'), 'charge', 0.9, 1);
        api.play(N('horizon_well'), 'aura', 0.5, 1);
        return true;
      case EV.horizon_absorb:
        api.play(N('horizon_absorb'), 'hit', 0.5, 0.9 + Math.random() * 0.2);
        return true;
      case EV.horizon_collapse:
        api.stop('aura', 0.05);
        api.stop('charge', 0.03);
        api.play(N('horizon_collapse'), 'burst', 1, 1);
        return true;
      case EV.ult_cast:
        api.play(N('ult_cast'), 'charge', 1, 1);
        return true;
      case EV.ult_lift:
        api.play(N('ult_lift'), 'pulse', 0.8, 1);
        return true;
      case EV.ult_slam:
        api.stop('charge', 0.03);
        api.play(N('ult_slam'), 'burst', 1, 1);
        return true;
      case EV.od_start:
        api.play(N('od_start'), 'fire', 1, 1);
        return true;
      case EV.od_end:
        api.play(N('od_end'), 'misc', 0.8, 1);
        return true;
      case EV.coil:
        api.play(N('coil_strike'), 'fire', 0.6, 1);
        return true;
      case EV.coil_pulse:
        api.play(N('coil_pulse'), 'pulse', 0.45, 1);
        return true;
      case 'ascend_start':
        api.stop('aura', 0.05);
        api.play(
          N('ascend_charge'),
          'charge',
          ev.n ? 1 : 0.85,
          ev.n ? 1.5 / ASTRA.drive.cinemaFirst.breakAt : (1.5 / ASTRA.drive.cinemaRepeat.breakAt) * 0.55,
        );
        return true;
      case 'ascend_break':
        api.stop('charge', 0.03);
        api.play(N('ascend_break'), 'burst', 1, 1);
        return true;
      case 'ascend_commit':
        api.play(N('ascend_commit'), 'fire', 1, 1);
        return true;
      case 'ascend_end':
        api.stop('aura', 0.1);
        api.play(N('ascend_end'), 'misc', 0.8, 1);
        return true;
      default:
        return false;
    }
  },
};
