/** B67 Nemesis record ledger: its own storage keys (never the game save), three isolated stores (normal, ?unlock=all, dev QA), additive and tolerant parsing, local-only progress. Training and unlock-all duels never earn anything; a duel result is counted once per run id. */
import { profileKey } from '../core/profileStore';
import { browserKV, type KV } from '../nexus/save/profile';
import { RIVAL_IDS, type RivalId, type Tier } from './types';

export const NEM_KEY = 'kyntraze-nemesis-v1', NEM_QA_KEY = 'kyntraze-nemesis-v1-qa', NEM_UNLOCK_KEY = 'kyntraze-nemesis-v1-unlockall', NEM_LIMIT = 8000;
export const FEATS = ['clash', 'untouched', 'swift', 'breaker'] as const;
export type Feat = (typeof FEATS)[number];
export const FEAT_INFO: Record<Feat, { name: string; rule: string }> = {
  clash: { name: 'Clash Victor', rule: 'Win a telegraphed-ultimate clash.' },
  untouched: { name: 'Untouched', rule: 'Defeat the rival without taking a single hit.' },
  swift: { name: 'Swift Verdict', rule: 'Defeat the rival in under two and a half minutes.' },
  breaker: { name: 'Bond Breaker', rule: 'Interrupt a companion assist before it lands.' },
};
export const SWIFT_SECONDS = 150;
export interface RivalRecord { /** victories per tier [standard, veteran] */ wins: [number, number]; attempts: number; /** best time per tier in seconds (0 = none) */ best: [number, number]; feats: Partial<Record<Feat, true>> }
export interface NemesisProfile { v: 1; r: Partial<Record<RivalId, RivalRecord>>; /** run ids already counted, newest last */ ledger: string[]; seen: { codex?: true } }
export const blankRecord = (): RivalRecord => ({ wins: [0, 0], attempts: 0, best: [0, 0], feats: {} });
export const blankNemesis = (): NemesisProfile => ({ v: 1, r: {}, ledger: [], seen: {} });
export const nemesisKey = (): string => { return profileKey({ normal: NEM_KEY, unlockall: NEM_UNLOCK_KEY, qa: NEM_QA_KEY }); };
export const nemesisEarnsHere = (): boolean => nemesisKey() === NEM_KEY;

const rec = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const int = (x: unknown, hi: number) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= hi ? x : 0);
const sec = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 && x < 7200 ? Math.round(x * 10) / 10 : 0);
export function parseNemesis(text: string | null): NemesisProfile | null {
  if (!text || text.length > NEM_LIMIT) return null;
  let raw: unknown; try { raw = JSON.parse(text); } catch { return null; }
  const r = rec(raw); if (r.v !== 1) return null; const out = blankNemesis(), rr = rec(r.r);
  for (const id of RIVAL_IDS) if (id in rr) {
    const x = rec(rr[id]), w = Array.isArray(x.wins) ? x.wins : [], b = Array.isArray(x.best) ? x.best : [], f = rec(x.feats), o = blankRecord();
    o.wins = [int(w[0], 9999), int(w[1], 9999)]; o.best = [o.wins[0] ? sec(b[0]) : 0, o.wins[1] ? sec(b[1]) : 0]; o.attempts = Math.max(int(x.attempts, 99999), o.wins[0] + o.wins[1]);
    for (const k of FEATS) if (f[k] === true) o.feats[k] = true; out.r[id] = o;
  }
  out.ledger = Array.isArray(r.ledger) ? r.ledger.filter((x): x is string => typeof x === 'string' && x.length <= 64).slice(-60) : [];
  out.seen = rec(r.seen).codex === true ? { codex: true } : {}; return out;
}
export function loadNemesis(kv: KV = browserKV(), key = nemesisKey()): NemesisProfile {
  try {
    const cur = parseNemesis(kv.getItem(key)); if (cur) return cur;
    const raw = kv.getItem(key); if (raw) { try { kv.setItem(`${key}-corrupt`, raw.slice(0, NEM_LIMIT)); } catch { /* storage full */ } }
    return parseNemesis(kv.getItem(`${key}-bak`)) ?? blankNemesis();
  } catch { return blankNemesis(); }
}
export function saveNemesis(p: NemesisProfile, kv: KV = browserKV(), key = nemesisKey()): boolean {
  try { const prev = kv.getItem(key); if (prev && parseNemesis(prev)) { try { kv.setItem(`${key}-bak`, prev); } catch { /* a failed backup must not block the record itself */ } } kv.setItem(key, JSON.stringify(p)); return true; } catch { return false; }
}
export const recordOf = (p: NemesisProfile, id: RivalId): RivalRecord => p.r[id] ?? blankRecord();
export const featCount = (p: NemesisProfile, id: RivalId) => FEATS.filter(f => recordOf(p, id).feats[f]).length;
/** Veteran is opened by a Standard victory over that rival (everything is open in the unlock-all store) */
export const veteranOpen = (p: NemesisProfile, id: RivalId, all = nemesisKey() === NEM_UNLOCK_KEY): boolean => all || recordOf(p, id).wins[0] > 0;
/** the cosmetic rewards a record has earned (display only; never any combat power) */
export function crestsOf(p: NemesisProfile, id: RivalId, all = nemesisKey() === NEM_UNLOCK_KEY) { if (all) return { codex: true, crest: true, banner: true }; const r = recordOf(p, id); return { codex: r.wins[0] + r.wins[1] > 0, crest: r.wins[1] > 0, banner: featCount(p, id) >= 3 }; }   // the unlock-all store previews every cosmetic (labelled, earns nothing)
export const allStandard = (p: NemesisProfile) => RIVAL_IDS.every(i => recordOf(p, i).wins[0] > 0);

export interface DuelResult { runId: string; rival: RivalId; tier: Tier; training: boolean; won: boolean; seconds: number; hurt: number; clashWins: number; interrupts: number; eligible: boolean }
/** fold one finished duel into a profile: a counted run id, a training or ineligible duel and a repeat change nothing */
export function ingestDuel(p: NemesisProfile, d: DuelResult): { profile: NemesisProfile; newFeats: Feat[]; first: boolean } {
  if (!d.eligible || d.training || p.ledger.includes(d.runId)) return { profile: p, newFeats: [], first: false };
  const rec0 = recordOf(p, d.rival), t = d.tier === 'veteran' ? 1 : 0, r: RivalRecord = { wins: [...rec0.wins], attempts: Math.min(99999, rec0.attempts + 1), best: [...rec0.best], feats: { ...rec0.feats } }, newFeats: Feat[] = [];
  const first = d.won && r.wins[0] + r.wins[1] === 0;
  if (d.won) {
    r.wins[t] = Math.min(9999, r.wins[t] + 1); r.best[t] = r.best[t] ? Math.min(r.best[t], sec(d.seconds) || r.best[t]) : sec(d.seconds);
    const earned: Feat[] = [d.clashWins > 0 ? 'clash' : null, d.hurt === 0 ? 'untouched' : null, d.seconds < SWIFT_SECONDS ? 'swift' : null, d.interrupts > 0 ? 'breaker' : null].filter((x): x is Feat => !!x);
    for (const f of earned) if (!r.feats[f]) { r.feats[f] = true; newFeats.push(f); }
  }
  return { profile: { ...p, r: { ...p.r, [d.rival]: r }, ledger: [...p.ledger, d.runId].slice(-60) }, newFeats, first };
}
export const resetNemesis = (kv: KV = browserKV(), key = nemesisKey()): NemesisProfile => { try { kv.removeItem?.(key); kv.removeItem?.(`${key}-bak`); } catch { /* blocked */ } return blankNemesis(); };
