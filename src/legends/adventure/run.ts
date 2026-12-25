/** B50 The Fractured Paths: the pure run layer. Seeded maps, nodes, offers, the merchant, shrines, rests and fight settlement. Every function returns a new run; none reads a clock or Math.random. A run is a card adventure of its own: nothing here touches duel decks, the duel record or online play. */
import { CARD, CARDS, baseId } from '../content/cards';
import { DECKS, deckCards } from '../content/decks';
import { next } from '../core/rng';
import { type HeroId } from '../core/types';
import {
  BARGAINS,
  CHAPTERS,
  ENCOUNTERS,
  GLINT_PRICE,
  RELICS,
  RELIC_MAX,
  RELIC_PRICE,
  RUN,
  bossById,
  encounterById,
  originOf,
  poolOf,
  relicById,
  setupOf,
  type NodeKind,
} from './data';

export type Stage = 'story' | 'map' | 'fight' | 'reward' | 'merchant' | 'shrine' | 'rest' | 'over';
export interface RunNode {
  id: string;
  layer: number;
  kind: NodeKind;
  enc?: string;
  next: string[];
  x: number;
  y: number;
}
export type Offer =
  | { t: 'cards'; cards: string[]; from: NodeKind; relics: string[]; glints: number; took: boolean }
  | {
      t: 'merchant';
      cards: { id: string; price: number; sold: boolean }[];
      relic: { id: string; price: number; sold: boolean } | null;
      healed: boolean;
    }
  | {
      t: 'shrine';
      options: string[];
      pick: { bargain: string; step: 'upgrade' | 'remove' | 'relic'; choices: string[] } | null;
      used: boolean;
    }
  | { t: 'rest'; picked: 'heal' | 'upgrade' | null; choices: string[] };
export interface Stats {
  fights: number;
  wins: number;
  elites: number;
  bosses: number;
  glints: number;
  cards: number;
  removed: number;
  upgraded: number;
  bargains: number;
  rests: number;
  rounds: number;
}
export interface Fight {
  id: string;
  node: string;
  enc: string;
  seed: number;
  deck: string[];
  core: number;
  reserve: number;
}
export interface Run {
  v: 1;
  id: string;
  seed: number;
  hero: HeroId;
  ascension: number;
  chapter: number;
  at: string | null;
  node: string | null;
  cleared: string[];
  stage: Stage;
  deck: string[];
  core: number;
  glints: number;
  relics: string[];
  offer: Offer | null;
  defeated: string[];
  stats: Stats;
  removals: number;
  settled: string[];
  fight: Fight | null;
  last: Fight | null;
  result: null | 'victory' | 'defeat';
  story: string[];
  endedAt: string | null;
  cause: string | null;
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
export function stream(seed: number, label: string): () => number {
  let st = (seed ^ hash(label)) >>> 0;
  return () => {
    const [n, r] = next(st);
    st = n;
    return r;
  };
}
const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
function shuffled<T>(r: () => number, list: readonly T[]): T[] {
  const o = [...list];
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
}
function weighted<T>(r: () => number, items: readonly T[], w: (t: T) => number, n: number): T[] {
  const left = items.map(t => ({ t, w: Math.max(0, w(t)) })).filter(x => x.w > 0),
    out: T[] = [];
  while (out.length < n && left.length) {
    const total = left.reduce((a, x) => a + x.w, 0);
    let at = r() * total,
      i = 0;
    for (; i < left.length - 1; i++) {
      at -= left[i].w;
      if (at < 0) break;
    }
    out.push(left[i].t);
    left.splice(i, 1);
  }
  return out;
}

/* ------------------------------------------------------------------ map */
const nodeId = (chapter: number, layer: number, i: number) => `c${chapter}-${layer}-${i}`;
/** One chapter's map: five layers, a single start and a single boss, at least two meaningful choices, every path 3 to 5 fights long. */
export function genMap(seed: number, chapter: number): RunNode[] {
  for (let attempt = 0; attempt < 40; attempt++) {
    const m = build(seed, chapter, attempt);
    if (!mapProblem(m, chapter)) return m;
  }
  throw new Error('No valid map');
}
function build(seed: number, chapter: number, attempt: number): RunNode[] {
  const r = stream(seed, `map:${chapter}:${attempt}`),
    ch = CHAPTERS[chapter - 1],
    pool = shuffled(r, poolOf(chapter));
  const counts = [1, int(r, 2, 3), int(r, 2, 3), 2, 1],
    layers: RunNode[][] = counts.map((n, layer) =>
      Array.from({ length: n }, (_, i) => ({ id: nodeId(chapter, layer, i), layer, kind: 'duel' as NodeKind, next: [], x: 0, y: 0 })),
    );
  // kinds
  const kinds: NodeKind[][] = [['duel'], layers[1].map(() => 'duel' as NodeKind), [], [], ['boss']];
  const l2 = shuffled(r, ['duel', 'merchant', 'shrine', 'reward'] as NodeKind[]);
  kinds[2] = layers[2].map((_, i) => l2[i % l2.length]);
  if (ch.optional) kinds[2][int(r, 0, layers[2].length - 1)] = 'elite';
  const l3other = shuffled(r, ['merchant', 'shrine', 'duel'] as NodeKind[]);
  kinds[3] = shuffled(r, ['rest', l3other[0]] as NodeKind[]);
  layers.forEach((l, li) =>
    l.forEach((n, i) => {
      n.kind = kinds[li][i];
    }),
  );
  // encounters
  let take = 0;
  const nextNormal = () => pool[take++ % pool.length].id;
  layers.forEach(l =>
    l.forEach(n => {
      if (n.kind === 'duel') n.enc = nextNormal();
      else if (n.kind === 'elite') n.enc = `b_${ch.optional}`;
      else if (n.kind === 'boss') n.enc = `b_${ch.boss}`;
    }),
  );
  // edges
  for (let li = 0; li < 4; li++) {
    const a = layers[li],
      b = layers[li + 1];
    a.forEach((n, i) => {
      const t = a.length === 1 ? 0 : Math.round((i / (a.length - 1)) * (b.length - 1)),
        set = new Set<number>([t]);
      if (li === 0 || li === 3) b.forEach((_, j) => set.add(j));
      else if (r() < 0.55 && b.length > 1) set.add(Math.max(0, Math.min(b.length - 1, t + (r() < 0.5 ? -1 : 1))));
      n.next = [...set].sort((x, y) => x - y).map(j => b[j].id);
    });
    b.forEach((n, j) => {
      if (!a.some(x => x.next.includes(n.id))) {
        let best = 0,
          d = 9;
        a.forEach((_x, i) => {
          const dd = Math.abs((a.length === 1 ? 0 : (i / (a.length - 1)) * (b.length - 1)) - j);
          if (dd < d) {
            d = dd;
            best = i;
          }
        });
        a[best].next.push(n.id);
        a[best].next.sort();
      }
    });
  }
  // positions on a 0..100 board
  layers.forEach((l, li) =>
    l.forEach((n, i) => {
      n.x = 11 + li * 19.5;
      const slot = (i + 1) / (l.length + 1);
      n.y = 14 + slot * 72 + int(r, -4, 4);
    }),
  );
  return layers.flat();
}
/** Why a map cannot be used, or null: one start, one boss, no orphans or dead ends, every node reachable, paths of 3-5 fights, at least two choices. */
export function mapProblem(nodes: RunNode[], chapter: number): string | null {
  const by = new Map(nodes.map(n => [n.id, n])),
    starts = nodes.filter(n => n.layer === 0),
    bosses = nodes.filter(n => n.kind === 'boss');
  if (by.size !== nodes.length) return 'Duplicate node ids';
  if (starts.length !== 1) return 'Needs exactly one start';
  if (bosses.length !== 1) return 'Needs exactly one boss';
  for (const n of nodes) {
    for (const t of n.next) if (!by.has(t)) return `Edge to a missing node ${t}`;
    if (n.kind !== 'boss' && !n.next.length) return `Dead end at ${n.id}`;
    if (n.layer > 0 && !nodes.some(o => o.next.includes(n.id))) return `Orphan ${n.id}`;
    if (
      (n.kind === 'duel' || n.kind === 'elite' || n.kind === 'boss') &&
      !(n.enc && ENCOUNTERS.some(e => e.id === n.enc && e.chapter === chapter))
    )
      return `Bad encounter at ${n.id}`;
  }
  const seen = new Set<string>(),
    walk = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      by.get(id)!.next.forEach(walk);
    };
  walk(starts[0].id);
  if (seen.size !== nodes.length) return 'Unreachable node';
  let ok = true,
    min = 99,
    max = 0;
  const go = (id: string, fights: number) => {
    const n = by.get(id)!,
      f = fights + (n.kind === 'duel' || n.kind === 'elite' || n.kind === 'boss' ? 1 : 0);
    if (n.kind === 'boss') {
      min = Math.min(min, f);
      max = Math.max(max, f);
      if (f < 3 || f > 5) ok = false;
      return;
    }
    n.next.forEach(t => go(t, f));
  };
  go(starts[0].id, 0);
  if (!ok) return `Paths have ${min} to ${max} fights`;
  const choices = [1, 2, 3].filter(
    l => nodes.filter(n => n.layer === l).length >= 2 && new Set(nodes.filter(n => n.layer === l).map(n => n.kind)).size >= 2,
  );
  if (choices.length < 1) return 'Not enough meaningful choices';
  return null;
}

/* ------------------------------------------------------------------ the run */
export const blankStats = (): Stats => ({
  fights: 0,
  wins: 0,
  elites: 0,
  bosses: 0,
  glints: 0,
  cards: 0,
  removed: 0,
  upgraded: 0,
  bargains: 0,
  rests: 0,
  rounds: 0,
});
export const mapOf = (run: Pick<Run, 'seed' | 'chapter'>) => genMap(run.seed, run.chapter);
const nodeOf = (run: Run, id: string) => mapOf(run).find(n => n.id === id)!;
export function newRun(hero: HeroId, seed: number, ascension = 0): Run {
  const deck = deckCards(DECKS.find(d => d.heroes[0] === hero)!),
    o = originOf(hero);
  let run: Run = {
    v: 1,
    id: `r${(seed >>> 0).toString(36)}-${hero}`,
    seed: seed >>> 0,
    hero,
    ascension: Math.max(0, Math.min(RUN.maxAscension, ascension)),
    chapter: 1,
    at: null,
    node: null,
    cleared: [],
    stage: 'story',
    deck,
    core: RUN.core,
    glints: RUN.startGlints,
    relics: [],
    offer: null,
    defeated: [],
    stats: blankStats(),
    removals: 0,
    settled: [],
    fight: null,
    last: null,
    result: null,
    story: [],
    endedAt: null,
    cause: null,
  };
  run = addRelic(run, o.relic);
  return run;
}
export const hasRelic = (run: Run, id: string) => run.relics.includes(id);
function addRelic(run: Run, id: string): Run {
  if (run.relics.includes(id) || run.relics.length >= RELIC_MAX || !relicById(id)) return run;
  let r: Run = { ...run, relics: [...run.relics, id] };
  if (id === 'ember_heart') r = heal(r, 6);
  return r;
}
export const heal = (run: Run, n: number): Run => ({ ...run, core: Math.min(RUN.core, run.core + n) });
const hurt = (run: Run, n: number): Run => ({ ...run, core: Math.max(1, run.core - n) });

/** Nodes you may enter now. */
export function available(run: Run): string[] {
  if (run.stage !== 'map') return [];
  const map = mapOf(run);
  if (run.at === null) return map.filter(n => n.layer === 0).map(n => n.id);
  return nodeOf(run, run.at).next;
}
export function enter(run: Run, id: string): Run {
  if (!available(run).includes(id)) return run;
  const n = nodeOf(run, id),
    r = stream(run.seed, `node:${id}`);
  const base: Run = { ...run, node: id, offer: null };
  if (n.kind === 'duel' || n.kind === 'elite' || n.kind === 'boss') {
    const fight: Fight = {
      id: `${run.id}:${id}`,
      node: id,
      enc: n.enc!,
      seed: (run.seed ^ hash(id)) >>> 0 || 1,
      deck: [...run.deck],
      core: run.core,
      reserve: hasRelic(run, 'spark_coil') ? 1 : 0,
    };
    return { ...base, stage: 'fight', fight, last: fight };
  }
  if (n.kind === 'reward')
    return {
      ...base,
      stage: 'reward',
      offer: { t: 'cards', cards: cardOffer(run, `${id}:cards`, 'cache'), from: 'reward', relics: [], glints: 20, took: false },
    };
  if (n.kind === 'rest') return { ...base, stage: 'rest', offer: { t: 'rest', picked: null, choices: [] } };
  if (n.kind === 'shrine')
    return {
      ...base,
      stage: 'shrine',
      offer: {
        t: 'shrine',
        options: shuffled(
          r,
          BARGAINS.map(b => b.id),
        ).slice(0, 2),
        pick: null,
        used: false,
      },
    };
  const stock = cardOffer(run, `${id}:stock`, 'cache', 3).map(cid => ({
      id: cid,
      price: priceOf(run, GLINT_PRICE[CARD[cid].rarity]),
      sold: false,
    })),
    pool = RELICS.filter(x => !run.relics.includes(x.id));
  const rel = pool.length ? shuffled(r, pool)[0] : null;
  return {
    ...base,
    stage: 'merchant',
    offer: {
      t: 'merchant',
      cards: stock,
      relic: rel ? { id: rel.id, price: priceOf(run, RELIC_PRICE), sold: false } : null,
      healed: false,
    },
  };
}
export const priceOf = (run: Run, base: number) => Math.round(base * (hasRelic(run, 'seal_ledger') ? 0.8 : 1));
export const removePrice = (run: Run) => priceOf(run, RUN.removeBase + run.removals * RUN.removeStep);

/* ------------------------------------------------------------------ deck rules */
export const copiesOf = (deck: string[], id: string) => deck.filter(c => baseId(c) === baseId(id)).length;
const single = (id: string) => CARD[baseId(id)].kind === 'champion' || CARD[baseId(id)].kind === 'familiar';
/** Why an adventure deck is not legal, or null: 25-40 cards, 3 copies (champions and creatures 1), a champion, the hero's allegiance and neutral only. */
export function deckIssue(deck: string[], hero: HeroId): string | null {
  if (deck.length < RUN.deckMin) return `A deck needs at least ${RUN.deckMin} cards.`;
  if (deck.length > RUN.deckMax) return `A deck holds at most ${RUN.deckMax} cards.`;
  for (const id of deck)
    if (!CARD[id] || CARD[id].kind === 'form' || CARD[id].kind === 'overdrive' || id.startsWith('rule_')) return `Unknown card ${id}`;
  for (const id of new Set(deck.map(baseId))) {
    const n = copiesOf(deck, id),
      max = single(id) ? 1 : RUN.copies;
    if (n > max) return `${CARD[id].name}: at most ${max}.`;
    const a = CARD[id].allegiance;
    if (a !== 'neutral' && a !== hero) return `${CARD[id].name} belongs to another hero.`;
  }
  if (!deck.some(id => CARD[id].kind === 'champion')) return 'A deck needs a champion.';
  return null;
}
const ADDABLE = CARDS.filter(c => c.kind !== 'champion' && c.kind !== 'familiar');
/** The cards a reward may offer: your hero's and neutral, never beyond three copies, never over 40. */
export function cardOffer(
  run: Run,
  label: string,
  from: NodeKind | 'cache',
  n = run.relics.includes('scout_lens') ? 4 : RUN.offer,
): string[] {
  if (run.deck.length >= RUN.deckMax) return [];
  const rich = from === 'elite' || from === 'boss' || from === 'cache',
    W = rich ? { common: 20, rare: 55, epic: 25, champion: 0 } : { common: 60, rare: 32, epic: 8, champion: 0 };
  const pool = ADDABLE.filter(c => (c.allegiance === run.hero || c.allegiance === 'neutral') && copiesOf(run.deck, c.id) < RUN.copies);
  return weighted(stream(run.seed, label), pool, c => W[c.rarity] * (c.allegiance === run.hero ? 1.4 : 1), n).map(c => c.id);
}
export const upgradable = (deck: string[]): string[] => [...new Set(deck.filter(id => !id.endsWith('+') && CARD[`${id}+`]))];
function upgradeCard(run: Run, id: string): Run {
  const at = run.deck.indexOf(id);
  if (at < 0 || !CARD[`${id}+`]) return run;
  const deck = [...run.deck];
  deck[at] = `${id}+`;
  return { ...run, deck, stats: { ...run.stats, upgraded: run.stats.upgraded + 1 } };
}
/** The cards a card can be trimmed away from: never below 25, never the last champion. */
export function removable(run: Run): string[] {
  if (run.deck.length <= RUN.deckMin) return [];
  const champs = run.deck.filter(id => CARD[id].kind === 'champion').length;
  return [...new Set(run.deck.filter(id => CARD[id].kind !== 'champion' || champs > 1))];
}
function removeCard(run: Run, id: string): Run {
  const at = run.deck.indexOf(id);
  if (at < 0 || !removable(run).includes(id)) return run;
  const deck = [...run.deck];
  deck.splice(at, 1);
  return { ...run, deck, stats: { ...run.stats, removed: run.stats.removed + 1 } };
}
function addCard(run: Run, id: string): Run {
  if (run.deck.length >= RUN.deckMax || copiesOf(run.deck, id) >= RUN.copies) return run;
  return { ...run, deck: [...run.deck, id], stats: { ...run.stats, cards: run.stats.cards + 1 } };
}

export const fightSetup = (f: Fight, ascension: number) => setupOf(encounterById(f.enc), { core: f.core, reserve: f.reserve, ascension });
/** Settles a finished fight exactly once (the same fight id never pays twice). `core` is your Core when the duel ended. */
export function settleFight(run: Run, fightId: string, won: boolean, core: number, rounds: number): Run {
  if (run.stage !== 'fight' || !run.fight || run.fight.id !== fightId || run.settled.includes(fightId)) return run;
  const enc = encounterById(run.fight.enc),
    settled = [...run.settled, fightId].slice(-60),
    stats = { ...run.stats, fights: run.stats.fights + 1, rounds: run.stats.rounds + rounds };
  if (!won)
    return {
      ...run,
      settled,
      stats,
      stage: 'over',
      result: 'defeat',
      endedAt: run.fight.node,
      cause: enc.name,
      fight: null,
      offer: null,
      core: 0,
    };
  let r: Run = {
    ...run,
    settled,
    fight: null,
    stats: {
      ...stats,
      wins: stats.wins + 1,
      elites: stats.elites + (enc.kind === 'elite' ? 1 : 0),
      bosses: stats.bosses + (enc.kind === 'boss' ? 1 : 0),
    },
    core: Math.max(1, Math.min(RUN.core, core)),
  };
  const rich = enc.kind !== 'duel',
    bonus = rich && (hasRelic(r, 'bounty_mark') || hasRelic(r, 'ember_heart')) ? 1.5 : 1,
    glints = Math.round(enc.glints * bonus) + (hasRelic(r, 'glint_purse') ? 10 : 0);
  r = { ...r, glints: r.glints + glints, stats: { ...r.stats, glints: r.stats.glints + glints } };
  if (hasRelic(r, 'steady_ward')) r = heal(r, 2);
  r = heal(r, enc.kind === 'duel' ? RUN.afterglow : enc.kind === 'elite' ? RUN.afterglowElite : 0);
  if (enc.boss && !r.defeated.includes(enc.boss)) r = { ...r, defeated: [...r.defeated, enc.boss] };
  const label = `${run.fight.node}:win`,
    relics =
      enc.kind === 'duel'
        ? []
        : weighted(
            stream(run.seed, `${label}:relic`),
            RELICS.filter(x => !r.relics.includes(x.id)),
            () => 1,
            enc.kind === 'boss' ? 3 : 1,
          ).map(x => x.id);
  return {
    ...r,
    stage: 'reward',
    offer: {
      t: 'cards',
      cards: cardOffer(r, `${label}:cards`, enc.kind),
      from: enc.kind,
      relics: r.relics.length >= RELIC_MAX ? [] : relics,
      glints,
      took: false,
    },
  };
}

/* ------------------------------------------------------------------ choices at a node */
/** Finishing a node: back to the map, or on to the next chapter, or the end. */
export function finishNode(run: Run): Run {
  if (!run.node) return run;
  const n = nodeOf(run, run.node),
    cleared = [...run.cleared, n.id];
  let r: Run = { ...run, cleared, at: n.id, node: null, offer: null, stage: 'map' };
  if (n.kind === 'boss') {
    if (r.chapter >= RUN.chapters) return { ...r, stage: 'over', result: 'victory', endedAt: n.id };
    r = heal(r, RUN.chapterHeal);
    return { ...r, chapter: r.chapter + 1, at: null, cleared: [], stage: 'story' };
  }
  return r;
}
export type Choice = { relic?: string; card?: string };
/** Take a card (or skip for Glints), a relic if one was offered, then leave. */
export function claimReward(run: Run, pick: Choice): Run {
  const o = run.offer;
  if (run.stage !== 'reward' || !o || o.t !== 'cards' || o.took) return run;
  let r = run;
  if (pick.card && o.cards.includes(pick.card)) r = addCard(r, pick.card);
  else if (!pick.card || !o.cards.length) r = { ...r, glints: r.glints + RUN.skipGlints };
  if (pick.relic && o.relics.includes(pick.relic)) r = addRelic(r, pick.relic);
  if (o.from === 'reward') r = { ...r, glints: r.glints + o.glints, stats: { ...r.stats, glints: r.stats.glints + o.glints } };
  return finishNode(r);
}
export type Buy = { ok: true; run: Run } | { ok: false; why: string };
export function buyCard(run: Run, index: number): Buy {
  const o = run.offer;
  if (run.stage !== 'merchant' || o?.t !== 'merchant') return { ok: false, why: 'No merchant here' };
  const s = o.cards[index];
  if (!s || s.sold) return { ok: false, why: 'Sold' };
  if (run.glints < s.price) return { ok: false, why: `Needs ${s.price} Glints` };
  if (run.deck.length >= RUN.deckMax) return { ok: false, why: 'Your deck is full' };
  if (copiesOf(run.deck, s.id) >= RUN.copies) return { ok: false, why: 'You have enough copies' };
  const cards = o.cards.map((c, i) => (i === index ? { ...c, sold: true } : c));
  return { ok: true, run: { ...addCard({ ...run, glints: run.glints - s.price }, s.id), offer: { ...o, cards } } };
}
export function buyRelic(run: Run): Buy {
  const o = run.offer;
  if (run.stage !== 'merchant' || o?.t !== 'merchant' || !o.relic || o.relic.sold) return { ok: false, why: 'No relic' };
  if (run.relics.length >= RELIC_MAX) return { ok: false, why: `You carry ${RELIC_MAX} relics already` };
  if (run.glints < o.relic.price) return { ok: false, why: `Needs ${o.relic.price} Glints` };
  return {
    ok: true,
    run: { ...addRelic({ ...run, glints: run.glints - o.relic.price }, o.relic.id), offer: { ...o, relic: { ...o.relic, sold: true } } },
  };
}
export function buyHeal(run: Run): Buy {
  const o = run.offer;
  if (run.stage !== 'merchant' || o?.t !== 'merchant' || o.healed) return { ok: false, why: 'Already healed' };
  const price = priceOf(run, RUN.healPrice);
  if (run.core >= RUN.core) return { ok: false, why: 'Your Core is full' };
  if (run.glints < price) return { ok: false, why: `Needs ${price} Glints` };
  return { ok: true, run: { ...heal({ ...run, glints: run.glints - price }, RUN.heal), offer: { ...o, healed: true } } };
}
export function buyRemove(run: Run, id: string): Buy {
  if (run.stage !== 'merchant' || run.offer?.t !== 'merchant') return { ok: false, why: 'No merchant here' };
  const price = removePrice(run);
  if (!removable(run).includes(id))
    return {
      ok: false,
      why: run.deck.length <= RUN.deckMin ? `A deck needs at least ${RUN.deckMin} cards` : 'That card cannot be removed',
    };
  if (run.glints < price) return { ok: false, why: `Needs ${price} Glints` };
  return { ok: true, run: { ...removeCard({ ...run, glints: run.glints - price, removals: run.removals + 1 }, id) } };
}
export function buyUpgrade(run: Run, id: string): Buy {
  if (run.stage !== 'merchant' || run.offer?.t !== 'merchant') return { ok: false, why: 'No merchant here' };
  const price = priceOf(run, RUN.upgradePrice);
  if (!upgradable(run.deck).includes(id)) return { ok: false, why: 'That card cannot be upgraded' };
  if (run.glints < price) return { ok: false, why: `Needs ${price} Glints` };
  return { ok: true, run: upgradeCard({ ...run, glints: run.glints - price }, id) };
}
export function leaveNode(run: Run): Run {
  return run.stage === 'merchant' || run.stage === 'shrine' || (run.stage === 'rest' && run.offer?.t === 'rest' && run.offer.picked)
    ? finishNode(run)
    : run;
}

export const restHeal = (run: Run) => (run.stage === 'rest' ? RUN.heal + (hasRelic(run, 'campfire_kit') ? 3 : 0) : 0);
export function rest(run: Run, how: 'heal' | 'upgrade', card?: string): Buy {
  if (run.stage !== 'rest' || run.offer?.t !== 'rest' || run.offer.picked) return { ok: false, why: 'You have already rested' };
  let r = run;
  if (how === 'heal') r = heal(r, restHeal(run));
  else {
    if (!card || !upgradable(run.deck).includes(card)) return { ok: false, why: 'Choose a card that can be upgraded' };
    r = upgradeCard(r, card);
  }
  r = { ...r, stats: { ...r.stats, rests: r.stats.rests + 1 }, offer: { t: 'rest', picked: how, choices: [] } };
  return { ok: true, run: finishNode(r) };
}

/* ------------------------------------------------------------------ shrines */
export function bargainProblem(run: Run, id: string): string | null {
  if (id === 'lantern')
    return run.core <= 5 ? 'You cannot spare 5 Core' : run.relics.length >= RELIC_MAX ? 'You carry too many relics' : null;
  if (id === 'pawn') return run.glints < 40 ? 'Needs 40 Glints' : upgradable(run.deck).length ? null : 'Nothing to upgrade';
  if (id === 'idol')
    return run.core <= 4 ? 'You cannot spare 4 Core' : removable(run).length ? null : `A deck needs at least ${RUN.deckMin} cards`;
  if (id === 'gambler') return run.core <= 4 ? 'You cannot spare 4 Core' : null;
  if (id === 'pool') return run.glints < 30 ? 'Needs 30 Glints' : run.core >= RUN.core ? 'Your Core is full' : null;
  return 'Unknown bargain';
}
/** Accept a bargain. Bargains that need a choice (upgrade, remove) take it as `card`. */
export function bargain(run: Run, id: string, card?: string): Buy {
  const o = run.offer;
  if (run.stage !== 'shrine' || o?.t !== 'shrine' || o.used || !o.options.includes(id))
    return { ok: false, why: 'That bargain is not offered' };
  const why = bargainProblem(run, id);
  if (why) return { ok: false, why };
  let r: Run = { ...run, stats: { ...run.stats, bargains: run.stats.bargains + 1 } };
  if (id === 'lantern') {
    const pool = RELICS.filter(x => !r.relics.includes(x.id));
    r = addRelic(hurt(r, 5), weighted(stream(run.seed, `${run.node}:lantern`), pool, () => 1, 1)[0]?.id ?? '');
  } else if (id === 'pawn') {
    if (!card) return { ok: false, why: 'Choose a card to upgrade' };
    if (!upgradable(run.deck).includes(card)) return { ok: false, why: 'That card cannot be upgraded' };
    r = upgradeCard({ ...r, glints: r.glints - 40 }, card);
  } else if (id === 'idol') {
    if (!card) return { ok: false, why: 'Choose a card to remove' };
    if (!removable(run).includes(card)) return { ok: false, why: 'That card cannot be removed' };
    r = removeCard(hurt(r, 4), card);
  } else if (id === 'gambler') r = { ...hurt(r, 4), glints: r.glints + 55, stats: { ...r.stats, glints: r.stats.glints + 55 } };
  else if (id === 'pool') r = heal({ ...r, glints: r.glints - 30 }, 10);
  return { ok: true, run: finishNode({ ...r, offer: { ...o, used: true } }) };
}
export const needsCard = (id: string): 'upgrade' | 'remove' | null => (id === 'pawn' ? 'upgrade' : id === 'idol' ? 'remove' : null);

/* ------------------------------------------------------------------ story, ending, abandon */
export function seeStory(run: Run, id: string): Run {
  return run.story.includes(id) ? run : { ...run, story: [...run.story, id] };
}
/** After a chapter's story scene the map opens. */
export function startChapter(run: Run): Run {
  return run.stage === 'story' ? { ...run, stage: 'map' } : run;
}
export function abandon(run: Run): Run {
  return run.result
    ? run
    : { ...run, stage: 'over', result: 'defeat', cause: 'You walked away', endedAt: run.node ?? run.at, fight: null, offer: null };
}

export interface Summary {
  hero: HeroId;
  result: 'victory' | 'defeat';
  chapter: number;
  bosses: string[];
  deck: number;
  relics: string[];
  upgrades: number;
  stats: Stats;
  cause: string | null;
}
export function summary(run: Run): Summary {
  return {
    hero: run.hero,
    result: run.result ?? 'defeat',
    chapter: run.chapter,
    bosses: run.defeated.map(b => bossById(b).name),
    deck: run.deck.length,
    relics: run.relics.map(x => relicById(x)!.name),
    upgrades: run.deck.filter(c => c.endsWith('+')).length,
    stats: run.stats,
    cause: run.cause,
  };
}
