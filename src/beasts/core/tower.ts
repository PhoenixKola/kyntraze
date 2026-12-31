/** The Echo Tower: floor after floor against stronger teams with one team, its health carried along. A climb is a copy of the team, so it never costs or trains the journey's own creatures. Pure. */
import { GUARDIANS } from '../content/guardians';
import { O, opponentCreature, type Opponent } from '../content/opponents';
import { SPECIES, SPECIES_BY_ID, STARTERS } from '../content/species';
import { asBoss, defaultRules, fighterFromCreature, newBattle, type BattleState } from './battle';
import { addItem, addToRoster, bondTier, chosenStarter, makeCreature, type Journal, type Roster } from './progress';
import { Rng, hash32 } from './rng';
import { maxHp } from './stats';
import type { Creature } from './types';

export interface Climb {
  floor: number;
  team: Creature[];
  items: Record<string, number>;
  level: number;
  seed: number;
}
export interface Tower {
  best: number;
  run: Climb | null;
  /** prize floors already paid once */ paid: number[];
}
export const PRIZE_EVERY = 5,
  /** part of the missing health that comes back between floors */ BREATH = 0.5;

export const isPrizeFloor = (floor: number) => floor % PRIZE_EVERY === 0;

export function startClimb(j: Journal): Climb {
  const team = j.team.map(c => ({ ...c, moves: [...c.moves], known: [...c.known], hp: maxHp(c) }));
  return {
    floor: 1,
    team,
    items: { tonic: 2, seed: 1 },
    level: Math.round(team.reduce((n, c) => n + c.level, 0) / team.length),
    seed: hash32(j.seed, j.records.battles, 'tower'),
  };
}
const HOSTS: [string, string, string][] = [
  ['Wren', 'wren', 'Tower climber'],
  ['Cole', 'cole', 'Tower climber'],
  ['Juno', 'juno', 'Tower climber'],
  ['Naru', 'naru', 'Tower climber'],
  ['Kes', 'kes', 'Tower climber'],
  ['Pell', 'pell', 'Tower climber'],
  ['Lyre', 'lyre', 'Tower climber'],
  ['Ima', 'ima', 'Tower climber'],
];
const ACES = [...GUARDIANS].sort((a, b) => sum(a.id) - sum(b.id));
function sum(id: string) {
  const b = SPECIES_BY_ID[id].base;
  return b.hp + b.pow + b.grd + b.spi + b.spd;
}
/** who stands on a floor: always the same for the same climb, so it can be shown before the battle */
export function floorFoe(run: Climb, floor = run.floor): Opponent {
  const rng = new Rng(hash32(run.seed, floor)),
    prize = isPrizeFloor(floor),
    size = Math.min(4, Math.max(1, run.team.length - 1) + (floor > 6 ? 1 : 0), floor < 4 ? 1 : floor < 8 ? 2 : floor < 13 ? 3 : 4),
    level = Math.max(3, Math.round(run.level - 4 + floor * 0.4)),
    grown = SPECIES.filter(s => {
      if (s.rarity === 'legend') return false;
      const from = s.from ? SPECIES_BY_ID[s.from].evo!.level : s.rarity === 'rare' ? 18 : 0,
        until = s.to && s.evo!.level;
      return (!from || level >= from) && (!until || level < until + 3);
    });
  const team: [string, number][] = [];
  while (team.length < size) {
    const s = rng.pick(grown);
    if (!team.some(([id]) => id === s.id)) team.push([s.id, level]);
  }
  const skill = floor < 4 ? 1 : floor < 9 ? 2 : 3;
  if (prize) {
    const ace = ACES[Math.min(ACES.length - 1, floor / PRIZE_EVERY - 1)];
    team[team.length - 1] = [ace.id, Math.max(3, level - 1)];
    return O(`tower_${floor}`, ace.name, 'Keeper of the floor', 'rift', 'guardian', team, skill, 0, '', ace.id, '', '');
  }
  const [name, portrait, title] = HOSTS[hash32(run.seed, floor, 'host') % HOSTS.length];
  return O(`tower_${floor}`, name, title, 'rift', 'duelist', team, skill, 0, '', portrait, '', '');
}
export function floorBattle(j: Journal, run: Climb, seed: number): BattleState {
  const o = floorFoe(run),
    foes = o.team.map((_, i) => fighterFromCreature(opponentCreature(o, i, chosenStarter(j))));
  if (o.kind === 'guardian') foes.unshift(asBoss(foes.pop()!, foes.length === 0));
  return newBattle(
    {
      name: j.keeper.name,
      fighters: run.team.map(c => fighterFromCreature(c, { bond: bondTier(c.bond) })),
      items: { ...run.items },
      kind: 'player',
      skill: 0,
    },
    {
      name: o.name,
      fighters: foes,
      items: {},
      kind: 'trainer',
      skill: o.skill,
    },
    defaultRules({ itemLimit: 99, size: 2, timing: j.options.timing }),
    seed,
  );
}
export interface Prize {
  coins: number;
  items: [string, number][];
  gift?: { creature: Creature; where: Roster };
}
const PRIZES: Record<number, [string, number][]> = {
  5: [['seal_great', 3]],
  10: [['berry', 5]],
  15: [
    ['draught', 4],
    ['seed', 2],
  ],
  20: [
    ['seal_great', 6],
    ['berry', 5],
  ],
};
/** what a prize floor pays the first time; later climbs still pay the coins */
export const prizeOf = (j: Journal, floor: number): { coins: number; items: [string, number][]; rare: boolean } => ({
  coins: floor * 20,
  items: j.tower.paid.includes(floor) ? [] : (PRIZES[floor] ?? [['seal_great', 2]]),
  rare: floor === 10 && !j.tower.paid.includes(floor),
});
/** one of the first partners you did not choose, in its rare colour */
const giftOf = (j: Journal) => STARTERS.find(s => s !== chosenStarter(j) && !j.rares[s]) ?? STARTERS.find(s => s !== chosenStarter(j))!;

export interface Climbed {
  won: boolean;
  floor: number;
  /** a new best */ best: boolean;
  prize: Prize | null;
}
/** Folds a finished floor back into the climb; a lost one ends it. */
export function settleFloor(j: Journal, state: BattleState): Climbed {
  const run = j.tower.run!,
    floor = run.floor,
    won = state.result?.winner === 0,
    out: Climbed = { won, floor, best: false, prize: null };
  j.records.battles++;
  j.records.turns += state.turn - 1;
  if (!won) {
    j.tower.run = null;
    return out;
  }
  j.records.wins++;
  if (floor > j.tower.best) {
    j.tower.best = floor;
    out.best = true;
  }
  const rest = isPrizeFloor(floor);
  run.items = { ...state.sides[0].items };
  run.team.forEach((c, i) => {
    const max = maxHp(c),
      hp = Math.max(0, state.sides[0].fighters[i].hp);
    c.hp = rest ? max : hp > 0 ? Math.min(max, Math.round(hp + (max - hp) * BREATH)) : 0;
  });
  if (rest) {
    const p = prizeOf(j, floor);
    j.coins += p.coins;
    for (const [id, n] of p.items) addItem(j, id, n);
    out.prize = { coins: p.coins, items: p.items };
    if (p.rare) {
      const creature: Creature = { ...makeCreature(j, giftOf(j), 10, 'gift', 20), rare: true };
      out.prize.gift = { creature, where: addToRoster(j, creature) };
    }
    if (!j.tower.paid.includes(floor)) j.tower.paid.push(floor);
    run.items.tonic = (run.items.tonic ?? 0) + 1;
    run.items.seed = Math.max(1, run.items.seed ?? 0);
  }
  run.floor++;
  return out;
}
/** floors that count as climbed when everything is unlocked */
export const TOWER_ALL: Tower = { best: 20, run: null, paid: [5, 10, 15, 20] };
