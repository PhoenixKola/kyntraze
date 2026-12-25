/** NexusProfileV1: the Living Nexus's own isolated namespace. It stores only the hub avatar, a safe return anchor, welcome flag and hub preferences; it never copies or writes any game's save. */
import { characters, type ModeCharacterId } from '../../characters/catalog';
import { activeRegistry } from '../../characters/resolve';
import { STORES, browserKV, profileKey as keyFor, type KV } from '../../core/profileStore';
import { saveSlot } from '../../core/saveSlot';
import { recordOr as rec } from '../../core/valid';
import { GAME_IDS, isGameId, type GameId } from '../registry';

export const PROFILE_VERSION = 1,
  PROFILE_KEY = STORES.nexus.normal,
  PROFILE_QA_KEY = STORES.nexus.qa,
  PROFILE_UNLOCK_KEY = STORES.nexus.unlockall,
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
  return keyFor(STORES.nexus);
}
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
const slot = saveSlot<NexusProfile>({ limit: PROFILE_LIMIT, backup: '-bak', aside: null, parse: parseProfile });
export const loadProfile = (kv: KV = browserKV(), key = profileKey()): NexusProfile => slot.load(kv, key).value ?? blankProfile();
export const saveProfile = (p: NexusProfile, kv: KV = browserKV(), key = profileKey()): boolean => slot.write(kv, p, key);
export function resetProfile(kv: KV = browserKV(), key = profileKey()): NexusProfile {
  slot.clear(kv, key);
  return blankProfile();
}
export { GAME_IDS };
