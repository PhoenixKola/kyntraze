/** Overdrive of a hero registered after B64 (the companion fuses into the hero for a short, bounded time). The four shipped heroes keep their own meters
 * and ticks in KaiCombat / RenCombat / SoraCombat / VexCombat; any other hero declares a spec here and the shared lifecycle below runs it: the meter
 * fills only while transformed from real hits and kills (windowed so a swarm cannot fill it at once), G starts it once, the timer ends it exactly once
 * (expiry, base form, death or a reveal), and everything it adds is read from the spec. */
import type { GameState, InputState } from './GameState';
import { emit } from './HeroSystem';
import { hasLegacyRushKit } from './heroProgress';

export interface OverdriveSpec {
  /** seconds of fusion */ duration: number /** meter points (of 100) per hit / per kill, and the per-window hit budget that bounds a swarm */;
  perHit: number;
  perKill: number;
  window: number;
  windowHits: number;
  /** multipliers while fused (the same readout the HUD shows) */ dmgMul: number;
  speedMul: number;
  /** presentation events (namespaced) */ startEvent: `${string}:${string}`;
  endEvent: `${string}:${string}`;
}
const SPECS = new Map<string, OverdriveSpec>();
export function registerOverdrive(hero: string, spec: OverdriveSpec) {
  if (hasLegacyRushKit(hero) || SPECS.has(hero)) throw new Error(`overdrive for "${hero}" is already registered`);
  for (const k of ['duration', 'perHit', 'perKill', 'window', 'windowHits', 'dmgMul', 'speedMul'] as const)
    if (!(spec[k] > 0) || !Number.isFinite(spec[k])) throw new Error(`overdrive "${hero}": ${k} must be a positive number`);
  if (spec.duration > 30 || spec.dmgMul > 2 || spec.speedMul > 1.5) throw new Error(`overdrive "${hero}": outside the bounded envelope`);
  SPECS.set(hero, spec);
}
export const overdriveOf = (hero: string): OverdriveSpec | undefined => SPECS.get(hero);
/** damage / speed multipliers of an active Overdrive for any hero that has one (shipped heroes use the shared Primal constants) */
export const hasOverdrive = (hero: string) => hasLegacyRushKit(hero) || SPECS.has(hero);

export function registeredOdGain(s: GameState, kill = false) {
  const sp = SPECS.get(s.hero),
    p = s.player;
  if (!sp || p.form < 1 || p.odT > 0) return;
  const w = (s.hx.odWin ??= { t: -9, n: 0 });
  if (s.time - w.t >= sp.window) {
    w.t = s.time;
    w.n = 0;
  }
  const cost = kill ? 2 : 1;
  if (w.n + cost > sp.windowHits) return;
  w.n += cost;
  p.odMeter = Math.min(100, p.odMeter + (kill ? sp.perKill : sp.perHit));
}
function registeredOdReady(s: GameState): boolean {
  const p = s.player;
  return SPECS.has(s.hero) && p.form >= 1 && p.odT <= 0 && p.odMeter >= 100 && s.phase === 'running' && !s.cinema && p.hp > 0;
}
export function registeredOdStart(s: GameState): boolean {
  const sp = SPECS.get(s.hero),
    p = s.player;
  if (!sp || !registeredOdReady(s)) return false;
  p.odMeter = 0;
  p.odT = sp.duration;
  emit(s, sp.startEvent, p.x, p.y, p.form);
  return true;
}
/** one tick: countdown and the single end event (also when Drive ends, the hero dies or a reveal starts) */
export function registeredOdTick(s: GameState, dt: number) {
  const sp = SPECS.get(s.hero),
    p = s.player;
  if (!sp || p.odT <= 0) return;
  if (p.hp <= 0 || s.cinema || p.form < 1) {
    p.odT = 0;
    emit(s, sp.endEvent, p.x, p.y, p.form);
    return;
  }
  p.odT -= dt;
  if (p.odT <= 0) {
    p.odT = 0;
    emit(s, sp.endEvent, p.x, p.y, p.form);
  }
}
/** G (the shared Overdrive key) for a registered hero: starts on the press edge only */
export function registeredCombatInput(
  s: GameState,
  input: InputState,
  prev: { sig: boolean; od: boolean },
  onSig?: (s: GameState) => void,
): { sig: boolean; od: boolean } {
  const odDown = !!input.od,
    sigDown = !!(input.sig || input.sigHeld);
  if (odDown && !prev.od) registeredOdStart(s);
  s.sigHeld = !!input.sigHeld;
  if (sigDown && !prev.sig) onSig?.(s);
  return { sig: sigDown, od: odDown };
}
