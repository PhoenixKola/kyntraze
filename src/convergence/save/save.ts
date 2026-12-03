/** Convergence profile: its own versioned key (normal, ?qa=1 in dev, ?unlock=all), never read or written by another mode. Invalid data is quarantined and replaced with defaults. No permanent stat boosts live here: only settings and trial records. */
import { isUnlockAll } from '../../sim/SaveSystem';

export const SAVE_VERSION = 1, SAVE_KEY = 'kyntraze-convergence-v1', QA_KEY = 'kyntraze-convergence-v1-qa', UNLOCK_ALL_KEY = 'kyntraze-convergence-v1-unlockall', SIZE_LIMIT = 100_000;
export type Speed = 1 | 1.5 | 2;
export type PrepTimer = 'standard' | 'long' | 'off';
export type ArenaId = 'gloam' | 'ashen' | 'aether' | 'paradox';
export const ARENAS: ArenaId[] = ['gloam', 'ashen', 'aether', 'paradox'];
export interface Settings { master: number; music: number; sfx: number; mute: boolean; reducedEffects: boolean; reducedMotion: boolean; speed: Speed; prepTimer: PrepTimer; hints: boolean; arena: ArenaId }
export interface TrialRecord { played: number; won: number; lost: number; bestIntegrity: number | null; lastSeed: number | null }
export interface ConvergenceProfile { v: 1; settings: Settings; trial: TrialRecord }
export const defaultSettings = (): Settings => ({ master: 0.8, music: 0.5, sfx: 0.8, mute: false, reducedEffects: false, reducedMotion: false, speed: 1, prepTimer: 'standard', hints: true, arena: 'aether' });
export const blankProfile = (): ConvergenceProfile => ({ v: 1, settings: defaultSettings(), trial: { played: 0, won: 0, lost: 0, bestIntegrity: null, lastSeed: null } });
const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
/** Unknown or damaged fields fall back to defaults field by field; a wrong version or a non-object is rejected. */
export function parseProfile(text: string): { ok: true; profile: ConvergenceProfile } | { ok: false; why: string } {
  if (text.length > SIZE_LIMIT) return { ok: false, why: 'too large' };
  let raw: unknown; try { raw = JSON.parse(text); } catch { return { ok: false, why: 'not valid JSON' }; }
  if (!raw || typeof raw !== 'object') return { ok: false, why: 'not a profile' };
  const r = raw as Record<string, unknown>; if (r.v !== SAVE_VERSION) return { ok: false, why: 'unknown version' };
  const d = defaultSettings(), s = (r.settings && typeof r.settings === 'object' ? r.settings : {}) as Record<string, unknown>, t = (r.trial && typeof r.trial === 'object' ? r.trial : {}) as Record<string, unknown>;
  return { ok: true, profile: { v: 1,
    settings: { master: num(s.master, 0, 1, d.master), music: num(s.music, 0, 1, d.music), sfx: num(s.sfx, 0, 1, d.sfx), mute: bool(s.mute, d.mute), reducedEffects: bool(s.reducedEffects, d.reducedEffects), reducedMotion: bool(s.reducedMotion, d.reducedMotion),
      speed: s.speed === 1.5 || s.speed === 2 ? s.speed : 1, prepTimer: s.prepTimer === 'long' || s.prepTimer === 'off' ? s.prepTimer : 'standard', hints: bool(s.hints, d.hints), arena: ARENAS.includes(s.arena as ArenaId) ? s.arena as ArenaId : d.arena },
    trial: { played: num(t.played, 0, 1e6, 0) | 0, won: num(t.won, 0, 1e6, 0) | 0, lost: num(t.lost, 0, 1e6, 0) | 0, bestIntegrity: t.bestIntegrity === null ? null : num(t.bestIntegrity, 0, 80, 0), lastSeed: t.lastSeed === null ? null : num(t.lastSeed, 0, 4294967295, 0) } } };
}
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }
export function browserKV(): KV { try { const t = '__cv'; localStorage.setItem(t, '1'); localStorage.removeItem(t); return localStorage; } catch { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; } }
export function activeKey(): string { try { return import.meta.env.DEV && new URLSearchParams(location.search).get('qa') === '1' ? QA_KEY : isUnlockAll() ? UNLOCK_ALL_KEY : SAVE_KEY; } catch { return SAVE_KEY; } }
export function loadProfile(kv: KV, key = activeKey()): ConvergenceProfile {
  const read = (k: string) => { try { const t = kv.getItem(k); if (!t) return null; const r = parseProfile(t); if (r.ok) return r.profile; kv.setItem(`${k}.quarantine`, t.slice(0, SIZE_LIMIT)); return null; } catch { return null; } };
  return read(key) ?? read(`${key}.bak`) ?? blankProfile();
}
export function writeProfile(kv: KV, p: ConvergenceProfile, key = activeKey()): boolean {
  try { const text = JSON.stringify(p), old = kv.getItem(key); if (old && parseProfile(old).ok) kv.setItem(`${key}.bak`, old); kv.setItem(key, text); return kv.getItem(key) === text; } catch { return false; }
}
