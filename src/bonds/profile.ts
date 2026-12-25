/** BondProfileV1: the shared, additive bond namespace (its own storage keys, separate from every game's save). Normal, ?unlock=all and dev-QA runs use
 * three isolated stores; a corrupt store is stashed and the last good backup restored; export/import is an explicit action that merges by maximum and
 * never resets anything. Progress is LOCAL: it cannot be trusted across computers and online play never writes it. */
import { profileKey } from '../core/profileStore';
import { browserKV, type KV } from '../nexus/save/profile';
import { BOND_RULES, TRIAL_IDS, type BondStage, type TrialId, companionIds, isCompanionId } from './model';
import { artOf } from './arts';

export const BOND_KEY = 'kyntraze-bonds-v1',
  BOND_QA_KEY = 'kyntraze-bonds-v1-qa',
  BOND_UNLOCK_KEY = 'kyntraze-bonds-v1-unlockall',
  BOND_LIMIT = 12000;
export interface BondCounters {
  merges: number;
  best: number;
}
export interface CompanionBond {
  /** distinct bosses defeated together, newest last (bounded) */ foes: string[];
  stage: BondStage;
  trials: Partial<Record<TrialId, true>>;
  counters: BondCounters;
  /** the body the owner chose to show (never above the owned stage) */ look: BondStage;
  /** the chosen Bond Art, or null for the original behaviour */ art: string | null;
  /** growth ceremonies already played */ ceremony: { 2?: true; 3?: true };
}
export interface BondProfile {
  v: 1;
  c: Record<string, CompanionBond> /** deduplication ledger of finalised events, newest last, bounded */;
  ledger: string[] /** which milestones came from the existing save when first imported */;
  imported: string[] /** a Bond Art banner / tutorial flag */;
  seen: { intro?: true };
}
export const blankBond = (): CompanionBond => ({
  foes: [],
  stage: 1,
  trials: {},
  counters: { merges: 0, best: 0 },
  look: 1,
  art: null,
  ceremony: {},
});
export const blankProfile = (): BondProfile => ({ v: 1, c: {}, ledger: [], imported: [], seen: {} });
export const bondKey = (): string => {
  return profileKey({ normal: BOND_KEY, unlockall: BOND_UNLOCK_KEY, qa: BOND_QA_KEY });
};
/** achievements are earned in the normal store only; the unlock-all and QA stores keep choices and never mint trials */
export const bondEarnsHere = (): boolean => bondKey() === BOND_KEY;

const rec = (x: unknown): Record<string, unknown> =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
const int = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi ? x : d);
/** the stage the trials grant (a stage never decays, so the caller keeps the larger of this and the stored one) */
export function stageFromTrials(t: Partial<Record<TrialId, true>>): BondStage {
  const n = (ids: readonly TrialId[]) => ids.filter(i => t[i]).length;
  return n(BOND_RULES.tier2) >= BOND_RULES.need ? (n(BOND_RULES.tier3) >= BOND_RULES.need ? 3 : 2) : 1;
}
function cleanBond(raw: unknown): CompanionBond {
  const r = rec(raw),
    b = blankBond(),
    t = rec(r.trials),
    ce = rec(r.ceremony),
    k = rec(r.counters);
  for (const id of TRIAL_IDS) if (t[id] === true) b.trials[id] = true;
  b.stage = Math.max(int(r.stage, 1, 3, 1), stageFromTrials(b.trials)) as BondStage;
  const open = bondKey() === BOND_UNLOCK_KEY; // the unlock-all store has every stage open, so its look and art must not be clamped to the (always 1) earned stage
  b.look = (open ? int(r.look, 1, 3, 1) : Math.min(b.stage, int(r.look, 1, 3, 1))) as BondStage;
  b.foes = Array.isArray(r.foes)
    ? [...new Set(r.foes.filter((x): x is string => typeof x === 'string' && /^[a-z0-9_:]{1,32}$/.test(x)))].slice(0, 12)
    : [];
  b.counters = { merges: int(k.merges, 0, BOND_RULES.counterCap, 0), best: int(k.best, 0, 9999, 0) };
  if (ce[2] === true && b.stage >= 2) b.ceremony[2] = true;
  if (ce[3] === true && b.stage >= 3) b.ceremony[3] = true;
  const a = typeof r.art === 'string' ? artOf(r.art) : undefined;
  b.art = a && (open || a.stage <= b.stage) ? a.id : null;
  return b;
}
/** Field by field: a wrong version or non-object gives null; damaged fields fall back to defaults; unknown companion ids are dropped (never used to grant anything). */
export function parseBond(text: string | null): BondProfile | null {
  if (!text || text.length > BOND_LIMIT) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const r = rec(raw);
  if (r.v !== 1) return null;
  const out = blankProfile(),
    c = rec(r.c);
  for (const id of companionIds()) if (id in c) out.c[id] = cleanBond(c[id]);
  out.ledger = Array.isArray(r.ledger)
    ? r.ledger.filter((x): x is string => typeof x === 'string' && x.length <= 64).slice(-BOND_RULES.ledger)
    : [];
  out.imported = Array.isArray(r.imported)
    ? r.imported.filter((x): x is string => typeof x === 'string' && x.length <= 40).slice(0, 32)
    : [];
  out.seen = rec(r.seen).intro === true ? { intro: true } : {};
  return out;
}
export const bondOf = (p: BondProfile, id: string): CompanionBond => p.c[id] ?? blankBond();
/** what the game shows and uses: in the unlock-all store every stage is open (still separate, still earns nothing) */
export const effectiveStage = (p: BondProfile, id: string, all = bondKey() === BOND_UNLOCK_KEY): BondStage =>
  all && isCompanionId(id) ? 3 : bondOf(p, id).stage;
export const effectiveLook = (p: BondProfile, id: string, all?: boolean): BondStage =>
  Math.min(effectiveStage(p, id, all), bondOf(p, id).look) as BondStage;
export const effectiveArt = (p: BondProfile, id: string, all?: boolean): string | null => {
  const a = artOf(bondOf(p, id).art);
  return a && a.companion === id && a.stage <= effectiveStage(p, id, all) ? a.id : null;
};

export function loadBond(kv: KV = browserKV(), key = bondKey()): BondProfile {
  try {
    const cur = parseBond(kv.getItem(key));
    if (cur) return cur;
    const raw = kv.getItem(key);
    if (raw) {
      try {
        kv.setItem(`${key}-corrupt`, raw.slice(0, BOND_LIMIT));
      } catch {
        /* storage full */
      }
    } // keep the damaged text for support, never silently discard
    return parseBond(kv.getItem(`${key}-bak`)) ?? blankProfile();
  } catch {
    return blankProfile();
  }
}
export function saveBond(p: BondProfile, kv: KV = browserKV(), key = bondKey()): boolean {
  try {
    const prev = kv.getItem(key);
    if (prev && parseBond(prev)) {
      try {
        kv.setItem(`${key}-bak`, prev);
      } catch {
        /* a failed backup must not block the record itself */
      }
    }
    kv.setItem(key, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}
/** the named shared action: a self-describing document of this profile only */
export function exportBond(p: BondProfile): string {
  return JSON.stringify({ kyntraze: 'bond-profile', ...p });
}
/** import merges by maximum (stage, trials, counters, ceremonies) and keeps this device's choices; a document that does not parse changes nothing */
export function importBond(cur: BondProfile, text: string): { profile: BondProfile; ok: boolean } {
  const inc = parseBond(text);
  if (!inc) return { profile: cur, ok: false };
  const out: BondProfile = { ...cur, c: { ...cur.c }, ledger: [...new Set([...cur.ledger, ...inc.ledger])].slice(-BOND_RULES.ledger) };
  for (const id of Object.keys(inc.c)) {
    const a = bondOf(cur, id),
      b = inc.c[id],
      t = { ...a.trials, ...b.trials },
      stage = Math.max(a.stage, b.stage, stageFromTrials(t)) as BondStage;
    out.c[id] = cleanBond({
      ...a,
      stage,
      trials: t,
      counters: { merges: Math.max(a.counters.merges, b.counters.merges), best: Math.max(a.counters.best, b.counters.best) },
      foes: [...new Set([...a.foes, ...b.foes])].slice(0, 12),
      ceremony: { ...a.ceremony, ...b.ceremony },
    });
  }
  return { profile: out, ok: true };
}
export const resetBond = (kv: KV = browserKV(), key = bondKey()): BondProfile => {
  try {
    kv.removeItem?.(key);
    kv.removeItem?.(`${key}-bak`);
  } catch {
    /* blocked */
  }
  return blankProfile();
};
