/** The durable Tactics profile and every transaction on it: levels, equipment, shop, rest, contract setup and the once-only reward claim. Pure functions: each returns a new profile (or why it refused) and never touches storage. */
import { ENCOUNTERS, HEROES, HERO_IDS } from '../content';
import {
  CONTRACTS,
  CONTRACT_BY_ID,
  MILESTONES,
  REPEAT_SHARE,
  foeScale,
  type ContractDef,
  type Difficulty,
  type MilestoneDef,
} from '../content/contracts';
import {
  ITEMS,
  MATERIALS,
  SLOTS,
  SUPPLIES,
  SUPPLY_CAP,
  SUPPLY_IDS,
  TEMPER_COST,
  TEMPER_MAX,
  type Slot,
  type SupplyId,
} from '../content/items';
import { NODE, pointsAt, TALENTS, validTalents } from '../content/talents';
import type { BattleOptions } from '../core/actors';
import { fnv1a, nextRng, seedState } from '../../core/random';
import type { BattleState } from '../core/types';
import { XP_SHARE, levelFor, xpFor } from './levels';
import { heroNumbers } from './stats';

export interface HeroProgress {
  xp: number /** share of max HP left from the last contract */;
  hp: number;
  ko: boolean;
  gear: Record<Slot, number | null>;
}
export interface Owned {
  uid: number;
  item: string /** tempering steps, 0 to TEMPER_MAX */;
  plus?: number;
}
export type GearSet = Record<Slot, number | null>;
export const SETS = 3;
export interface Profile {
  heroes: Record<string, HeroProgress>;
  inventory: Owned[];
  nextUid: number;
  supplies: Record<SupplyId, number>;
  shards: number;
  materials: Record<string, number>;
  milestones: string[] /** wins per contract */;
  cleared: Record<string, number> /** the different bosses each hero has helped defeat */;
  bossWins: Record<string, string[]>;
  /** claimed rewards, newest last */ receipts: string[];
  difficulty: Difficulty;
  /** learned talent steps per hero */ talents?: Record<string, string[]>;
  /** saved gear sets per hero */ sets?: Record<string, (GearSet | null)[]>;
}
const RECEIPT_CAP = 200,
  SELL_SHARE = 0.4;
const freshHero = (): HeroProgress => ({ xp: 0, hp: 1, ko: false, gear: { focus: null, armor: null, charm: null } });
export function blankProfile(): Profile {
  return {
    heroes: Object.fromEntries(HERO_IDS.map(id => [id, freshHero()])),
    inventory: [
      { uid: 1, item: 'travel_vest' },
      { uid: 2, item: 'spark_charm' },
    ],
    nextUid: 3,
    supplies: { draught: 2, vial: 1, ember: 0 },
    shards: 120,
    materials: Object.fromEntries(Object.keys(MATERIALS).map(m => [m, 0])),
    milestones: [],
    cleared: {},
    bossWins: Object.fromEntries(HERO_IDS.map(id => [id, []])),
    receipts: [],
    difficulty: 'normal',
  };
}
export type Done = { ok: true; profile: Profile } | { ok: false; reason: string };
const no = (reason: string): Done => ({ ok: false, reason });
const clone = (p: Profile): Profile => JSON.parse(JSON.stringify(p)) as Profile;

/* ------------------------------------------------------------------ queries */
export const levelOf = (p: Profile, hero: string) => levelFor(p.heroes[hero].xp);
export const unlockedForms = (p: Profile, hero: string): number[] =>
  [
    0,
    ...MILESTONES.filter(m => p.milestones.includes(m.id)).flatMap(m => (m.forms ?? []).filter(([h]) => h === hero).map(([, f]) => f)),
  ].sort((a, b) => a - b);
export const hasUltimate = (p: Profile, hero: string) => MILESTONES.some(m => m.ultimate === hero && p.milestones.includes(m.id));
export const ownedOf = (p: Profile, uid: number | null) => (uid === null ? null : (p.inventory.find(o => o.uid === uid) ?? null));
export const wearer = (p: Profile, uid: number): string | null => HERO_IDS.find(h => SLOTS.some(s => p.heroes[h].gear[s] === uid)) ?? null;
const gearOf = (p: Profile, hero: string): Owned[] => SLOTS.map(s => ownedOf(p, p.heroes[hero].gear[s])).filter((x): x is Owned => !!x);
export const talentsOf = (p: Profile, hero: string): readonly string[] => p.talents?.[hero] ?? [];
export const freePoints = (p: Profile, hero: string) => pointsAt(levelOf(p, hero)) - talentsOf(p, hero).length;
export const numbersOf = (p: Profile, hero: string) => heroNumbers(hero, levelOf(p, hero), gearOf(p, hero), talentsOf(p, hero));
/** the same hero with one piece swapped in, for the comparison panel */
export function numbersWith(p: Profile, hero: string, uid: number) {
  const o = ownedOf(p, uid);
  if (!o) return numbersOf(p, hero);
  const slot = ITEMS[o.item].slot;
  const items = SLOTS.map(s => (s === slot ? o : ownedOf(p, p.heroes[hero].gear[s]))).filter((x): x is Owned => !!x);
  return heroNumbers(hero, levelOf(p, hero), items, talentsOf(p, hero));
}
export const available = (p: Profile, c: ContractDef): boolean => !c.after || (p.cleared[c.after] ?? 0) > 0;
export function requirementText(m: MilestoneDef, p: Profile): string {
  if (m.require.kind === 'bosses')
    return `${m.text} (${Math.min(m.require.count, p.bossWins[m.require.hero]?.length ?? 0)} / ${m.require.count})`;
  return m.text;
}
export const milestoneFor = (hero: string, form: number) =>
  MILESTONES.find(m => m.forms?.some(([h, f]) => h === hero && f === form)) ?? null;
export const ultimateMilestone = (hero: string) => MILESTONES.find(m => m.ultimate === hero)!;
/** the same attempt keeps its seed until it is won, so leaving and retrying cannot reroll a reward */
export function contractSeed(p: Profile, contract: string): number {
  return fnv1a(`${contract}#${p.cleared[contract] ?? 0}`) >>> 1 || 1;
}

/* ------------------------------------------------------------------ equipment, shop, rest */
export function equip(p: Profile, hero: string, uid: number): Done {
  const o = ownedOf(p, uid);
  if (!o || !p.heroes[hero]) return no('Not in the inventory');
  const def = ITEMS[o.item];
  if (levelOf(p, hero) < def.level) return no(`Needs level ${def.level}`);
  const next = clone(p);
  for (const h of HERO_IDS) for (const s of SLOTS) if (next.heroes[h].gear[s] === uid) next.heroes[h].gear[s] = null;
  next.heroes[hero].gear[def.slot] = uid;
  return { ok: true, profile: next };
}
export function unequip(p: Profile, hero: string, slot: Slot): Done {
  if (p.heroes[hero]?.gear[slot] === null) return no('Nothing there');
  const next = clone(p);
  next.heroes[hero].gear[slot] = null;
  return { ok: true, profile: next };
}
export const stockOpen = (p: Profile, rarity: 'common' | 'rare' | 'relic') =>
  rarity === 'common' || MILESTONES.some(m => m.stock === rarity && p.milestones.includes(m.id));
export function whyNotBuy(p: Profile, id: string): string | null {
  const supply = SUPPLIES[id as SupplyId];
  if (supply)
    return p.supplies[supply.id] >= SUPPLY_CAP ? `You can carry ${SUPPLY_CAP}` : p.shards < supply.price ? 'Not enough shards' : null;
  const it = ITEMS[id];
  if (!it) return 'Not sold here';
  if (it.keepsake) return 'A keepsake is never sold';
  if (!stockOpen(p, it.rarity)) return it.rarity === 'rare' ? 'Opens when the Fracture Warden falls' : 'Opens when the Null Seraph falls';
  if (p.shards < it.price) return 'Not enough shards';
  const short = Object.entries(it.materials ?? {}).find(([m, n]) => (p.materials[m] ?? 0) < n);
  return short ? `Needs ${short[1]} ${MATERIALS[short[0]]}` : null;
}
export function buy(p: Profile, id: string): Done {
  const why = whyNotBuy(p, id);
  if (why) return no(why);
  const next = clone(p),
    supply = SUPPLIES[id as SupplyId];
  if (supply) {
    next.shards -= supply.price;
    next.supplies[supply.id]++;
    return { ok: true, profile: next };
  }
  const it = ITEMS[id];
  next.shards -= it.price;
  for (const [m, n] of Object.entries(it.materials ?? {})) next.materials[m] -= n;
  next.inventory.push({ uid: next.nextUid++, item: id });
  return { ok: true, profile: next };
}
export const sellPrice = (id: string) => Math.floor(ITEMS[id].price * SELL_SHARE);
export function sell(p: Profile, uid: number): Done {
  const o = ownedOf(p, uid);
  if (!o) return no('Not in the inventory');
  const who = wearer(p, uid);
  if (who) return no(`${HEROES[who].name} is wearing it`);
  if (ITEMS[o.item].keepsake) return no('A keepsake is never sold');
  const next = clone(p);
  next.inventory = next.inventory.filter(x => x.uid !== uid);
  next.shards += sellPrice(o.item);
  return { ok: true, profile: next };
}
export const temperCost = (p: Profile, uid: number): number | null => {
  const o = ownedOf(p, uid);
  return o && (o.plus ?? 0) < TEMPER_MAX ? TEMPER_COST[ITEMS[o.item].rarity][o.plus ?? 0] : null;
};
export function whyNotTemper(p: Profile, uid: number): string | null {
  const o = ownedOf(p, uid);
  if (!o) return 'Not in the inventory';
  const cost = temperCost(p, uid);
  return cost === null ? 'Fully tempered' : p.shards < cost ? 'Not enough shards' : null;
}
export function temper(p: Profile, uid: number): Done {
  const why = whyNotTemper(p, uid);
  if (why) return no(why);
  const next = clone(p),
    cost = temperCost(p, uid)!,
    o = ownedOf(next, uid)!;
  next.shards -= cost;
  o.plus = (o.plus ?? 0) + 1;
  return { ok: true, profile: next };
}
export function whyNotLearn(p: Profile, id: string): string | null {
  const n = NODE[id];
  if (!n) return 'Unknown talent';
  const have = talentsOf(p, n.hero);
  if (have.includes(id)) return 'Learned';
  if (n.step > 0 && !have.includes(n.path.nodes[n.step - 1].id)) return `Learn ${n.path.nodes[n.step - 1].name} first`;
  return freePoints(p, n.hero) < 1 ? 'No points left' : null;
}
export function learn(p: Profile, id: string): Done {
  const why = whyNotLearn(p, id);
  if (why) return no(why);
  const next = clone(p),
    { hero } = NODE[id];
  next.talents = { ...next.talents, [hero]: [...talentsOf(p, hero), id] };
  return { ok: true, profile: next };
}
/** Takes a step back, and with it every later step of the same path. */
export function unlearn(p: Profile, id: string): Done {
  const n = NODE[id];
  if (!n || !talentsOf(p, n.hero).includes(id)) return no('Not learned');
  const gone = new Set(n.path.nodes.slice(n.step).map(x => x.id)),
    next = clone(p);
  next.talents = { ...next.talents, [n.hero]: talentsOf(p, n.hero).filter(x => !gone.has(x)) };
  return { ok: true, profile: next };
}
export function resetTalents(p: Profile, hero: string): Profile {
  const next = clone(p);
  next.talents = { ...next.talents, [hero]: [] };
  return next;
}
/** Camp rest: the checkpoint heals and raises everyone. */
export function rest(p: Profile): Profile {
  const next = clone(p);
  for (const h of HERO_IDS) {
    next.heroes[h].hp = 1;
    next.heroes[h].ko = false;
  }
  return next;
}

/* ------------------------------------------------------------------ contracts */
export function contractOptions(
  p: Profile,
  contract: string,
  party: string[],
  o: { /** the campaign opened this fight itself */ story?: boolean } = {},
): { ok: true; options: BattleOptions } | { ok: false; reason: string } {
  const c = CONTRACT_BY_ID[contract];
  if (!c) return { ok: false, reason: 'No such contract' };
  if (!o.story && !available(p, c)) return { ok: false, reason: `Clear ${ENCOUNTERS[c.after!].name} first` };
  if (!party.length) return { ok: false, reason: 'Pick at least one hero' };
  if (party.every(h => p.heroes[h].ko)) return { ok: false, reason: 'Everyone picked is down: rest at camp first' };
  const heroes = Object.fromEntries(
    party.map(h => {
      const n = numbersOf(p, h),
        s = p.heroes[h];
      return [
        h,
        {
          level: levelOf(p, h),
          maxHp: n.maxHp,
          hp: s.ko ? 0 : Math.max(1, Math.round(n.maxHp * s.hp)),
          stats: n.stats,
          forms: unlockedForms(p, h),
          perks: n.perks,
          arts: hasUltimate(p, h),
        },
      ];
    }),
  );
  return {
    ok: true,
    options: { party, heroes, scale: foeScale(c.level, p.difficulty, ENCOUNTERS[contract].boss), supplies: { ...p.supplies } },
  };
}
/** Supplies are spent the moment they are used: every safe point and the end of a battle take what was used since the last one (`before`) out of the bag. Purchases made while a battle is suspended are untouched. */
export function spendSupplies(p: Profile, before: Record<string, number>, after: Record<string, number>): Profile {
  const used = SUPPLY_IDS.map(id => [id, Math.max(0, (before[id] ?? 0) - (after[id] ?? 0))] as const).filter(([, n]) => n > 0);
  if (!used.length) return p;
  const next = clone(p);
  for (const [id, n] of used) next.supplies[id] = Math.max(0, next.supplies[id] - n);
  return next;
}
export interface HeroGain {
  hero: string;
  xp: number;
  from: number;
  to: number;
  before: number;
  after: number;
  role: 'active' | 'down' | 'reserve';
}
export interface Reward {
  contract: string;
  first: boolean;
  already: boolean;
  shards: number;
  materials: Record<string, number>;
  items: string[];
  supplies: Partial<Record<SupplyId, number>>;
  heroes: HeroGain[];
  milestones: string[];
}
const met = (m: MilestoneDef, p: Profile, contract: string, party: string[]) =>
  m.require.kind === 'bosses'
    ? (p.bossWins[m.require.hero]?.length ?? 0) >= m.require.count
    : m.require.contract === contract && (!m.require.hero || party.includes(m.require.hero));
/** The one reward for a won contract. The receipt (contract and seed) makes a second claim of the same battle a no-op. `bag` is what the battle held at its last safe point. */
export function claimVictory(
  p: Profile,
  contract: string,
  final: BattleState,
  bag: Record<string, number> = final.items,
): { profile: Profile; reward: Reward } {
  const c = CONTRACT_BY_ID[contract],
    receipt = `${contract}:${final.seed}`,
    party = final.actors.filter(a => a.side === 'hero');
  const empty: Reward = {
    contract,
    first: false,
    already: true,
    shards: 0,
    materials: {},
    items: [],
    supplies: {},
    heroes: [],
    milestones: [],
  };
  if (!c || final.outcome !== 'won' || p.receipts.includes(receipt)) return { profile: p, reward: empty };
  const next = clone(spendSupplies(p, bag, final.items)),
    first = !next.cleared[contract],
    share = (n: number) => (first ? n : Math.floor(n * REPEAT_SHARE));
  const reward: Reward = { ...empty, first, already: false, shards: share(c.shards), materials: { [c.material]: first ? c.materials : 1 } };
  next.shards += reward.shards;
  next.materials[c.material] = (next.materials[c.material] ?? 0) + reward.materials[c.material];
  if (first && c.item) {
    next.inventory.push({ uid: next.nextUid++, item: c.item });
    reward.items.push(c.item);
  }
  const give = (id: SupplyId, n: number) => {
    const room = Math.min(n, SUPPLY_CAP - next.supplies[id]);
    next.supplies[id] += room;
    if (room) reward.supplies[id] = (reward.supplies[id] ?? 0) + room;
    const over = n - room;
    if (over) {
      const paid = Math.floor((SUPPLIES[id].price * over) / 2);
      next.shards += paid;
      reward.shards += paid;
    }
  };
  if (first) for (const [id, n] of Object.entries(c.supplies ?? {})) give(id as SupplyId, n);
  const [roll] = nextRng(seedState(final.seed ^ 0x5bd1e995));
  if (roll < 0.25) give(roll < 0.125 ? 'draught' : 'vial', 1);
  const xp = share(c.xp);
  for (const id of HERO_IDS) {
    const actor = party.find(a => a.defId === id),
      h = next.heroes[id],
      role: HeroGain['role'] = !actor ? 'reserve' : actor.ko ? 'down' : 'active',
      gain = Math.floor(xp * XP_SHARE[role]);
    const before = h.xp,
      from = levelFor(before);
    h.xp = Math.min(xpFor(20), before + gain);
    reward.heroes.push({ hero: id, xp: gain, from, to: levelFor(h.xp), before, after: h.xp, role });
    // the party keeps the wounds it left the battle with: only camp rest heals
    if (actor) {
      h.ko = actor.ko;
      h.hp = actor.ko ? 0 : actor.hp / actor.maxHp;
    }
  }
  next.cleared[contract] = (next.cleared[contract] ?? 0) + 1;
  if (ENCOUNTERS[contract].boss)
    for (const a of party) if (!next.bossWins[a.defId].includes(contract)) next.bossWins[a.defId].push(contract);
  const ids = party.map(a => a.defId);
  for (const m of MILESTONES)
    if (!next.milestones.includes(m.id) && met(m, next, contract, ids)) {
      next.milestones.push(m.id);
      reward.milestones.push(m.id);
    }
  next.receipts = [...next.receipts, receipt].slice(-RECEIPT_CAP);
  return { profile: next, reward };
}
/** stored sets, field by field; a piece no longer owned becomes an empty slot */
function cleanSets(raw: unknown, inventory: Owned[]): Profile['sets'] {
  const out: NonNullable<Profile['sets']> = {};
  for (const hero of HERO_IDS) {
    const list = (raw as Record<string, unknown> | undefined)?.[hero];
    if (!Array.isArray(list)) continue;
    const kept = Array.from({ length: SETS }, (_, i): GearSet | null => {
      const x = list[i];
      if (!x || typeof x !== 'object') return null;
      return Object.fromEntries(
        SLOTS.map(s => {
          const o = inventory.find(v => v.uid === x[s]);
          return [s, o && ITEMS[o.item].slot === s ? o.uid : null];
        }),
      ) as GearSet;
    });
    if (kept.some(Boolean)) out[hero] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}
/** Validates stored data field by field; anything unknown is dropped, numbers are clamped, and one item instance is worn at most once. */
export function sanitiseProfile(raw: unknown): Profile {
  const b = blankProfile();
  if (!raw || typeof raw !== 'object') return b;
  const o = raw as Partial<Profile>;
  const int = (v: unknown, d: number, max = 1e9) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : d;
  const seen = new Set<number>(),
    inventory: Owned[] = [];
  for (const x of Array.isArray(o.inventory) ? o.inventory : b.inventory) {
    const uid = int(x?.uid, 0);
    if (uid > 0 && ITEMS[x?.item] && !seen.has(uid)) {
      seen.add(uid);
      const plus = int(x.plus, 0, TEMPER_MAX);
      inventory.push(plus ? { uid, item: x.item, plus } : { uid, item: x.item });
    }
  }
  const worn = new Set<number>(),
    heroes: Profile['heroes'] = {};
  for (const id of HERO_IDS) {
    const h = o.heroes?.[id] as Partial<HeroProgress> | undefined,
      f = freshHero();
    heroes[id] = f;
    if (!h) continue;
    f.xp = int(h.xp, 0, xpFor(20));
    f.ko = !!h.ko;
    f.hp = f.ko ? 0 : typeof h.hp === 'number' && Number.isFinite(h.hp) ? Math.max(0.001, Math.min(1, h.hp)) : 1;
    for (const s of SLOTS) {
      const uid = h.gear?.[s];
      const it = inventory.find(x => x.uid === uid);
      if (typeof uid === 'number' && it && ITEMS[it.item].slot === s && !worn.has(uid) && levelFor(f.xp) >= ITEMS[it.item].level) {
        worn.add(uid);
        f.gear[s] = uid;
      }
    }
  }
  const counts = (rec: unknown, keys: readonly string[], d: Record<string, number>, max?: number) =>
    Object.fromEntries(keys.map(k => [k, int((rec as Record<string, unknown> | undefined)?.[k], d[k] ?? 0, max)]));
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const cleared: Record<string, number> = {};
  for (const c of CONTRACTS) {
    const n = int(o.cleared?.[c.id], 0);
    if (n) cleared[c.id] = n;
  }
  const profile: Profile = {
    heroes,
    inventory,
    nextUid: Math.max(int(o.nextUid, b.nextUid), 1, ...inventory.map(x => x.uid + 1)),
    supplies: counts(o.supplies, SUPPLY_IDS, b.supplies, SUPPLY_CAP) as Profile['supplies'],
    shards: int(o.shards, b.shards),
    materials: counts(o.materials, Object.keys(MATERIALS), b.materials),
    milestones: [...new Set(strings(o.milestones))].filter(id => MILESTONES.some(m => m.id === id)),
    cleared,
    bossWins: Object.fromEntries(HERO_IDS.map(h => [h, [...new Set(strings(o.bossWins?.[h]))].filter(c => CONTRACT_BY_ID[c])])),
    receipts: strings(o.receipts).slice(-RECEIPT_CAP),
    difficulty: o.difficulty === 'story' || o.difficulty === 'challenging' ? o.difficulty : 'normal',
  };
  const sets = cleanSets(o.sets, inventory),
    learned = Object.fromEntries(
      Object.keys(TALENTS)
        .map(h => [h, validTalents(h, o.talents?.[h], levelFor(heroes[h].xp))] as const)
        .filter(([, list]) => list.length),
    );
  return { ...profile, ...(Object.keys(learned).length ? { talents: learned } : {}), ...(sets ? { sets } : {}) };
}
