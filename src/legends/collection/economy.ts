/** The offline collection: what is owned, what crafting costs, what a won duel pays and the one-time milestones. Pure: every function returns a new save. No money, no random packs. */
import { capital } from '../../core/format';
import { CARD, CARDS, isStandard } from '../content/cards';
import { RIFT } from '../content/cards/rift';
import { ALL_DECKS, DECKS, deckById, deckCards, deckProblem, maxCopies, type Deck } from '../content/decks';
import { LEGENDS_HEROES, type HeroId } from '../core/types';
import type { LegendsSave, Preset } from '../save/save';

export const HEROES: readonly HeroId[] = LEGENDS_HEROES;
export const PRICE = { common: 20, rare: 40, epic: 70, champion: 100 } as const;
export const RARITY_NAME = { common: 'Common', rare: 'Rare', epic: 'Epic', champion: 'Legendary' } as const;
export const PAY = {
  start: 100,
  firstWin: 30,
  repeatWin: 10,
  /** repeats against one opponent at the full rate */ fullRepeats: 20,
  lateWin: 5,
  minRounds: 3,
  ledger: 200,
  presets: 20,
} as const;
export const cap = maxCopies;
export const price = (id: string) => PRICE[CARD[id].rarity];
/** copies a starter deck once held and a new player still gets */
const KEPT: Record<string, number> = { sora_beast: 2, sora_harrier: 3, sora_voice: 3, astra_squire: 2 };
/** enough copies to build every starter */
export function starterOwned(): Record<string, number> {
  const out: Record<string, number> = { ...KEPT };
  for (const d of DECKS)
    for (const id of new Set(deckCards(d))) out[id] = Math.max(out[id] ?? 0, deckCards(d).filter(c => c === id).length);
  return out;
}
/** `everything` is the ?unlock=all store: all copies, nothing to earn */
export const ownedCount = (s: LegendsSave, id: string, everything = false) => (everything ? cap(id) : Math.min(cap(id), s.owned[id] ?? 0));
export const collected = (s: LegendsSave, everything = false) => CARDS.filter(c => ownedCount(s, c.id, everything) > 0).length;
export function missing(s: LegendsSave, cards: string[], everything = false): [id: string, short: number][] {
  const need = new Map<string, number>();
  for (const id of cards) need.set(id, (need.get(id) ?? 0) + 1);
  return [...need].flatMap(([id, n]) =>
    n > ownedCount(s, id, everything) ? [[id, n - ownedCount(s, id, everything)] as [string, number]] : [],
  );
}
export type Craft = { ok: true; save: LegendsSave } | { ok: false; why: string };
export function craft(s: LegendsSave, id: string): Craft {
  if (!isStandard(id)) return { ok: false, why: 'That is not a collectible card' };
  if (ownedCount(s, id) >= cap(id)) return { ok: false, why: 'You own every copy' };
  if (s.shards < price(id)) return { ok: false, why: `Needs ${price(id)} Echo Shards` };
  return { ok: true, save: { ...s, shards: s.shards - price(id), owned: { ...s.owned, [id]: ownedCount(s, id) + 1 } } };
}

export interface Milestone {
  id: string;
  title: string;
  text: string;
  progress: (s: LegendsSave) => [have: number, need: number];
  cards: string[];
  shards: number;
}
const HOST = RIFT.map(c => c.id);
const beyond = (allegiance: string) => {
  const start = starterOwned();
  return CARDS.filter(c => c.allegiance === allegiance && !start[c.id] && !HOST.includes(c.id)).map(c => c.id);
};
export const MILESTONES: readonly Milestone[] = [
  ...HEROES.flatMap(h => [
    {
      id: `first:${h}`,
      title: `${capital(h)} · First victory`,
      text: `Win a duel with ${h === 'astra' ? 'an' : 'a'} ${capital(h)} deck.`,
      progress: (s: LegendsSave) => [s.wins[h], 1] as [number, number],
      cards: beyond(h).slice(0, 4),
      shards: 0,
    },
    {
      id: `third:${h}`,
      title: `${capital(h)} · Mastery`,
      text: `Win 3 duels with ${h === 'astra' ? 'an' : 'a'} ${capital(h)} deck.`,
      progress: (s: LegendsSave) => [s.wins[h], 3] as [number, number],
      cards: beyond(h).slice(4),
      shards: 0,
    },
    {
      id: `top:${h}`,
      title: `${capital(h)} · Highest form`,
      text: `Awaken ${capital(h)} to the highest form in a duel.`,
      progress: (s: LegendsSave) => [s.tops[h], 1] as [number, number],
      cards: [],
      shards: 60,
    },
  ]),
  {
    id: 'all_heroes',
    title: 'Four banners',
    text: 'Win at least one duel with four different heroes.',
    progress: s => [HEROES.filter(h => s.wins[h] > 0).length, 4],
    cards: beyond('neutral'),
    shards: 0,
  },
  {
    id: 'rift_host',
    title: 'The Rift host',
    text: 'Win 5 duels. The creatures of the deeper Rift join your collection.',
    progress: s => [s.record.wins, 5],
    cards: HOST,
    shards: 0,
  },
  { id: 'ten_wins', title: 'Seasoned duelist', text: 'Win 10 duels.', progress: s => [s.record.wins, 10], cards: [], shards: 150 },
];

export interface MatchResult {
  matchId: string;
  won: boolean;
  rounds: number /** practice, showcase and developer duels never pay */;
  eligible: boolean;
  opponent: string;
  heroes: HeroId[] /** heroes that reached their highest form */;
  topped: HeroId[];
}
/** Pays a finished duel once, then grants any milestone it completed. `record` is updated by the caller beforehand. */
export function settle(s: LegendsSave, r: MatchResult): { save: LegendsSave; rewards: string[] } {
  if (!r.eligible || s.ledger.includes(r.matchId)) return { save: s, rewards: [] };
  const save: LegendsSave = {
      ...s,
      owned: { ...s.owned },
      wins: { ...s.wins },
      tops: { ...s.tops },
      beaten: { ...s.beaten },
      claimed: [...s.claimed],
      ledger: [...s.ledger, r.matchId].slice(-PAY.ledger),
    },
    rewards: string[] = [];
  for (const h of r.topped) save.tops[h]++;
  if (r.won && r.rounds >= PAY.minRounds) {
    const before = save.beaten[r.opponent] ?? 0,
      pay = before === 0 ? PAY.firstWin : before <= PAY.fullRepeats ? PAY.repeatWin : PAY.lateWin;
    save.beaten[r.opponent] = before + 1;
    save.shards += pay;
    for (const h of r.heroes) save.wins[h]++;
    rewards.push(`+${pay} Echo Shards${before === 0 ? ' (first victory over this deck)' : ''}`);
  } else if (r.won) rewards.push(`No reward: a duel under ${PAY.minRounds} rounds does not count`);
  for (const m of MILESTONES) {
    const [have, need] = m.progress(save);
    if (have < need || save.claimed.includes(m.id)) continue;
    save.claimed.push(m.id);
    let shards = m.shards;
    const cards: string[] = [];
    // a copy you already have is paid out in shards instead
    for (const id of m.cards) {
      if (ownedCount(save, id) < cap(id)) {
        save.owned[id] = ownedCount(save, id) + 1;
        cards.push(CARD[id].name);
      } else shards += price(id);
    }
    save.shards += shards;
    rewards.push(
      `${m.title}: ${[cards.length ? cards.join(', ') : '', shards ? `+${shards} Echo Shards` : ''].filter(Boolean).join(' · ')}`,
    );
  }
  return { save, rewards };
}

/* ------------------------------------------------------------------ presets and deck codes */
export const expand = (cards: Record<string, number>) => Object.entries(cards).flatMap(([id, n]) => Array<string>(n).fill(id));
export function toDeck(p: Preset): Deck {
  const ids = Object.keys(p.cards).filter(id => CARD[id]),
    champions = ids.filter(id => CARD[id].kind === 'champion');
  const heroes = [...new Set([...champions, ...ids].map(id => CARD[id].allegiance).filter((a): a is HeroId => a !== 'neutral'))];
  return {
    id: p.id,
    name: p.name,
    heroes: heroes.length ? heroes : ['kai'],
    champion: champions[0] ?? 'kai_champion',
    blurb: 'Your own deck.',
    list: ids.map(id => [id, p.cards[id]]),
  };
}
export const findDeck = (s: LegendsSave, id: string): Deck => {
  const p = s.decks.find(d => d.id === id);
  return p ? toDeck(p) : (ALL_DECKS.find(d => d.id === id) ?? deckById('kai'));
};
/** Why a deck cannot be played right now, or null. Practice ignores ownership but never the deck rules. */
export function deployProblem(s: LegendsSave, deck: Deck, o: { practice?: boolean; everything?: boolean } = {}): string | null {
  const cards = deckCards(deck),
    why = deckProblem(cards);
  if (why) return why;
  if (o.practice || o.everything) return null;
  const short = missing(s, cards);
  return short.length
    ? `Missing ${short.reduce((t, [, n]) => t + n, 0)} card${short.reduce((t, [, n]) => t + n, 0) === 1 ? '' : 's'} (${short
        .slice(0, 3)
        .map(([id]) => CARD[id].name)
        .join(', ')}${short.length > 3 ? '…' : ''})`
    : null;
}
const CODE = 'KZL1.';
export const encodeDeck = (p: Pick<Preset, 'name' | 'cards'>) =>
  CODE + btoa(encodeURIComponent(JSON.stringify({ v: 1, n: p.name, c: Object.entries(p.cards) })));
/** A deck code holds card ids and counts only. Everything in it is checked before it is trusted. */
export function decodeDeck(code: string): { ok: true; name: string; cards: Record<string, number> } | { ok: false; why: string } {
  const bad = (why: string) => ({ ok: false as const, why }),
    text = code.trim();
  if (text.length > 6000) return bad('That code is too long');
  if (!text.startsWith(CODE))
    return bad(/^KZL\d+\./.test(text) ? 'That code is from a different version' : 'That is not a Legends deck code');
  let raw: unknown;
  try {
    raw = JSON.parse(decodeURIComponent(atob(text.slice(CODE.length))));
  } catch {
    return bad('The code is damaged');
  }
  const o = raw as { v?: unknown; n?: unknown; c?: unknown };
  if (o?.v !== 1) return bad('That code is from a different version');
  if (typeof o.n !== 'string' || !Array.isArray(o.c) || o.c.length > 40) return bad('The code is damaged');
  const cards: Record<string, number> = {};
  for (const e of o.c as unknown[]) {
    if (!Array.isArray(e) || e.length !== 2) return bad('The code is damaged');
    const [id, n] = e as [unknown, unknown];
    if (typeof id !== 'string' || !isStandard(id)) return bad('The code names a card that does not exist');
    if (!Number.isInteger(n) || (n as number) < 1 || (n as number) > cap(id) || cards[id]) return bad('The code has an illegal card count');
    cards[id] = n as number;
  }
  return { ok: true, name: o.n.slice(0, 40) || 'Imported deck', cards };
}
