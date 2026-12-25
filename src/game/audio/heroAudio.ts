/** What each hero brings to the sound of a run. */
import type { AbilityEvent } from '../../sim/abilityEvents';

export const musicArena = (a: string): 'gloam' | 'ashen' | 'aetherfall' | 'paradox' =>
  a === 'seam' ? 'ashen' : a === 'archive' ? 'paradox' : (a as 'gloam');
/** seconds of near-silence between the finale boss falling and the victory theme */
export const VICTORY_BEAT_S = 1.7;
export interface HeroAudioApi {
  play(name: string, slot: 'charge' | 'fire' | 'burst' | 'pulse' | 'misc' | 'aura' | 'hit' | 'cue', vol?: number, rate?: number): void;
  stop(slot: 'charge' | 'fire' | 'burst' | 'pulse' | 'misc' | 'aura', fadeS?: number): void;
}
export interface HeroAudio {
  sounds: readonly string[];
  url(name: string): string;
  handle(api: HeroAudioApi, ev: AbilityEvent, form: number): boolean;
}
export const HERO_AUDIO = new Map<string, HeroAudio>();
export function registerHeroAudio(hero: string, a: HeroAudio) {
  if (HERO_AUDIO.has(hero)) throw new Error(`hero audio for "${hero}" is already registered`);
  HERO_AUDIO.set(hero, a);
}
/** B19: the very frequent tiny sounds (Ren's auto punches, Sora's needles) share two voices and a minimum gap, so a fast fire rate can never become a buzz. */
export const HERO_ZAP = { maxVoices: 2, minGap: 0.1 } as const;
