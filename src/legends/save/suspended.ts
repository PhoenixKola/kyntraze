/** Duels left half way, kept beside the profile: one ordinary duel and one encounter of the Fractured Paths. Only the setup and the accepted actions are stored; continuing replays them, so a kept duel is always one the rules really produced. Every action is written the moment it is made, so closing the page undoes nothing. */
import { STORES, profileKey, type KV } from '../../core/profileStore';
import { saveSlot } from '../../core/saveSlot';
import type { Tier } from '../ai/brain';
import { CONTENT_VERSION } from '../content/cards';
import type { Deck } from '../content/decks';
import { replay, type Record1 } from '../core/engine';
import { RULES } from '../core/types';

export interface Kept {
  matchId: string;
  record: Record1;
  deck: Deck;
  opponent: string;
  tier: Tier;
  practice?: boolean;
  showcase?: boolean;
  /** the encounter of the run this is, if any */ fight?: string;
  round: number;
}
export interface KeptDuels {
  duel?: Kept;
  path?: Kept;
}
export type KeptKind = keyof KeptDuels;
export const keptKey = () => profileKey(STORES.legendsDuel);

/** only a duel of these rules and these cards can be continued */
const usable = (k: Kept | undefined): k is Kept =>
  !!k &&
  typeof k.matchId === 'string' &&
  k.record?.rules === RULES.version &&
  k.record.content === CONTENT_VERSION &&
  Array.isArray(k.record.actions) &&
  k.record.actions.length > 0 &&
  Array.isArray(k.deck?.list) &&
  Array.isArray(k.deck.heroes);
const slot = saveSlot<KeptDuels>({
  limit: 200_000,
  parse: text => {
    const x = JSON.parse(text) as KeptDuels;
    return x && typeof x === 'object' ? { duel: usable(x.duel) ? x.duel : undefined, path: usable(x.path) ? x.path : undefined } : null;
  },
  aside: null,
});
export const loadKept = (kv: KV): KeptDuels => slot.load(kv, keptKey()).value ?? {};
export const keepDuel = (kv: KV, kind: KeptKind, k: Kept) => slot.write(kv, { ...loadKept(kv), [kind]: k }, keptKey());
export function dropDuel(kv: KV, kind: KeptKind) {
  const rest = { ...loadKept(kv), [kind]: undefined };
  if (rest.duel || rest.path) slot.write(kv, rest, keptKey());
  else slot.clear(kv, keptKey());
}
/** The kept duel if the engine accepts every step of it. */
export function checked(k: Kept | undefined): Kept | null {
  if (!k) return null;
  try {
    replay(k.record);
    return k;
  } catch {
    return null;
  }
}
