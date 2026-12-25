/** Pass D2: which of a flying hero's actions keep the flight and which first come down to the ground. Keyed by hero, form and action; a hero
 *  without an entry keeps the old rule (any cast or ultimate ends the flight). 'air' = the cast keeps the flight and its budget while it winds up,
 *  fires and recovers; 'ground' = accepting it ends the flight on the same tick (no slam) and the cast runs from the spot under Kai, so the
 *  descent overlaps the cast's own wind-up instead of adding a lock. */
import type { AbilityKind, GameState } from './GameState';
import { blocked } from './CollisionSystem';

export type AirSlot = 'auto' | 'q' | 'e' | 'r' | 'v' | 'ult';
export type AirMode = 'air' | 'ground';
type FormTable = Record<AirSlot, AirMode>;

const KAI: Record<1 | 2 | 3, FormTable> = {
  /** Flarebound: hand projectiles, ground pillars and the aimed furnace all cast from the air; Solar Vortex lunges on foot */
  1: { auto: 'air', q: 'air', e: 'air', r: 'air', v: 'ground', ult: 'ground' },
  /** Cometheart: Meteor Drive and Dragonfang Rush are ground lunges; Cometbreaker Cannon fires braced in the air */
  2: { auto: 'air', q: 'ground', e: 'ground', r: 'air', v: 'ground', ult: 'ground' },
  /** Stillfire Apex: Silver Echo and Silver Rift cast from the air; Instinct Reversal's strike chain and Singularity Palm need the ground */
  3: { auto: 'air', q: 'air', e: 'air', r: 'ground', v: 'ground', ult: 'ground' },
};
const POLICY: Record<string, Record<number, FormTable>> = { kai: KAI };

const CAST_SLOT: Record<AbilityKind, AirSlot> = {
  signature: 'v',
  beam: 'e',
  sphere: 'r',
  dragon: 'e',
  comet: 'r',
  rift: 'e',
  reversal: 'r',
  scatter: 'q',
  meteor: 'q',
  flare: 'e',
  crucible: 'r',
};

/** null when the hero has no flight action table (the caller keeps its old behaviour) */
export function airMode(hero: string, form: number, slot: AirSlot): AirMode | null {
  const t = POLICY[hero]?.[form];
  return t ? t[slot] : null;
}
export const hasAirPolicy = (hero: string) => !!POLICY[hero];

/** True while something the fighter is doing forbids flight: a ground-mode cast, the ultimate, a reveal, death. Air-mode casts keep the flight. */
export function flightBusy(s: GameState): boolean {
  const p = s.player;
  if (s.cinema || p.hp <= 0 || p.form < 1 || s.b22.ult.act) return true;
  const c = s.cast;
  if (!c) return false;
  return airMode(s.hero, p.form, CAST_SLOT[c.kind]) !== 'air';
}

/** Called by a cast's start before it commits: a ground-mode action requested in the air is refused while Kai hovers over a prop (it would come
 *  down inside it). The input buffer retries it for its usual window, so nothing is spent twice and nothing is queued past that window. */
export function airCastAllowed(s: GameState, slot: AirSlot): boolean {
  const p = s.player;
  if (p.flyT <= 0) return true;
  if (airMode(s.hero, p.form, slot) !== 'ground') return true;
  return !blocked(p.x, p.y, p.radius);
}
