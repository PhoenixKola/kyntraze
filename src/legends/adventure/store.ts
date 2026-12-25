/** B50 adventure persistence shapes: the profile (what you have ever done), validation of a loaded or imported run, and badges. Hostile or damaged values are repaired or the run is dropped; the profile never is. */
import { CARD } from '../content/cards';
import { LEGENDS_HEROES, type HeroId } from '../core/types';
import { BOSSES, ENCOUNTERS, RELICS, RUN } from './data';
import { blankStats, deckIssue, genMap, type Offer, type Run, type Stage, type Summary } from './run';

export const HEROES: readonly HeroId[] = LEGENDS_HEROES;
export interface AdvProfile {
  runs: number;
  victories: number;
  defeats: number;
  heroWins: Record<HeroId, number>;
  bossKills: Record<string, number>;
  /** the highest difficulty you may start (0-3) */ unlocked: number;
  seen: { bosses: string[]; relics: string[]; scenes: string[]; encounters: string[] };
  badges: string[];
  settledRuns: string[];
  last: Summary | null;
  bestChapter: number;
}
const heroCount = (): Record<HeroId, number> => ({ kai: 0, ren: 0, sora: 0, vex: 0, astra: 0 });
export const blankProfile = (): AdvProfile => ({
  runs: 0,
  victories: 0,
  defeats: 0,
  heroWins: heroCount(),
  bossKills: {},
  unlocked: 0,
  seen: { bosses: [], relics: [], scenes: [], encounters: [] },
  badges: [],
  settledRuns: [],
  last: null,
  bestChapter: 0,
});
export interface AdventureSave {
  run: Run | null;
  profile: AdvProfile;
}
export const blankAdventure = (): AdventureSave => ({ run: null, profile: blankProfile() });

export interface Badge {
  id: string;
  name: string;
  text: string;
  have: (p: AdvProfile) => boolean;
}
export const BADGES: readonly Badge[] = [
  { id: 'first_steps', name: 'First Steps', text: 'Finish a run, win or lose.', have: p => p.runs > 0 },
  { id: 'gate_breaker', name: 'Gate Breaker', text: 'Defeat the Fracture Warden.', have: p => (p.bossKills.warden ?? 0) > 0 },
  {
    id: 'legend_hunter',
    name: 'Legend Hunter',
    text: 'Defeat all four optional legends.',
    have: p => ['hollow_choir', 'castellan', 'mirror_tyrant', 'chronophage'].every(b => (p.bossKills[b] ?? 0) > 0),
  },
  {
    id: 'nine_down',
    name: 'Nine Down',
    text: 'Defeat every one of the nine bosses.',
    have: p => BOSSES.every(b => (p.bossKills[b.id] ?? 0) > 0),
  },
  { id: 'far_side', name: 'The Far Side', text: 'Win a run.', have: p => p.victories > 0 },
  ...HEROES.map(h => ({
    id: `hero_${h}`,
    name: `${h[0].toUpperCase()}${h.slice(1)}’s Path`,
    text: `Win a run as ${h[0].toUpperCase()}${h.slice(1)}.`,
    have: (p: AdvProfile) => p.heroWins[h] > 0,
  })),
  { id: 'four_paths', name: 'Four Paths', text: 'Win a run with every hero.', have: p => HEROES.every(h => p.heroWins[h] > 0) },
  { id: 'ascendant', name: 'Ascendant', text: 'Unlock the hardest difficulty.', have: p => p.unlocked >= RUN.maxAscension },
  { id: 'relic_keeper', name: 'Relic Keeper', text: 'Find every relic.', have: p => RELICS.every(r => p.seen.relics.includes(r.id)) },
];

/* ------------------------------------------------------------------ validation */
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown, hi = 1e7) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0);
const ids = (v: unknown, ok: (s: string) => boolean, max = 200) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length < 60 && ok(x)))].slice(0, max) : [];
const STAGES: Stage[] = ['story', 'map', 'fight', 'reward', 'merchant', 'shrine', 'rest', 'over'];
const real = (id: string) =>
  Object.hasOwn(CARD, id) && CARD[id].kind !== 'form' && CARD[id].kind !== 'overdrive' && !id.startsWith('rule_');
const encId = (id: string) => ENCOUNTERS.some(e => e.id === id),
  bossId = (id: string) => BOSSES.some(b => b.id === id),
  relicId = (id: string) => RELICS.some(r => r.id === id),
  scene = (id: string) => /^[a-z0-9_]{1,30}$/.test(id);

export function validateProfile(raw: unknown): AdvProfile {
  const o = obj(raw),
    s = obj(o.seen),
    hw = obj(o.heroWins),
    bk = obj(o.bossKills),
    last = obj(o.last);
  const summary: Summary | null =
    HEROES.includes(last.hero as HeroId) && (last.result === 'victory' || last.result === 'defeat')
      ? {
          hero: last.hero as HeroId,
          result: last.result,
          chapter: Math.min(RUN.chapters, Math.max(1, num(last.chapter))),
          bosses: ids(last.bosses, () => true, 12),
          deck: num(last.deck, 99),
          relics: ids(last.relics, () => true, 8),
          upgrades: num(last.upgrades, 99),
          stats: sanitizeStats(last.stats),
          cause: typeof last.cause === 'string' ? last.cause.slice(0, 60) : null,
        }
      : null;
  return {
    runs: num(o.runs),
    victories: num(o.victories),
    defeats: num(o.defeats),
    heroWins: { kai: num(hw.kai), ren: num(hw.ren), sora: num(hw.sora), vex: num(hw.vex), astra: num(hw.astra) },
    bossKills: Object.fromEntries(BOSSES.filter(b => num(bk[b.id]) > 0).map(b => [b.id, num(bk[b.id])])),
    unlocked: Math.min(RUN.maxAscension, num(o.unlocked)),
    seen: {
      bosses: ids(s.bosses, bossId),
      relics: ids(s.relics, relicId),
      scenes: ids(s.scenes, scene, 60),
      encounters: ids(s.encounters, encId),
    },
    badges: ids(o.badges, id => BADGES.some(b => b.id === id)),
    settledRuns: ids(o.settledRuns, id => /^r[a-z0-9-]{1,30}$/.test(id), 40),
    last: summary,
    bestChapter: Math.min(RUN.chapters, num(o.bestChapter)),
  };
}
function sanitizeStats(raw: unknown) {
  const o = obj(raw),
    s = blankStats();
  for (const k of Object.keys(s) as (keyof typeof s)[]) s[k] = num(o[k], 99999);
  return s;
}

/** A run from storage or an import: structurally checked against the generated map, or dropped. */
export function validateRun(raw: unknown): Run | null {
  const o = obj(raw);
  if (o.v !== 1) return null;
  const hero = o.hero as HeroId;
  if (!HEROES.includes(hero) || typeof o.seed !== 'number' || !Number.isFinite(o.seed)) return null;
  const chapter = num(o.chapter, RUN.chapters);
  if (chapter < 1) return null;
  const seed = Math.floor(o.seed) >>> 0,
    stage = o.stage as Stage;
  if (!STAGES.includes(stage)) return null;
  const deck = Array.isArray(o.deck) ? o.deck.filter((x): x is string => typeof x === 'string' && real(x)) : [];
  if (deckIssue(deck, hero)) return null;
  const map = genMap(seed, chapter),
    at = typeof o.at === 'string' && map.some(n => n.id === o.at) ? o.at : null,
    node = typeof o.node === 'string' && map.some(n => n.id === o.node) ? o.node : null;
  const result = o.result === 'victory' || o.result === 'defeat' ? o.result : null;
  if ((stage === 'over') !== (result !== null)) return null;
  const run: Run = {
    v: 1,
    id: typeof o.id === 'string' && /^r[a-z0-9-]{1,30}$/.test(o.id) ? o.id : `r${seed.toString(36)}-${hero}`,
    seed,
    hero,
    ascension: Math.min(RUN.maxAscension, num(o.ascension)),
    chapter,
    at,
    node,
    cleared: ids(o.cleared, id => map.some(n => n.id === id)),
    stage,
    deck,
    core: Math.min(RUN.core, Math.max(result === 'defeat' ? 0 : 1, num(o.core))),
    glints: num(o.glints, 99999),
    relics: ids(o.relics, relicId, 4),
    offer: null,
    defeated: ids(o.defeated, bossId),
    stats: sanitizeStats(o.stats),
    removals: num(o.removals, 99),
    settled: ids(o.settled, () => true, 60),
    fight: null,
    last: null,
    result,
    story: ids(o.story, scene, 60),
    endedAt: typeof o.endedAt === 'string' ? o.endedAt.slice(0, 20) : null,
    cause: typeof o.cause === 'string' ? o.cause.slice(0, 60) : null,
  };
  const fight = (v: unknown) => {
    const f = obj(v);
    if (
      typeof f.id !== 'string' ||
      typeof f.node !== 'string' ||
      typeof f.enc !== 'string' ||
      !encId(f.enc) ||
      !map.some(n => n.id === f.node && n.enc === f.enc)
    )
      return null;
    const d = Array.isArray(f.deck) ? f.deck.filter((x): x is string => typeof x === 'string' && real(x)) : [];
    return {
      id: f.id.slice(0, 60),
      node: f.node,
      enc: f.enc,
      seed: num(f.seed, 2 ** 32) >>> 0 || 1,
      deck: d,
      core: Math.min(RUN.core, Math.max(1, num(f.core))),
      reserve: Math.min(3, num(f.reserve)),
    };
  };
  run.fight = fight(o.fight);
  run.last = fight(o.last);
  if (stage === 'fight' && !run.fight) return null;
  if (stage === 'fight' || stage === 'reward' || stage === 'merchant' || stage === 'shrine' || stage === 'rest') {
    if (!node) return null;
  }
  run.offer = validateOffer(o.offer, stage);
  if ((stage === 'reward' || stage === 'merchant' || stage === 'shrine' || stage === 'rest') && !run.offer) return null;
  return run;
}
function validateOffer(raw: unknown, stage: Stage): Offer | null {
  const o = obj(raw),
    card = (x: unknown): x is string => typeof x === 'string' && real(x);
  if (stage === 'reward' && o.t === 'cards')
    return {
      t: 'cards',
      cards: (Array.isArray(o.cards) ? o.cards.filter(card) : []).slice(0, 5),
      from: (['duel', 'elite', 'boss', 'reward', 'shrine', 'merchant', 'rest'] as const).find(k => k === o.from) ?? 'duel',
      relics: ids(o.relics, relicId, 3),
      glints: num(o.glints, 999),
      took: o.took === true,
    };
  if (stage === 'merchant' && o.t === 'merchant') {
    const r = obj(o.relic);
    return {
      t: 'merchant',
      cards: (Array.isArray(o.cards) ? o.cards : []).slice(0, 4).flatMap(c => {
        const x = obj(c);
        return card(x.id) ? [{ id: x.id, price: num(x.price, 999), sold: x.sold === true }] : [];
      }),
      relic: typeof r.id === 'string' && relicId(r.id) ? { id: r.id, price: num(r.price, 999), sold: r.sold === true } : null,
      healed: o.healed === true,
    };
  }
  if (stage === 'shrine' && o.t === 'shrine')
    return {
      t: 'shrine',
      options: ids(o.options, id => ['lantern', 'pawn', 'idol', 'gambler', 'pool'].includes(id), 3),
      pick: null,
      used: o.used === true,
    };
  if (stage === 'rest' && o.t === 'rest')
    return { t: 'rest', picked: o.picked === 'heal' || o.picked === 'upgrade' ? o.picked : null, choices: [] };
  return null;
}
