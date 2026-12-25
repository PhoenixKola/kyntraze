/** NexusProfileV1: the Living Nexus's own isolated namespace. It stores only the hub avatar, a safe return anchor, welcome flag and hub preferences; it never copies or writes any game's save. */
import { characters, type ModeCharacterId } from '../../characters/catalog';
import { activeRegistry } from '../../characters/resolve';
import { browserKV as sharedKV, profileKey as keyFor } from '../../core/profileStore';
import { GAME_IDS, isGameId, type GameId } from '../registry';

export const PROFILE_VERSION = 1,
  PROFILE_KEY = 'kyntraze-nexus-v1',
  PROFILE_QA_KEY = 'kyntraze-nexus-v1-qa',
  PROFILE_UNLOCK_KEY = 'kyntraze-nexus-v1-unlockall',
  PROFILE_LIMIT = 4000;
export type AvatarId = ModeCharacterId<'nexus'>;
/** every published character that takes the avatar role, in release order */
export const AVATARS: readonly AvatarId[] = characters.forMode('nexus').map(c => c.id);
export type TextSpeed = 'normal' | 'fast';
export interface NexusPrefs {
  hideFamiliar: boolean;
  textSpeed: TextSpeed;
  showHints: boolean;
}
export interface NexusProfile {
  v: 1;
  avatar: AvatarId;
  appearance: number /** where the avatar last stood: a named anchor, never raw coordinates */;
  anchor: { space: string; id: string };
  welcomed: boolean;
  lastQuick: GameId;
  prefs: NexusPrefs;
}
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem?(k: string): void;
}
export const blankProfile = (): NexusProfile => ({
  v: 1,
  avatar: 'kai',
  appearance: 0,
  anchor: { space: 'plaza', id: 'start' },
  welcomed: false,
  lastQuick: 'rush',
  prefs: { hideFamiliar: false, textSpeed: 'normal', showHints: true },
});
/** an avatar of the ACTIVE registry (the catalog in production), so a hero registered through the public hooks survives a reload of the profile */
const isAvatar = (v: unknown): v is AvatarId =>
  typeof v === 'string' &&
  activeRegistry()
    .forMode('nexus')
    .some(c => c.id === v);
export function profileKey(): string {
  return keyFor({ normal: PROFILE_KEY, unlockall: PROFILE_UNLOCK_KEY, qa: PROFILE_QA_KEY });
}
export const browserKV = (): KV => sharedKV();
const rec = (x: unknown): Record<string, unknown> =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
const id = (x: unknown, d: string) => (typeof x === 'string' && /^[a-z0-9_]{1,24}$/.test(x) ? x : d);
/** Field by field: a wrong version or non-object gives null (caller uses a blank profile); damaged fields fall back to defaults. */
export function parseProfile(text: string | null): NexusProfile | null {
  if (!text || text.length > PROFILE_LIMIT) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const r = rec(raw);
  if (r.v !== PROFILE_VERSION) return null;
  const d = blankProfile(),
    a = rec(r.anchor),
    p = rec(r.prefs);
  return {
    v: 1,
    avatar: isAvatar(r.avatar) ? r.avatar : d.avatar,
    appearance:
      Number.isInteger(r.appearance) && (r.appearance as number) >= 0 && (r.appearance as number) < 16 ? (r.appearance as number) : 0,
    anchor: { space: id(a.space, d.anchor.space), id: id(a.id, d.anchor.id) },
    welcomed: r.welcomed === true,
    lastQuick: isGameId(r.lastQuick) ? r.lastQuick : d.lastQuick,
    prefs: {
      hideFamiliar: p.hideFamiliar === true,
      textSpeed: p.textSpeed === 'fast' ? 'fast' : 'normal',
      showHints: p.showHints !== false,
    },
  };
}
export const loadProfile = (kv: KV = browserKV(), key = profileKey()): NexusProfile => {
  try {
    return parseProfile(kv.getItem(key)) ?? parseProfile(kv.getItem(`${key}-bak`)) ?? blankProfile();
  } catch {
    return blankProfile();
  }
};
export function saveProfile(p: NexusProfile, kv: KV = browserKV(), key = profileKey()): boolean {
  try {
    const prev = kv.getItem(key);
    if (prev && parseProfile(prev)) {
      try {
        kv.setItem(`${key}-bak`, prev);
      } catch {
        /* a failed backup must not block the profile itself */
      }
    }
    kv.setItem(key, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}
export function resetProfile(kv: KV = browserKV(), key = profileKey()): NexusProfile {
  try {
    kv.removeItem?.(key);
    kv.removeItem?.(`${key}-bak`);
  } catch {
    /* storage blocked */
  }
  return blankProfile();
}
export { GAME_IDS };
