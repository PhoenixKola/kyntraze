import { CHRONICLES } from '../b31/chronicles';
import { browserKV, isQaRoute, isUnlockAll, profileKey } from '../core/profileStore';
import type { RunTelemetry } from './GameTelemetry';
import { ARENA_IDS, DEFAULT_ARENA, isArenaId, type ArenaId } from '../content/arenas';
import { migrateMeta, type MetaState } from './MetaSystem';
import { isHeroId, type HeroId } from '../content/heroes';
import { activeRegistry } from '../characters/resolve';
import { hasLegacyRushKit } from './heroProgress';
import { migrateB22, type B22Save } from '../b22/save';
export const SAVE_KEY = 'kyntraze-b00-v1';
import { COSMETICS, OUTFITS } from '../b22/cosmetics';
import { MILESTONES } from '../b22/mastery';
import { RELICS } from '../b22/relics';
import { BRANCHES } from '../b22/branches';
import { LEGENDARIES } from '../b22/legendary';
import { BOSS_KINDS } from '../content/enemies';
import { FEATS, MASTERY, UNLOCK_BY_ID, type UnlockId } from '../content/meta';
import { MARKS_CAP } from './MetaSystem';
/** B18: the dev-only QA route (`?qa=1` on the dev server) reads and writes a SEPARATE store, so test runs can never mint marks, feats or unlocks in the real save. Production builds never use it. */
export const QA_SAVE_KEY = 'kyntraze-b00-v1-qa';
export { isQaRoute, isUnlockAll };
/** Test switch: `?unlock=all` (any build, local or hosted) opens every hero, form, outfit, crest, boon, arena and Vex chapter. It reads and writes its own store, so the real save is never touched. */
export const UNLOCK_ALL_KEY = 'kyntraze-b00-v1-unlockall';
export const activeSaveKey = () => profileKey({ normal: SAVE_KEY, unlockall: UNLOCK_ALL_KEY, qa: QA_SAVE_KEY });
/** Pure: the save with everything unlocked (progress records and settings are kept). */
export function withEverythingUnlocked(save: SaveV1): SaveV1 {
  const b22 = {
    ...save.b22!,
    vexForms: [true, true] as [boolean, boolean],
    renF2: true,
    soraF2: true,
    story: { done: [1, 2, 3] as (1 | 2 | 3)[], seen: true },
    chronicles: { ...(save.b22!.chronicles ?? { seen: [], visits: 1, last: null }), done: CHRONICLES.map(c => c.id) },
    mastery: Object.fromEntries(MILESTONES.map(m => [m.id, true])) as Record<string, true>,
    owned: [...new Set([...(save.b22?.owned ?? []), ...COSMETICS.map(c => c.id), ...OUTFITS.map(o => o.id)])],
    seen: {
      relics: RELICS.map(r => r.id),
      branches: BRANCHES.map(b => b.id),
      legends: LEGENDARIES.map(l => l.id),
      bosses: [...BOSS_KINDS],
    },
  };
  const meta = {
    ...save.meta!,
    marks: MARKS_CAP,
    owned: Object.keys(UNLOCK_BY_ID) as UnlockId[],
    feats: { ...Object.fromEntries(FEATS.map(f => [f.id, 0])), ...save.meta!.feats },
    mastery: {
      ...(Object.fromEntries(ARENA_IDS.flatMap(a => MASTERY[a].map(d => [`${a}.${d.id}`, true]))) as Record<string, true>),
      ...save.meta!.mastery,
    },
    introSeen: true,
  };
  const earned = Object.fromEntries(
    activeRegistry()
      .forMode('rush')
      .filter(c => !hasLegacyRushKit(c.id))
      .map(c => [c.id, c.forms.length - 1]),
  );
  return {
    ...save,
    b22,
    meta,
    unlocks: { cometheart: true, stillfire: true, ren: true, sora: true },
    ...(Object.keys(earned).length ? { earned } : {}),
  };
}
export interface GameSettings {
  mute: boolean;
  reducedEffects: boolean;
  pauseOnBlur: boolean /** B23 local co-op: split the screen when the partners are too far apart for one view */;
  coopSplit: boolean /** B16 mix, each 0..1 */;
  master: number;
  music: number;
  sfx: number;
  ui: number;
}
export type VolumeKey = 'master' | 'music' | 'sfx' | 'ui';
export interface SaveV1 {
  /** B65: highest EARNED transformation stage per hero registered after B64 (additive; the four shipped heroes keep `unlocks` / `b22`) */ earned?: Record<
    string,
    number
  >;
  version: 1;
  settings: GameSettings;
  best:
    | (RunTelemetry & { score: number /** B19: who set it (older saves: Kai) */; hero?: HeroId })
    | null /** B19: the selected runner (older saves: Kai) */;
  hero?: HeroId;
  /** last selected arena (persisted choice; older saves default to the Gloam Circuit) */ arena?: ArenaId;
  /** B12: permanent Kai unlocks (Cometheart = the Fracture Warden has been defeated once); older saves default to none */ unlocks?: {
    cometheart: boolean;
    stillfire?: boolean;
    /** B19: Crimson Ascendant / Azure Sovereign, each earned by defeating the Warden with that runner */ ren?: boolean;
    sora?: boolean;
  } /** B18 meta-progression (always present after migration) */;
  meta: MetaState;
  /** B22 additive block: records, mastery, cosmetics, story, challenge proofs (always present after migration) */ b22?: B22Save;
}
export const DEFAULT_SETTINGS: GameSettings = {
  mute: false,
  reducedEffects: false,
  pauseOnBlur: true,
  coopSplit: true,
  master: 1,
  music: 0.7,
  sfx: 1,
  ui: 0.8,
};
const vol = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
export function migrateSave(raw: unknown): SaveV1 {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const st = typeof obj.settings === 'object' && obj.settings !== null ? (obj.settings as Record<string, unknown>) : {};
  const settings: GameSettings = {
    mute: st.mute === true,
    reducedEffects: st.reducedEffects === true,
    pauseOnBlur: st.pauseOnBlur !== false,
    coopSplit: st.coopSplit !== false,
    master: vol(st.master, 1),
    music: vol(st.music, 0.7),
    sfx: vol(st.sfx, 1),
    ui: vol(st.ui, 0.8),
  };
  let best: SaveV1['best'] = null;
  const b = typeof obj.best === 'object' && obj.best !== null ? (obj.best as Record<string, unknown>) : {};
  if (
    Number.isFinite(b.score) &&
    Number.isFinite(b.survivalSeconds) &&
    Number.isFinite(b.kills) &&
    Number.isFinite(b.level) &&
    Number.isFinite(b.seed)
  ) {
    best = {
      score: Math.max(0, Number(b.score)),
      survivalSeconds: Math.max(0, Number(b.survivalSeconds)),
      kills: Math.max(0, Number(b.kills)),
      level: Math.max(1, Number(b.level)),
      seed: Number(b.seed) >>> 0,
      victory: b.victory === true,
      ...(isHeroId(b.hero) ? { hero: b.hero } : {}),
    };
  }
  const un = typeof obj.unlocks === 'object' && obj.unlocks !== null ? (obj.unlocks as Record<string, unknown>) : {};
  const kaiWin = best?.victory === true && (b.hero === undefined || best.hero === 'kai'); // a Ren / Sora victory never unlocks Kai's Form III; only a genuinely absent hero (older saves) means Kai, never a damaged one
  const unlocks = { cometheart: un.cometheart === true, stillfire: un.stillfire === true || kaiWin };
  const earnedRaw =
      typeof obj.earned === 'object' && obj.earned !== null && !Array.isArray(obj.earned) ? (obj.earned as Record<string, unknown>) : {},
    earned: Record<string, number> = {};
  for (const h of Object.keys(earnedRaw)) {
    const c = isHeroId(h) ? activeRegistry().get(h) : undefined,
      v = earnedRaw[h];
    if (c && !hasLegacyRushKit(h) && typeof v === 'number' && Number.isInteger(v) && v >= 1) earned[h] = Math.min(v, c.forms.length - 1);
  } // unknown / forged / draft ids are dropped, stages never exceed the hero's own forms
  const meta = migrateMeta(obj.meta, {
    cometheart: unlocks.cometheart,
    stillfire: unlocks.stillfire,
    victory: best?.victory === true,
    hadRun: best !== null,
  });
  return {
    version: 1,
    b22: migrateB22(obj.b22),
    meta,
    settings,
    best,
    ...(Object.keys(earned).length ? { earned } : {}),
    hero: isHeroId(obj.hero) ? obj.hero : 'kai',
    arena: isArenaId(obj.arena) ? obj.arena : DEFAULT_ARENA,
    unlocks: {
      cometheart: un.cometheart === true,
      stillfire: un.stillfire === true || kaiWin,
      ...(un.ren === true ? { ren: true } : {}),
      ...(un.sora === true ? { sora: true } : {}),
    },
  }; // B13: a save that already holds a Seraph victory has earned Stillfire Apex; a fresh one has not
}
/** A stored save as raw data, or null when it is missing, cut off or not a save at all. */
function parseStored(text: string | null): Record<string, unknown> | null {
  if (!text) return null;
  try {
    const v: unknown = JSON.parse(text);
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
const kv = browserKV();
const readKey = (key: string): string | null => kv.getItem(key);
export function loadSave(): SaveV1 {
  const key = activeSaveKey(),
    text = readKey(key);
  let raw = parseStored(text);
  if (text && !raw) {
    // unreadable data is kept aside before anything can overwrite it, then the previous good save is used
    try {
      kv.setItem(`${key}.corrupt`, text);
    } catch {
      /* storage full or blocked */
    }
  }
  raw ??= parseStored(readKey(`${key}.bak`));
  const v = migrateSave(raw);
  return isUnlockAll() ? withEverythingUnlocked(v) : v;
}
/** Writes the save; the one it replaces becomes the backup, but only while that one is still readable. */
export function storeSave(save: SaveV1) {
  const key = activeSaveKey();
  try {
    const text = JSON.stringify(save),
      prev = readKey(key);
    if (prev && prev !== text && parseStored(prev)) {
      try {
        kv.setItem(`${key}.bak`, prev);
      } catch {
        /* a failed backup must not block the save itself */
      }
    }
    kv.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}
/** Changes the stored save, never a screen's older copy of it: a run in progress writes unlocks and records of its own. */
export function patchSave(change: (cur: SaveV1) => SaveV1): SaveV1 {
  const next = change(loadSave());
  storeSave(next);
  return next;
}
const FILE_APP = 'kyntraze-rush',
  FILE_MAX = 1_000_000;
/** The save as a file the player can keep. */
export const exportSaveFile = (save: SaveV1): string =>
  JSON.stringify({ app: FILE_APP, profile: isUnlockAll() ? 'preview' : 'normal', save });
/** Reads an exported file. Everything goes through the same migration as a stored save, and a preview (?unlock=all) file is refused in the normal profile so it can never grant unlocks. */
export function readSaveFile(text: string): { save: SaveV1 } | { error: string } {
  if (text.length > FILE_MAX) return { error: 'That file is too large to be a Fracture Rush save.' };
  const f = parseStored(text);
  if (f?.app !== FILE_APP || typeof f.save !== 'object' || f.save === null || (f.save as { version?: unknown }).version !== 1)
    return { error: 'That is not a Fracture Rush save file.' };
  if (f.profile === 'preview' && !isUnlockAll())
    return { error: 'That file comes from the unlock-all preview, so it cannot replace your real progress.' };
  return { save: migrateSave(f.save) };
}
