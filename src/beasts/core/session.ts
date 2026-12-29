/** Glue between the Journal and the battle engine: new journeys, encounters, battle set-up and the result that flows back (xp, coins, bond, binding, flags). Pure. */
import type { Creature, ZoneId } from './types';
import { SPECIES_BY_ID, STARTERS, SPECIES } from '../content/species';
import { canBeRare, wildTable } from '../content/campaign';
import { QUESTS, MILESTONES, SECRETS } from '../content/quests';
import { OPPONENTS, opponentCreature, type Opponent } from '../content/opponents';
import { defaultRules, fighterFromCreature, newBattle, type BattleState, type Fighter, type Rules } from './battle';
import {
  addBond,
  bondTier,
  addItem,
  addToRoster,
  chosenStarter,
  evolutionReady,
  gainXp,
  makeCreature,
  newJournal,
  nextUid,
  restoreTeam,
  type GrowthEvent,
  type Journal,
} from './progress';
import type { Rng } from './rng';
import { TOWER_ALL } from './tower';
import { RESERVE_SHARE, hpAt, maxHp } from './stats';

export const hasFlag = (j: Journal, f: string) => (j.flags[f] ?? 0) > 0;
export const setFlag = (j: Journal, f: string) => {
  j.flags[f] = 1;
};
export function startJourney(name: string, look: 0 | 1 | 2, starter: (typeof STARTERS)[number], seed: number): Journal {
  const j = newJournal(name, look, seed);
  const c = makeCreature(j, starter, 5, 'starter', 10);
  addToRoster(j, c);
  setFlag(j, 'starter_chosen');
  j.flags.chosen_starter_idx = STARTERS.indexOf(starter) + 1;
  return j;
}
function pickWild(zone: ZoneId, rng: Rng): { species: string; level: number } | null {
  const t = wildTable(zone);
  if (!t.length) return null;
  const total = t.reduce((a, e) => a + e.weight, 0);
  let r = rng.next() * total;
  for (const e of t) {
    r -= e.weight;
    if (r <= 0) return { species: e.species, level: e.lmin + rng.int(e.lmax - e.lmin + 1) };
  }
  const e = t[0];
  return { species: e.species, level: e.lmin };
}
/** one wild creature in forty comes in its rare colour */
export const RARE_CHANCE = 1 / 40;
export function wildCreature(j: Journal, zone: ZoneId, rng: Rng): Creature | null {
  const w = pickWild(zone, rng);
  if (!w) return null;
  const c = makeCreatureTemp(w.species, w.level, zone);
  if (rng.next() < RARE_CHANCE) c.rare = true;
  j.seen[w.species] = 1;
  return c;
}
const makeCreatureTemp = (species: string, level: number, zone: ZoneId): Creature => {
  const j = newJournal('x');
  const c = makeCreature(j, species, level, zone);
  c.uid = 'wild';
  return c;
};

function playerSide(j: Journal) {
  const fighters: Fighter[] = j.team.map(c => ({ ...fighterFromCreature(c), ...(bondTier(c.bond) >= 3 ? { loyal: 1 as const } : {}) }));
  return { name: j.keeper.name, fighters, items: { ...j.items }, kind: 'player' as const, skill: 0 };
}
export function wildBattle(j: Journal, foe: Creature, seed: number): BattleState {
  const sp = SPECIES_BY_ID[foe.species];
  const rules: Rules = defaultRules({
    wild: true,
    canBind: true,
    canFlee: true,
    rarity: sp.rarity,
    storageFull: j.team.length >= 4 && j.storage.length >= 60,
    itemLimit: 99,
  });
  const f = fighterFromCreature(foe);
  return newBattle(playerSide(j), { name: sp.name, fighters: [f], items: {}, kind: 'wild', skill: 0 }, rules, seed);
}
export function trainerBattle(j: Journal, o: Opponent, seed: number): BattleState {
  const fighters = o.team.map((_, i) => fighterFromCreature(opponentCreature(o, i, chosenStarter(j))));
  return newBattle(
    playerSide(j),
    { name: o.name, fighters, items: o.skill >= 2 ? { tonic: 1 } : {}, kind: 'trainer', skill: o.skill },
    defaultRules({ itemLimit: 99 }),
    seed,
  );
}
export const xpYield = (species: string, level: number, trainer: boolean) => {
  const b = SPECIES_BY_ID[species].base;
  return Math.floor(((b.hp + b.pow + b.grd + b.spi + b.spd) / 8 + level * 5) * (trainer ? 1.4 : 1));
};

export interface Outcome {
  won: boolean;
  fled: boolean;
  bound?: Creature;
  boundWhere?: 'team' | 'storage' | 'full';
  coins: number;
  xp: number;
  growth: GrowthEvent[];
  flags: string[];
  newMilestones: string[];
  blackout: boolean;
  levels: Record<string, number>;
}
/** Folds a finished battle back into the journal. `seal` selects the affinity or item used for binding, `foe` the wild creature definition. */
export function applyBattle(
  j: Journal,
  state: BattleState,
  ctx: { zone: ZoneId; opponent?: Opponent; wildFoe?: Creature; turns?: number },
): Outcome {
  const out: Outcome = { won: false, fled: false, coins: 0, xp: 0, growth: [], flags: [], newMilestones: [], blackout: false, levels: {} };
  const me = state.sides[0],
    foe = state.sides[1];
  j.team.forEach((c, i) => {
    const f = me.fighters[i];
    if (f) {
      c.hp = Math.min(maxHp(c), Math.max(0, f.hp));
    }
  });
  j.items = { ...me.items };
  for (const k of Object.keys(j.items)) if (j.items[k] <= 0) delete j.items[k];
  j.records.battles++;
  j.records.turns += state.turn - 1;
  const r = state.result;
  if (!r) return out;
  if (r.reason === 'fled') {
    out.fled = true;
    return out;
  }
  out.won = r.winner === 0;
  const trainer = !!ctx.opponent;
  for (const c of j.team) if (c.hp <= 0) j.records.faints++;
  if (!out.won) {
    out.blackout = true;
    restoreTeam(j);
    const lost = Math.floor(j.coins * 0.1);
    j.coins -= lost;
    out.coins = -lost;
    j.zone = 'haven';
    return out;
  }
  j.records.wins++;
  const foes = foe.fighters;
  let xp = 0;
  for (const f of foes) xp += xpYield(f.species, f.level, trainer);
  if (r.reason === 'bound' && ctx.wildFoe) {
    const c = { ...ctx.wildFoe, uid: nextUid(j), hp: Math.max(1, foes[0].hp), bond: 5, caught: ctx.zone };
    out.bound = c;
    out.boundWhere = addToRoster(j, c);
    j.records.binds++;
    if (!hasFlag(j, 'first_bind')) {
      setFlag(j, 'first_bind');
      out.flags.push('first_bind');
    }
    xp = Math.floor(xp * 0.5);
  }
  const participants = new Set<string>();
  for (const f of me.fighters) if (f.hp > 0 || f.energy !== 60) participants.add(f.uid);
  out.xp = xp;
  for (const c of j.team) {
    if (c.hp <= 0) continue;
    const share = participants.has(c.uid) ? 1 : RESERVE_SHARE;
    const before = c.level;
    out.growth.push(...gainXp(c, xp * share, ctx.zone));
    addBond(c, trainer ? 2 : 1);
    out.levels[c.uid] = c.level - before;
  }
  if (ctx.opponent) {
    const o = ctx.opponent;
    out.coins = o.coins;
    j.coins += o.coins;
    if (o.item) addItem(j, o.item[0], o.item[1]);
    if (!j.beaten.includes(o.id)) j.beaten.push(o.id);
    setFlag(j, o.sets);
    out.flags.push(o.sets);
    if (o.kind === 'trial') {
      const echo = makeCreature(j, o.team[0].species, o.team[0].level, 'trial', 20);
      const where = addToRoster(j, echo);
      out.bound = echo;
      out.boundWhere = where;
      setFlag(j, 'first_echo');
      out.flags.push('first_echo');
    }
  } else {
    const c = Math.floor(8 + (ctx.wildFoe?.level ?? 5) * 3);
    j.coins += c;
    out.coins = c;
  }
  out.newMilestones.push(...refreshFlags(j));
  return out;
}
/** Recomputes derived flags (dex, bond, stage 3, evolution) and reports freshly earned milestones. */
export function refreshFlags(j: Journal): string[] {
  const all = [...j.team, ...j.storage];
  if (Object.keys(j.owned).length >= 20) setFlag(j, 'dex_20');
  if (all.some(c => c.bond >= 100)) setFlag(j, 'bond_max');
  if (all.some(c => SPECIES_BY_ID[c.species].stage === 3 && SPECIES_BY_ID[c.species].rarity !== 'legend')) setFlag(j, 'first_stage3');
  if (j.records.evolutions > 0) setFlag(j, 'first_evolution');
  const fresh: string[] = [];
  for (const m of MILESTONES)
    if (hasFlag(j, m.flag) && !j.milestones.includes(m.id)) {
      j.milestones.push(m.id);
      fresh.push(m.id);
    }
  for (const c of all)
    if (c.evoReady === false) {
      const to = evolutionReady(c, j.zone);
      if (to) c.evoReady = true;
    }
  return fresh;
}
export const chapterOf = (j: Journal): number =>
  hasFlag(j, 'beat_weaver')
    ? 5
    : hasFlag(j, 'seal_spire') && hasFlag(j, 'seal_basin')
      ? 4
      : hasFlag(j, 'seal_ashen')
        ? 3
        : hasFlag(j, 'seal_canopy')
          ? 2
          : 1;
export const zoneOpen = (j: Journal, zone: ZoneId): { open: boolean; why?: string } => {
  if (zone === 'haven' || zone === 'canopy') return { open: true };
  if (zone === 'ashen')
    return hasFlag(j, 'seal_canopy') ? { open: true } : { open: false, why: 'The Canopy Seal opens the road to the Ashen Reach.' };
  if (zone === 'basin')
    return hasFlag(j, 'seal_ashen') ? { open: true } : { open: false, why: 'The Ashen Seal opens the way to the Tidemirror Basin.' };
  if (zone === 'spire')
    return hasFlag(j, 'seal_basin') ? { open: true } : { open: false, why: 'The Tide Seal opens the stairs to the Stormspire.' };
  if (zone === 'quarry')
    return hasFlag(j, 'seal_spire') ? { open: true } : { open: false, why: 'The Storm Seal opens the road to the Gloam Quarry.' };
  if (zone === 'rift')
    return hasFlag(j, 'beat_titan') ? { open: true } : { open: false, why: 'The Obsidian Titan guards the path to the Umbral Rift.' };
  if (zone === 'heart')
    return ['seal_canopy', 'seal_ashen', 'seal_basin', 'seal_spire'].every(f => hasFlag(j, f)) && hasFlag(j, 'beat_weaver')
      ? { open: true }
      : { open: false, why: 'Four Realm Seals and the Rift’s blessing open the Heart of the Fold.' };
  return { open: true };
};
export const availableOpponent = (j: Journal, o: Opponent): { ok: boolean; why?: string } => {
  if (j.beaten.includes(o.id) && o.kind !== 'rematch' && o.kind !== 'duelist') return { ok: false, why: 'Already beaten.' };
  if (o.requires && !hasFlag(j, o.requires)) return { ok: false, why: 'Not yet.' };
  return { ok: true };
};
export const questState = (j: Journal, id: string): 'locked' | 'open' | 'done' => {
  const q = QUESTS.find(x => x.id === id);
  if (!q) return 'locked';
  if (j.quests[id] === 'done') return 'done';
  if (q.needs && !hasFlag(j, q.needs)) return 'locked';
  return 'open';
};
export const completionPct = (j: Journal): number => {
  const dex = Object.keys(j.owned).length / SPECIES.length,
    ms = j.milestones.length / MILESTONES.length,
    q = Object.values(j.quests).filter(v => v === 'done').length / QUESTS.length,
    sec = j.secrets.length / SECRETS.length,
    op = j.beaten.length / OPPONENTS.length;
  return Math.round(((dex + ms + q + sec + op) / 5) * 100);
};
/** ?unlock=all leaves nothing to earn: every quest, secret, opponent and milestone counts as done. */
function completeAll(j: Journal) {
  j.tower = { best: Math.max(TOWER_ALL.best, j.tower.best), run: j.tower.run, paid: [...new Set([...TOWER_ALL.paid, ...j.tower.paid])] };
  for (const s of SPECIES) if (canBeRare(s.id)) j.rares[s.id] = 1;
  for (const o of OPPONENTS) if (!j.beaten.includes(o.id)) j.beaten.push(o.id);
  for (const q of QUESTS) {
    j.quests[q.id] = 'done';
    setFlag(j, q.sets);
  }
  for (const s of SECRETS) if (!j.secrets.includes(s.id)) j.secrets.push(s.id);
  j.records.evolutions = Math.max(1, j.records.evolutions);
  for (const m of MILESTONES) setFlag(j, m.flag);
  refreshFlags(j);
}
/** An older ?unlock=all journal kept in its isolated store gains every species and opponent added to the registries since it was made (choices and teams it holds are kept). */
export function refreshFixture(j: Journal): Journal {
  if (!j.fixture) return j;
  for (const s of SPECIES)
    if (!j.owned[s.id]) {
      const legend = s.rarity === 'legend',
        c = makeCreature(j, s.id, legend ? 26 : 18, legend ? 'trial' : 'gift', legend ? 50 : 30);
      c.hp = maxHp(c);
      addToRoster(j, c);
    }
  completeAll(j);
  return j;
}
/** The ?unlock=all fixture: a fully populated, isolated journal to inspect every screen. Never written to the real save key. */
export function fixtureJournal(): Journal {
  const j = startJourney('Tester', 1, 'cinderling', 424242);
  j.fixture = true;
  j.team = [];
  j.storage = [];
  const pick = ['solcrest', 'tidemantle', 'canopy_king', 'stormsail'];
  pick.forEach((id, i) => {
    const c = makeCreature(j, id, 24 + i, 'gift', 60 + i * 10);
    c.hp = maxHp(c);
    addToRoster(j, c);
  });
  for (const s of SPECIES) {
    if (s.rarity === 'legend') continue;
    const c = makeCreature(j, s.id, 18, 'gift', 30);
    c.hp = hpAt(s.base.hp, 18);
    addToRoster(j, c);
  }
  for (const s of SPECIES)
    if (s.rarity === 'legend') {
      const c = makeCreature(j, s.id, 26, 'trial', 50);
      addToRoster(j, c);
    }
  j.items = { seal: 20, seal_great: 8, seal_aff: 4, tonic: 15, draught: 8, seed: 5, nectar: 8, salve: 6, berry: 12, lens: 1, charm: 1 };
  j.coins = 9999;
  j.zone = 'haven';
  completeAll(j);
  j.chapter = 5;
  return j;
}
