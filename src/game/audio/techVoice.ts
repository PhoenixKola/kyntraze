/** The Technique cards' sounds: known voices at a pitch of their own, thinned so a crowd never turns them into noise. */
import type { AbilityEvent } from '../../sim/abilityEvents';
import type { AbilityAudio } from './abilityAudio';

type Say = readonly [name: string, slot: 'hit' | 'kill' | 'misc' | 'ui' | 'cue', gain: number, rate: number, perStep: number, gap: number];
const VOICE: Record<string, Say> = {
  'tech:cut': ['hit_light_c', 'hit', 0.75, 1.45, 0, 0.05],
  'tech:follow': ['hit_heavy_b', 'hit', 0.8, 1.2, 0, 0.1],
  'tech:read': ['perfect_dodge', 'misc', 0.5, 1.3, 0, 0.3],
  'tech:finish': ['kill_heavy', 'kill', 0.6, 1.3, 0, 0.09],
  'tech:burst': ['evo_spark', 'cue', 0.6, 0.95, 0.14, 0.07],
  'tech:graze': ['block_deflect', 'hit', 0.4, 1.7, 0, 0.12],
  'tech:cadence': ['drive_ready', 'ui', 0.42, 0.95, 0.12, 0.1],
  'tech:breath': ['impact_frame', 'cue', 0.85, 0.95, 0, 0.2],
  'tech:breath_ready': ['xp_pickup', 'ui', 0.6, 0.7, 0, 0.3],
  'tech:harvest': ['revive', 'misc', 0.45, 1.5, 0, 0.3],
  'tech:clean': ['drive_ready', 'ui', 0.45, 1.05, 0.06, 0.3],
  'tech:broken': ['shield_down', 'cue', 0.5, 1.15, 0, 0.3],
};
export class TechVoice {
  private last = new Map<string, number>();
  constructor(private readonly audio: AbilityAudio) {}
  handle(ev: AbilityEvent, now: number) {
    const v = VOICE[ev.kind];
    if (!v || now - (this.last.get(ev.kind) ?? -9) < v[5]) return;
    this.last.set(ev.kind, now);
    const stepped = v[4] > 0 ? v[4] * ((ev.n ?? 1) - 1) : 0;
    this.audio.play(v[0], v[1], v[2], v[3] + stepped);
  }
}
