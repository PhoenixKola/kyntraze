/** Fracture Legends profile: its own versioned key (never the Rush or Tactics saves), validated on load and import, with a verified write, a backup generation and quarantine of damaged data. `?unlock=all` uses a separate store. Version 2 (B48) adds the collection, shards, milestones, decks and the reward ledger; version 1 profiles are carried over. */
import { isUnlockAll } from '../../sim/SaveSystem';
import { PAY, cap, starterOwned } from '../collection/economy';
import { CARD } from '../content/cards';
import { ALL_DECKS } from '../content/decks';
import type { HeroId } from '../core/types';

export const SAVE_VERSION = 2, SAVE_KEY = 'kyntraze-legends-v1', QA_KEY = 'kyntraze-legends-v1-qa', UNLOCK_ALL_KEY = 'kyntraze-legends-v1-unlockall', SIZE_LIMIT = 200_000;
export type Speed = 'normal' | 'fast' | 'instant';
export type Volume = 'full' | 'half' | 'low';
export const VOLUME: Record<Volume, number> = { full: 1, half: 0.55, low: 0.28 };
export interface Settings { speed: Speed; reduced: boolean; sound: boolean; autoPass: boolean; volume: Volume }
/** a deck the player built; it may be an unfinished draft */
export interface Preset { id: string; name: string; cards: Record<string, number> }
export interface LegendsSave {
  v: 2; settings: Settings; deck: string; opponent: string; record: { wins: number; losses: number; draws: number };
  owned: Record<string, number>; shards: number; wins: Record<HeroId, number>; tops: Record<HeroId, number>; beaten: Record<string, number>; claimed: string[]; ledger: string[]; decks: Preset[];
  /** reserved for the card adventure (B50) */ adventure: null;
}
const prefersStill = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const heroes = (f: (h: HeroId) => number): Record<HeroId, number> => ({ kai: f('kai'), ren: f('ren'), sora: f('sora'), vex: f('vex') });
export const blankSave = (): LegendsSave => ({ v: SAVE_VERSION, settings: { speed: 'normal', reduced: prefersStill(), sound: true, autoPass: true, volume: 'full' }, deck: 'kai', opponent: 'random', record: { wins: 0, losses: 0, draws: 0 }, owned: starterOwned(), shards: PAY.start, wins: heroes(() => 0), tops: heroes(() => 0), beaten: {}, claimed: [], ledger: [], decks: [], adventure: null });
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1e7, Math.max(0, Math.floor(v))) : 0);
const strings = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length < 80).slice(-max) : []);
const collectible = (id: string) => Object.hasOwn(CARD, id) && CARD[id].kind !== 'form' && CARD[id].kind !== 'overdrive';
const counts = (v: unknown): Record<string, number> => Object.fromEntries(Object.entries(obj(v)).flatMap(([id, c]) => (collectible(id) && n(c) > 0 ? [[id, Math.min(cap(id), n(c))] as [string, number]] : [])));
export function validate(raw: unknown): LegendsSave | null {
  const o = obj(raw); if (o.v !== 1 && o.v !== SAVE_VERSION) return null;
  const base = blankSave(), st = obj(o.settings), rec = obj(o.record), old = o.v === 1;
  const seen = new Set<string>();
  const decks: Preset[] = (old || !Array.isArray(o.decks) ? [] : (o.decks as unknown[])).flatMap(d => { const p = obj(d); if (typeof p.id !== 'string' || !/^p[a-z0-9]{1,20}$/.test(p.id) || seen.has(p.id)) return []; seen.add(p.id); return [{ id: p.id, name: typeof p.name === 'string' && p.name.trim() ? p.name.slice(0, 40) : 'Deck', cards: counts(p.cards) }]; }).slice(0, PAY.presets);
  const known = (v: unknown): v is string => ALL_DECKS.some(d => d.id === v) || decks.some(d => d.id === v);
  const owned = old ? base.owned : counts(o.owned);
  // the starter copies can never be lost
  for (const [id, c] of Object.entries(base.owned)) owned[id] = Math.max(owned[id] ?? 0, c);
  return {
    v: SAVE_VERSION,
    settings: { speed: st.speed === 'fast' || st.speed === 'instant' ? st.speed : 'normal', reduced: !!st.reduced, sound: st.sound !== false, autoPass: st.autoPass !== false, volume: st.volume === 'half' || st.volume === 'low' ? st.volume : 'full' },
    deck: known(o.deck) ? o.deck : 'kai', opponent: ALL_DECKS.some(d => d.id === o.opponent) ? (o.opponent as string) : 'random',
    record: { wins: n(rec.wins), losses: n(rec.losses), draws: n(rec.draws) }, owned, shards: old ? base.shards : n(o.shards),
    wins: heroes(h => n(obj(o.wins)[h])), tops: heroes(h => n(obj(o.tops)[h])), beaten: Object.fromEntries(Object.entries(obj(o.beaten)).filter(([k]) => k.length < 40).map(([k, v]) => [k, n(v)])),
    claimed: strings(o.claimed, 100), ledger: strings(o.ledger, PAY.ledger), decks, adventure: null,
  };
}
/** Text from a file or an import box. Refuses oversized, unreadable and newer data. */
export function parseProfile(text: string): { ok: true; save: LegendsSave } | { ok: false; why: string } {
  if (text.length > SIZE_LIMIT) return { ok: false, why: 'That file is too large to be a Legends profile' };
  let raw: unknown; try { raw = JSON.parse(text); } catch { return { ok: false, why: 'That is not readable profile data' }; }
  const v = obj(raw).v; if (typeof v === 'number' && v > SAVE_VERSION) return { ok: false, why: 'That profile comes from a newer version' };
  const save = validate(raw); return save ? { ok: true, save } : { ok: false, why: 'That is not a Legends profile' };
}
export function loadSave(kv: KV, key = activeKey()): LegendsSave {
  const read = (k: string) => { try { const t = kv.getItem(k); if (!t) return null; const r = parseProfile(t); if (r.ok) return r.save; kv.setItem(`${k}.quarantine`, t.slice(0, SIZE_LIMIT)); return null; } catch { return null; } };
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
