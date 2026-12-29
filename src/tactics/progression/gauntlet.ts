/** The gauntlet: one fight after another with the same party. Health carries over, every win offers a piece of borrowed gear or a rest, and only the longest runs are remembered. It never touches the story. Pure. */
import { fnvStep, Rng } from '../../core/random';
import { ENCOUNTERS, ENCOUNTER_IDS, HEROES } from '../content';
import { ITEMS, ITEM_IDS, type Bonus, type PerkId } from '../content/items';
import { normalizeParty, type BattleOptions, type HeroSetup } from '../core/actors';
import type { BattleState, EncounterTier } from '../core/types';

export const REST = 'rest';
/** what a rest gives back, how a fallen hero stands up, and how often a boss waits */
export const REST_HEAL = 0.4,
  RISE = 0.2,
  BOSS_EVERY = 5;
const FOES = { hp: 0.72, hpStep: 0.1, atk: 0.88, atkStep: 0.12 },
  /** bosses are authored as battles of their own, so here they come a little softer */ BOSS = 0.85,
  SPEED_CAP = 0.3;
const TIERS: readonly EncounterTier[] = ['normal', 'mixed', 'normal', 'elite', 'boss'];

export interface GauntletRun {
  seed: number;
  party: string[];
  /** the fight that comes next, from 1 */ fight: number;
  /** each hero's health as a share of the full bar */ hp: Record<string, number>;
  /** borrowed gear, worn by the whole party */ gear: string[];
  /** what the last win offers, until one is taken */ offer: string[] | null;
}
export interface Gauntlet {
  /** most fights won in one run, by party size */ best: [number, number, number];
  run: GauntletRun | null;
}
export const blankGauntlet = (): Gauntlet => ({ best: [0, 0, 0], run: null });

export function startGauntlet(seed: number, heroes: string[]): GauntletRun {
  const party = normalizeParty(heroes);
  return { seed, party, fight: 1, hp: Object.fromEntries(party.map(h => [h, 1])), gear: [], offer: null };
}
const roll = (run: GauntletRun, fight: number, salt: number) => new Rng(fnvStep(fnvStep(fnvStep(run.seed, fight), salt), 0x67));
/** Which fight stands at a place in the line. The same tier never brings the same fight twice until all of them were seen. */
export function fightAt(run: GauntletRun, fight = run.fight): string {
  const tier = TIERS[(fight - 1) % TIERS.length],
    pool = ENCOUNTER_IDS.filter(id => ENCOUNTERS[id].tier === tier),
    nth = TIERS.reduce((n, t, i) => n + (t === tier ? Math.floor((fight - 1 - i + TIERS.length) / TIERS.length) : 0), 0) - 1,
    lap = Math.floor(nth / pool.length);
  return roll(run, lap, tier.length * 31 + tier.charCodeAt(0)).shuffle(pool)[nth % pool.length];
}
export const gearBonus = (gear: readonly string[]): Required<Bonus> => {
  const sum: Required<Bonus> = { hp: 0, atk: 0, pow: 0, def: 0, spd: 0, crit: 0 };
  for (const id of gear) for (const [k, v] of Object.entries(ITEMS[id].bonus)) sum[k as keyof Bonus] += v;
  sum.spd = Math.min(SPEED_CAP, sum.spd);
  return sum;
};
export const maxHpOf = (run: GauntletRun, hero: string) => Math.round(HEROES[hero].maxHp * (1 + gearBonus(run.gear).hp));

export function gauntletOptions(run: GauntletRun): BattleOptions {
  const b = gearBonus(run.gear),
    perks = [...new Set(run.gear.map(id => ITEMS[id].perk).filter((p): p is PerkId => !!p))],
    n = run.fight - 1,
    soft = run.fight % BOSS_EVERY === 0 ? BOSS : 1;
  const setup = (h: string): HeroSetup => {
    const d = HEROES[h],
      maxHp = maxHpOf(run, h);
    return {
      level: 1,
      maxHp,
      hp: Math.max(1, Math.round(maxHp * run.hp[h])),
      stats: {
        atk: Math.round(d.stats.atk * (1 + b.atk)),
        pow: Math.round(d.stats.pow * (1 + b.pow)),
        def: Math.round(d.stats.def * (1 + b.def)),
        spd: Math.round(d.stats.spd * (1 + b.spd)),
        crit: Math.round((d.stats.crit + b.crit) * 1000) / 1000,
      },
      forms: d.forms.map(f => f.id),
      perks,
      arts: true,
    };
  };
  return {
    party: run.party,
    heroes: Object.fromEntries(run.party.map(h => [h, setup(h)])),
    scale: { hp: (FOES.hp + FOES.hpStep * n) * soft, atk: (FOES.atk + FOES.atkStep * n) * soft, def: 1, spd: 1 },
  };
}
export const gauntletSeed = (run: GauntletRun) => fnvStep(fnvStep(run.seed, run.fight), 0x51) & 0x7fffffff;

/** A rest and two pieces nobody wears yet. */
function offerFor(run: GauntletRun): string[] {
  const free = ITEM_IDS.filter(id => !run.gear.includes(id) && !(run.party.length === 1 && ITEMS[id].perk === 'link'));
  return [...roll(run, run.fight, 7).shuffle(free).slice(0, 2), REST];
}
export interface Fought {
  won: boolean;
  /** fights won in this run so far */ cleared: number;
  best: boolean;
}
/** Books a finished fight: a win moves the run on, a defeat ends it. */
export function settleFight(g: Gauntlet, end: BattleState): { gauntlet: Gauntlet; fought: Fought } {
  const run = g.run!,
    won = end.outcome === 'won',
    cleared = won ? run.fight : run.fight - 1,
    size = run.party.length - 1,
    best = won && cleared > g.best[size];
  const bests: Gauntlet['best'] = [...g.best];
  if (best) bests[size] = cleared;
  if (!won) return { gauntlet: { best: bests, run: null }, fought: { won, cleared, best } };
  const rested = run.fight % BOSS_EVERY === 0,
    hp = Object.fromEntries(
      end.actors.filter(a => a.side === 'hero').map(a => [a.defId, rested ? 1 : a.ko ? RISE : Math.max(0.01, a.hp / a.maxHp)]),
    ),
    next: GauntletRun = { ...run, fight: run.fight + 1, hp, offer: null };
  next.offer = offerFor(next);
  return { gauntlet: { best: bests, run: next }, fought: { won, cleared, best } };
}
export function takeOffer(run: GauntletRun, id: string): GauntletRun {
  if (!run.offer?.includes(id)) return run;
  if (id !== REST) return { ...run, gear: [...run.gear, id], offer: null };
  return { ...run, offer: null, hp: Object.fromEntries(Object.entries(run.hp).map(([h, v]) => [h, Math.min(1, v + REST_HEAL)])) };
}
const whole = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
const known = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v)].filter((x): x is string => typeof x === 'string' && Object.hasOwn(ITEMS, x)) : [];
export function sanitiseGauntlet(raw: unknown): Gauntlet {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Gauntlet, unknown>>,
    best = Array.isArray(o.best) ? o.best : [],
    r = (o.run && typeof o.run === 'object' ? o.run : null) as Partial<Record<keyof GauntletRun, unknown>> | null;
  const out: Gauntlet = { best: [whole(best[0]), whole(best[1]), whole(best[2])], run: null };
  if (!r || !Array.isArray(r.party) || !whole(r.fight)) return out;
  const party = normalizeParty(r.party),
    hp = (r.hp && typeof r.hp === 'object' ? r.hp : {}) as Record<string, unknown>,
    share = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0.01, v)) : 1);
  out.run = {
    seed: whole(r.seed),
    party,
    fight: whole(r.fight),
    hp: Object.fromEntries(party.map(h => [h, share(hp[h])])),
    gear: known(r.gear),
    offer: Array.isArray(r.offer) ? [...known(r.offer), REST] : null,
  };
  return out;
}
