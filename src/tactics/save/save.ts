/** Fracture Tactics save: its own versioned key, never the Rush save (`kyntraze-b00-v1`). Version 2 added the progression profile and version 3 the campaign; version 1 (B38 to B41) and version 2 (B42) saves are migrated on load. Validates on load, keeps a backup generation, verifies every write by reading it back, and recovers from corruption instead of crashing. QA runs use a different key. */
import { browserKV as sharedKV, profileKey } from '../../core/profileStore';
import { normalizeParty } from '../core/engine';
import { DEFAULT_SETTINGS, type TacticsSettings } from '../presentation/BattleController';
import { blankProfile, sanitiseProfile, type Profile } from '../progression/profile';
import { sanitiseCampaign, type CampaignState } from '../campaign/state';
export const SAVE_VERSION = 3;
export const SAVE_KEY = 'kyntraze-tactics-v1',
  QA_KEY = 'kyntraze-tactics-v1-qa',
  UNLOCK_ALL_KEY = 'kyntraze-tactics-v1-unlockall';
export interface Record1 {
  wins: number;
  losses: number;
  bestTurns: number | null;
}
/** A suspended battle. `contract` battles pay rewards into the profile; practice never does. */
export interface Session {
  encounter: string;
  seed: number;
  training: boolean;
  party: string[];
  snapshot: string;
  at: number;
  mode: 'practice' | 'contract' /** where a contract battle was entered: the story map or the camp archive */;
  from?: 'story' | 'archive' /** supplies the battle held at this point */;
  bag: Record<string, number>;
}
export interface TacticsSave {
  v: 3;
  settings: TacticsSettings /** the last party chosen */;
  party: string[];
  records: Record<string, Record1>;
  session: Session | null;
  profile: Profile;
  campaign: CampaignState | null;
}
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
export const blankSave = (): TacticsSave => ({
  v: SAVE_VERSION,
  settings: { ...DEFAULT_SETTINGS },
  party: ['kai'],
  records: {},
  session: null,
  profile: blankProfile(),
  campaign: null,
});
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
/** Accepts any parsed JSON and returns a valid current save, or null when it is unusable (unknown version, wrong shape). */
export function validate(raw: unknown): TacticsSave | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Omit<Partial<TacticsSave>, 'v'> & { v?: unknown };
  if (o.v !== SAVE_VERSION && o.v !== 2 && o.v !== 1) return null;
  const hasProfile = o.v !== 1;
  const st = (o.settings ?? {}) as Partial<TacticsSettings>,
    settings: TacticsSettings = {
      timing: st.timing === 'extended' || st.timing === 'auto' ? st.timing : 'standard',
      quick: !!st.quick,
      reduced: !!st.reduced,
      ...(st.pace === 'cinematic' || st.pace === 'standard' || st.pace === 'quick' ? { pace: st.pace } : {}),
    };
  const records: Record<string, Record1> = {};
  for (const [k, v] of Object.entries(o.records ?? {})) {
    const r = v as Partial<Record1>;
    records[k] = {
      wins: Math.max(0, Math.floor(num(r.wins))),
      losses: Math.max(0, Math.floor(num(r.losses))),
      bestTurns: r.bestTurns == null ? null : num(r.bestTurns),
    };
  }
  const se = o.session as Partial<Session> | null | undefined;
  const session: Session | null =
    se && typeof se.snapshot === 'string' && typeof se.encounter === 'string'
      ? {
          encounter: se.encounter,
          seed: num(se.seed, 1),
          training: !!se.training,
          party: normalizeParty(Array.isArray(se.party) ? se.party : undefined),
          snapshot: se.snapshot,
          at: num(se.at),
          mode: hasProfile && se.mode === 'contract' ? 'contract' : 'practice',
          from: se.from === 'story' ? 'story' : 'archive',
          bag: Object.fromEntries(Object.entries(se.bag ?? {}).map(([k, v]) => [k, Math.max(0, Math.floor(num(v)))])),
        }
      : null;
  const profile = hasProfile ? sanitiseProfile(o.profile) : blankProfile();
  // before version 3 Stillfire came with the Seraph: a save that earned it then keeps it
  if (o.v === 2 && profile.milestones.includes('ms_seraph') && !profile.milestones.includes('ms_kai_still'))
    profile.milestones.push('ms_kai_still');
  return {
    v: SAVE_VERSION,
    settings,
    party: normalizeParty(Array.isArray(o.party) ? o.party : undefined),
    records,
    session,
    profile,
    campaign: sanitiseCampaign(o.campaign),
  };
}
export interface Loaded {
  save: TacticsSave;
  recovered: 'none' | 'backup' | 'fresh';
}
export function loadSave(kv: KV, key = SAVE_KEY): Loaded {
  /** unreadable or newer data is kept aside before the next write can replace it */ const aside = (k: string, t: string) => {
    try {
      kv.setItem(`${k}.quarantine`, t);
    } catch {
      /* storage full or blocked */
    }
    return null;
  };
  const read = (k: string): TacticsSave | null => {
    const t = kv.getItem(k);
    if (!t) return null;
    try {
      return validate(JSON.parse(t)) ?? aside(k, t);
    } catch {
      return aside(k, t);
    }
  };
  const main = read(key);
  if (main) return { save: main, recovered: 'none' };
  const hadAny = kv.getItem(key) !== null || kv.getItem(`${key}.bak`) !== null;
  const bak = read(`${key}.bak`);
  if (bak) return { save: bak, recovered: 'backup' };
  return { save: blankSave(), recovered: hadAny ? 'fresh' : 'none' };
}
/** Atomic-enough write: stage, verify by reading it back, keep the previous generation as a backup, then commit. A reward and the cleared battle travel in one such write. Returns false (and leaves the old save intact) when storage fails. */
export function writeSave(kv: KV, save: TacticsSave, key = SAVE_KEY): boolean {
  try {
    const text = JSON.stringify(save),
      tmp = `${key}.tmp`;
    kv.setItem(tmp, text);
    if (kv.getItem(tmp) !== text) {
      kv.removeItem(tmp);
      return false;
    }
    const old = kv.getItem(key);
    if (old) {
      try {
        if (validate(JSON.parse(old))) kv.setItem(`${key}.bak`, old);
      } catch {
        /* the old file was corrupt: keep the previous backup */
      }
    }
    kv.setItem(key, text);
    const ok = kv.getItem(key) === text;
    kv.removeItem(tmp);
    return ok;
  } catch {
    return false;
  }
}
export function recordResult(save: TacticsSave, encounter: string, won: boolean, turns: number): TacticsSave {
  const r = save.records[encounter] ?? { wins: 0, losses: 0, bestTurns: null };
  return {
    ...save,
    records: {
      ...save.records,
      [encounter]: {
        wins: r.wins + (won ? 1 : 0),
        losses: r.losses + (won ? 0 : 1),
        bestTurns: won ? (r.bestTurns === null ? turns : Math.min(r.bestTurns, turns)) : r.bestTurns,
      },
    },
  };
}
/** A save exported as text can be carried between browsers and the desktop build. Importing validates it exactly like a stored save. */
export const exportSave = (save: TacticsSave): string => JSON.stringify(save);
export function importSave(text: string): TacticsSave | null {
  try {
    return validate(JSON.parse(text));
  } catch {
    return null;
  }
}
/** The browser store, or an in-memory fallback when storage is blocked. */
export const browserKV = (): KV => sharedKV();
export const activeKey = (): string => {
  return profileKey({ normal: SAVE_KEY, unlockall: UNLOCK_ALL_KEY, qa: QA_KEY });
};
