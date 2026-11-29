/** Fracture Legends save: its own versioned key (never the Rush or Tactics saves), validated on load, with a verified write and a backup generation. `?unlock=all` uses a separate store. Nothing is locked: all four starter decks, every card and every champion chain are open from the start. Unlock-all adds the showcase duel. */
import { isUnlockAll } from '../../sim/SaveSystem';
import { ALL_DECKS, type Deck } from '../content/decks';

export const SAVE_VERSION = 1, SAVE_KEY = 'kyntraze-legends-v1', QA_KEY = 'kyntraze-legends-v1-qa', UNLOCK_ALL_KEY = 'kyntraze-legends-v1-unlockall';
export type Speed = 'normal' | 'fast' | 'instant';
export type Volume = 'full' | 'half' | 'low';
export const VOLUME: Record<Volume, number> = { full: 1, half: 0.55, low: 0.28 };
export interface Settings { speed: Speed; reduced: boolean; sound: boolean; autoPass: boolean; volume: Volume }
export interface LegendsSave { v: 1; settings: Settings; deck: Deck['id']; opponent: Deck['id'] | 'random'; record: { wins: number; losses: number; draws: number } }
const prefersStill = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
export const blankSave = (): LegendsSave => ({ v: SAVE_VERSION, settings: { speed: 'normal', reduced: prefersStill(), sound: true, autoPass: true, volume: 'full' }, deck: 'kai', opponent: 'random', record: { wins: 0, losses: 0, draws: 0 } });
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
const isDeck = (v: unknown): v is Deck['id'] => ALL_DECKS.some(d => d.id === v);
export function validate(raw: unknown): LegendsSave | null {
  if (!raw || typeof raw !== 'object') return null; const o = raw as Partial<LegendsSave>; if (o.v !== SAVE_VERSION) return null;
  const st = (o.settings ?? {}) as Partial<Settings>, n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  return { v: SAVE_VERSION, settings: { speed: st.speed === 'fast' || st.speed === 'instant' ? st.speed : 'normal', reduced: !!st.reduced, sound: st.sound !== false, autoPass: st.autoPass !== false, volume: st.volume === 'half' || st.volume === 'low' ? st.volume : 'full' }, deck: isDeck(o.deck) ? o.deck : 'kai', opponent: isDeck(o.opponent) ? o.opponent : 'random', record: { wins: n(o.record?.wins), losses: n(o.record?.losses), draws: n(o.record?.draws) } };
}
export function loadSave(kv: KV, key = activeKey()): LegendsSave {
  const read = (k: string) => { try { const t = kv.getItem(k); return t ? validate(JSON.parse(t)) : null; } catch { return null; } };
  return read(key) ?? read(`${key}.bak`) ?? blankSave();
}
export function writeSave(kv: KV, save: LegendsSave, key = activeKey()): boolean {
  try {
    const text = JSON.stringify(save), old = kv.getItem(key);
    if (old) { try { if (validate(JSON.parse(old))) kv.setItem(`${key}.bak`, old); } catch { /* corrupt: keep the older backup */ } }
    kv.setItem(key, text); return kv.getItem(key) === text;
  } catch { return false; }
}
export function browserKV(): KV { try { const t = '__lg'; localStorage.setItem(t, '1'); localStorage.removeItem(t); return localStorage; } catch { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } }; } }
export function activeKey(): string { try { return import.meta.env.DEV && new URLSearchParams(location.search).get('qa') === '1' ? QA_KEY : isUnlockAll() ? UNLOCK_ALL_KEY : SAVE_KEY; } catch { return SAVE_KEY; } }
