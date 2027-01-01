/** Glue between the Journal and the battle engine: new journeys, encounters, battle set-up and the result that flows back (xp, coins, bond, binding, flags). Pure. */
import type { Creature, ZoneId } from './types';
import { SPECIES_BY_ID, STARTERS, SPECIES } from '../content/species';
import { ZONE_BY_ID, ZONE_INFO, canBeRare, wildTable } from '../content/campaign';
import { QUESTS, MILESTONES, SECRETS } from '../content/quests';
import { OPPONENTS, opponentCreature, type Opponent } from '../content/opponents';
import { asBoss, defaultRules, fighterFromCreature, newBattle, type BattleState, type Fighter, type Rules } from './battle';
import { BOSS } from '../content/bosses';
import {
  addBond,
  bondTier,
  addCharm,
  addGift,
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
  type Roster,
} from './progress';
import type { Rng } from './rng';
import { HUNT_BY_ID } from '../content/hunts';
import { finishHunt } from './hunt';
import { CHARMS, traitOf } from '../content/perks';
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
export function wildCreature(j: Journal, zone: ZoneId, rng: Rng, rare = RARE_CHANCE): Creature | null {
  const w = pickWild(zone, rng);
  if (!w) return null;
  const c = makeCreatureTemp(w.species, w.level, zone);
  if (rng.next() < rare) c.rare = true;
  j.seen[w.species] = 1;
  return c;
}
/** Two strays from other open realms, as strong as what lives here. */
export function denCreatures(j: Journal, zone: ZoneId, rng: Rng): Creature[] {
  const from = ZONE_INFO.filter(z => z.id !== zone && zoneOpen(j, z.id).open && wildTable(z.id).length),
    [lo, hi] = ZONE_BY_ID[zone].levels;
  return [0, 1].map(() => {
    const t = wildTable(rng.pick(from).id),
      c = makeCreatureTemp(rng.pick(t).species, lo + 1 + rng.int(hi - lo + 1), zone);
    if (rng.next() < RARE_CHANCE * 3) c.rare = true;
    return c;
  });
}
const makeCreatureTemp = (species: string, level: number, zone: ZoneId): Creature => {
  const j = newJournal('x');
  const c = makeCreature(j, species, level, zone);
  c.uid = 'wild';
  return c;
};

function playerSide(j: Journal) {
  const fighters: Fighter[] = j.team.map(c => fighterFromCreature(c, { bond: bondTier(c.bond) }));
  return { name: j.keeper.name, fighters, items: { ...j.items }, kind: 'player' as const, skill: 0 };
}
/** Whoever is surprised stands on half its stance; the other side has more energy. */
function surprise(caught: Fighter[], ready: Fighter[], hard: boolean) {
  for (const f of caught) f.poise = Math.max(1, Math.floor(f.poiseMax * (hard ? 0.25 : 0.5)));
  for (const f of ready) f.energy = Math.min(100, f.energy + 20);
}
export interface WildOpt {
  /** who came from behind */ jump?: 0 | 1;
  /** the team has a creature that cracks stone: an ambush goes deeper */ breaker?: boolean;
  /** a named hunt */ hunt?: string;
}
/** One wild creature, or two that walk together. */
export function wildBattle(j: Journal, foes: Creature | Creature[], seed: number, o: WildOpt = {}): BattleState {
  const pack = Array.isArray(foes) ? foes : [foes],
    sp = SPECIES_BY_ID[pack[0].species];
  const rules: Rules = defaultRules({
    wild: true,
    canBind: true,
    canFlee: true,
    rarity: sp.rarity,
    storageFull: j.team.length >= 4 && j.storage.length >= 60,
    itemLimit: 99,
    size: 2,
    timing: j.options.timing,
    ...(o.jump === undefined ? {} : { jump: o.jump }),
  });
  const mine = playerSide(j),
    wild = pack.map(c => (o.hunt ? asBoss(fighterFromCreature(c), true, o.hunt) : fighterFromCreature(c)));
  if (o.jump === 0) surprise(wild, mine.fighters, !!o.breaker);
  else if (o.jump === 1) surprise(mine.fighters.filter(f => !f.fainted).slice(0, 2), wild, false);
  return newBattle(
    mine,
    { name: o.hunt ? pack[0].nick : sp.name, fighters: wild, items: {}, kind: 'wild', skill: o.hunt ? 2 : 0 },
    rules,
    seed,
  );
}
/** An opponent's creatures. In the great fights the boss stands in front, with its rules, and an escort fights beside it. */
export function foeTeam(o: Opponent, starter: string): Fighter[] {
  const team = o.team.map((_, i) => fighterFromCreature(opponentCreature(o, i, starter)));
  if (o.kind !== 'guardian' && o.kind !== 'trial') return team;
  const n = team.map(f => !!BOSS[f.species]).lastIndexOf(true);
  return n < 0 ? team : [asBoss(team[n], team.length === 1), ...team.filter((_, i) => i !== n)];
}
export function trainerBattle(j: Journal, o: Opponent, seed: number): BattleState {
  const fighters = foeTeam(o, chosenStarter(j));
  return newBattle(
    playerSide(j),
    { name: o.name, fighters, items: o.skill >= 2 ? { tonic: 1 } : {}, kind: 'trainer', skill: o.skill },
    defaultRules({ itemLimit: 99, size: 2, timing: j.options.timing }),
    seed,
  );
}
/** what a guardian leaves behind when it falls for the first time */
export const GUARDIAN_CHARM: Record<string, string> = {
  guardian_canopy: 'ch_seedling',
  guardian_ashen: 'ch_ember',
  guardian_basin: 'ch_shell',
  guardian_spire: 'ch_feather',
  guardian_quarry: 'ch_hammer',
  guardian_rift: 'ch_crown',
  heart_avatar: 'ch_hunger',
  heart_seraph: 'ch_guard',
};
export const xpYield = (species: string, level: number, trainer: boolean) => {
  const b = SPECIES_BY_ID[species].base;
  return Math.floor(((b.hp + b.pow + b.grd + b.spi + b.spd) / 8 + level * 5) * (trainer ? 1.15 : 1));
};

export interface Outcome {
  won: boolean;
  fled: boolean;
  bound?: Creature;
  boundWhere?: Roster;
  coins: number;
  xp: number;
  growth: GrowthEvent[];
  flags: string[];
  newMilestones: string[];
  blackout: boolean;
  /** neither side could finish it: nothing is lost */ draw?: boolean;
  /** creatures that stayed in reserve and earned a smaller share */ rested?: string[];
  /** a charm that came with the win */ charm?: string;
  levels: Record<string, number>;
}
/** Folds a finished battle back into the journal. `seal` selects the affinity or item used for binding, `foe` the wild creature definition. */
export function applyBattle(
  j: Journal,
  state: BattleState,
  ctx: { zone: ZoneId; opponent?: Opponent; wildFoe?: Creature; pack?: Creature[]; hunt?: string },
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
    if (r.winner === 'draw') out.draw = true;
    else {
      const lost = Math.floor(j.coins * 0.1);
      j.coins -= lost;
      out.coins = -lost;
    }
    j.zone = 'haven';
    return out;
  }
  j.records.wins++;
  const foes = foe.fighters;
  let xp = 0;
  for (const f of foes) xp += xpYield(f.species, f.level, trainer);
  const taken = r.reason === 'bound' ? (ctx.pack?.[r.idx ?? 0] ?? ctx.wildFoe) : undefined;
  if (taken) {
    const c = { ...taken, uid: nextUid(j), trait: traitOf(taken).id, hp: Math.max(1, foes[r.idx ?? 0].hp), bond: 5, caught: ctx.zone };
    out.bound = c;
    out.boundWhere = addToRoster(j, c);
    j.records.binds++;
    if (!hasFlag(j, 'first_bind')) {
      setFlag(j, 'first_bind');
      out.flags.push('first_bind');
    }
    xp = Math.floor(xp * 0.5);
  }
  const fought = new Set(me.fighters.filter(f => f.fought).map(f => f.uid));
  out.rested = j.team.filter(c => c.hp > 0 && !fought.has(c.uid)).map(c => c.uid);
  out.xp = xp;
  for (const c of j.team) {
    if (c.hp <= 0) continue;
    const share = fought.has(c.uid) ? 1 : RESERVE_SHARE;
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
    const charm = GUARDIAN_CHARM[o.id];
    if (charm && !j.beaten.includes(o.id)) {
      addCharm(j, charm);
      out.charm = charm;
    }
    if (!j.beaten.includes(o.id)) j.beaten.push(o.id);
    setFlag(j, o.sets);
    out.flags.push(o.sets);
    if (o.kind === 'trial') {
      const echo = makeCreature(j, o.team[0].species, o.team[0].level, 'trial', 20);
      const where = addGift(j, echo);
      out.bound = echo;
      out.boundWhere = where;
      setFlag(j, 'first_echo');
      out.flags.push('first_echo');
    }
  } else if (ctx.hunt) {
    const got = finishHunt(j, HUNT_BY_ID[ctx.hunt]);
    out.coins = got.coins;
    if (got.charm) out.charm = got.charm;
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
  j.flags.pair_lesson = 1;
  j.tower = { best: Math.max(TOWER_ALL.best, j.tower.best), run: j.tower.run, paid: [...new Set([...TOWER_ALL.paid, ...j.tower.paid])] };
  for (const s of SPECIES) if (canBeRare(s.id)) j.rares[s.id] = 1;
  for (const c of CHARMS) j.charms[c.id] = Math.max(3, j.charms[c.id] ?? 0);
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
