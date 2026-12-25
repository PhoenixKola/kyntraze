/** B59 Academy: six lessons defined as scripted legal setups plus goals that read the real match state. A goal is never ticked by pressing Next: it is a predicate over the live match and the actions the learner actually performed. Pure data and functions; the Academy screen only draws them. */

import { RELICS } from '../content/relics';
import { traitStates, grantRelic, copies, fielded, newMatch, RULES, type Match } from './match';
import { rowOf } from './hex';
import { newTournament, type Tournament } from './tournament';
import type { LessonId } from './progress';

export type UiPhase = 'prep' | 'locked' | 'combat' | 'result' | 'out' | 'watch' | 'replay' | 'over';
export interface Snap {
  m: Match;
  phase: UiPhase;
  sel: number | null;
  did: ReadonlySet<string>;
  scouting: number | null;
  won: boolean | null;
  round: number;
}
/** facts the lesson remembers between renders (set by the coach from real transitions) */
export interface LessonCtx {
  sig: string;
  readyAether: number;
  equipped: boolean;
  selectedAfterEquip: boolean;
  fought: number;
  sigChanged: boolean;
  rewardTaken: boolean;
}
export const freshCtx = (): LessonCtx => ({
  sig: '',
  readyAether: -1,
  equipped: false,
  selectedAfterEquip: false,
  fought: 0,
  sigChanged: false,
  rewardTaken: false,
});
export interface Goal {
  id: string;
  text: string;
  detail: string;
  focus: string;
  done: (s: Snap, c: LessonCtx) => boolean;
}
export interface LessonDef {
  id: LessonId;
  no: number;
  title: string;
  blurb: string;
  minutes: number;
  kind: 'match' | 'tournament' | 'fixture';
  intro: string;
  goals: Goal[];
}

/** put an exact set of offers into a seat's shop, moving copies between the pool and the shop so conservation still holds */
function stockShop(m: Match, seat: number, defs: string[]): void {
  const s = m.seats[seat];
  for (const o of s.shop) if (o) m.pool[o]++;
  s.shop = Array(RULES.shop).fill(null);
  defs.slice(0, RULES.shop).forEach((d, i) => {
    if (m.pool[d] > 0) {
      m.pool[d]--;
      s.shop[i] = d;
    }
  });
}
/** a rank 1 copy drawn from the pool straight onto the bench */
function grantPiece(m: Match, seat: number, def: string): number | null {
  const s = m.seats[seat],
    b = s.bench.indexOf(null);
  if (b < 0 || m.pool[def] < copies(1)) return null;
  m.pool[def] -= 1;
  const uid = m.nextUid++;
  s.pieces[uid] = { uid, def, rank: 1, gear: [] };
  s.bench[b] = uid;
  return uid;
}
const cellOf = (m: Match, def: string) => {
  const s = m.seats[0],
    u = Object.values(s.pieces).find(p => p.def === def);
  if (!u) return -1;
  const c = Object.entries(s.board).find(([, x]) => x === u.uid);
  return c ? Number(c[0]) : -1;
};
const sigOf = (m: Match) =>
  Object.entries(m.seats[0].board)
    .map(([c, u]) => `${c}:${m.seats[0].pieces[u].def}`)
    .sort()
    .join('|');
export const formationSig = sigOf;
const ownedCount = (m: Match) => Object.keys(m.seats[0].pieces).length;
const fought = (s: Snap) => s.did.has('round') || s.phase === 'result' || s.m.history.length > 0;

export const LESSONS: LessonDef[] = [
  {
    id: 'recruit',
    no: 1,
    title: 'Recruit',
    blurb: 'Buy a unit, put it on the board and fight.',
    minutes: 3,
    kind: 'match',
    intro: 'Every round you spend Aether in the shop below, then place units on your half of the board.',
    goals: [
      {
        id: 'buy',
        text: 'Buy a unit from the shop',
        detail: 'Each offer shows its cost, role and ability. You have 10 Aether, enough for one or two cheap units.',
        focus: 'shop',
        done: s => s.did.has('buy') && ownedCount(s.m) > 0,
      },
      {
        id: 'inspect',
        text: 'Select your unit to read it',
        detail: 'The panel on the left shows its role, cost and ability once you select it.',
        focus: 'bench',
        done: s => s.did.has('select') && ownedCount(s.m) > 0,
      },
      {
        id: 'field',
        text: 'Move it from the bench onto the board',
        detail: 'Select the unit, then a cell on your half (the glowing near side), or drag it. Only fielded units fight.',
        focus: 'cells',
        done: s => fielded(s.m.seats[0]) >= 1,
      },
      {
        id: 'fight',
        text: 'Press READY and watch the fight',
        detail: 'Units fight on their own: nothing to cast. When it ends, read the result.',
        focus: 'ready',
        done: s => fought(s),
      },
    ],
  },
  {
    id: 'formation',
    no: 2,
    title: 'Formation',
    blurb: 'Front line, back line and why placement matters.',
    minutes: 4,
    kind: 'match',
    intro: 'Your three units are already on the bench. Wardens and Vanguards hold the front; ranged units stay behind them.',
    goals: [
      {
        id: 'front',
        text: 'Put Aegis Warden in your front row',
        detail: 'The front row is the one nearest the enemy (the top row of your half). Tanks there absorb the first hits.',
        focus: 'cells',
        done: s => cellOf(s.m, 'aegis') >= 0 && rowOf(cellOf(s.m, 'aegis')) === 4,
      },
      {
        id: 'back',
        text: 'Put Sky Lancer in your back row',
        detail: 'Ranged units attack from distance, so the bottom rows keep them safe behind the tank.',
        focus: 'cells',
        done: s => cellOf(s.m, 'lancer') >= 6 * 7,
      },
      {
        id: 'inspect',
        text: 'Select a unit to see its range',
        detail: 'Selecting a unit shows its stats; the board highlights the legal cells you can move it to.',
        focus: 'bench',
        done: s => s.did.has('select'),
      },
      {
        id: 'fight',
        text: 'Fight round one',
        detail: 'Watch how the front line and the back line behave.',
        focus: 'ready',
        done: s => fought(s),
      },
      {
        id: 'rematch',
        text: 'Rearrange your units and fight again',
        detail: 'Swap two units, then press READY again. A different arrangement can change the result.',
        focus: 'cells',
        done: (s, c) => s.m.history.length >= 2 && c.sigChanged,
      },
    ],
  },
  {
    id: 'economy',
    no: 3,
    title: 'Economy',
    blurb: 'Aether, interest, rerolls, XP and combining copies.',
    minutes: 4,
    kind: 'match',
    intro: 'You earn Aether every round, plus 1 interest per 10 you bank (up to 3). Three copies of a unit combine into a stronger rank.',
    goals: [
      {
        id: 'combine',
        text: 'Buy Breaker Sentinel to combine three copies',
        detail: 'You already hold two. The third copy merges them into a rank 2 unit with far better stats.',
        focus: 'shop',
        done: s => Object.values(s.m.seats[0].pieces).some(p => p.rank >= 2),
      },
      {
        id: 'xp',
        text: 'Train once',
        detail: 'Training costs Aether and gives XP. Higher levels let you field more units and improve shop odds.',
        focus: 'train',
        done: s => s.did.has('xp'),
      },
      {
        id: 'reroll',
        text: 'Reroll the shop once',
        detail: 'A reroll costs 2 Aether and replaces all five offers. Do it when nothing helps, not by habit.',
        focus: 'reroll',
        done: s => s.did.has('reroll'),
      },
      {
        id: 'lock',
        text: 'Lock the shop',
        detail: 'Locking keeps these offers for next round, useful when you cannot afford a unit you want yet.',
        focus: 'lock',
        done: s => s.did.has('lock'),
      },
      {
        id: 'bank',
        text: 'Press READY while holding 10+ Aether',
        detail: 'Banked Aether earns interest: +1 per 10 held at the end of the round, up to +3.',
        focus: 'ready',
        done: (s, c) => s.did.has('ready') && c.readyAether >= 10,
      },
    ],
  },
  {
    id: 'traits',
    no: 4,
    title: 'Traits & relics',
    blurb: 'Wake a trait and equip a relic.',
    minutes: 4,
    kind: 'match',
    intro: 'Units share origins and roles. Fielding two of one kind wakes a trait, and relics add stats to a single unit.',
    goals: [
      {
        id: 'trait',
        text: 'Field two Ashen units to wake the Ashen trait',
        detail: 'Breaker Sentinel is on your bench. Buy Shardwalker or Shard Channeler (also Ashen) and field both. Watch the trait panel.',
        focus: 'shop',
        done: s => traitStates(s.m.seats[0]).some(t => t.id === 'Ashen' && t.tier >= 0),
      },
      {
        id: 'equip',
        text: 'Equip the relic on a unit',
        detail: 'Select the relic in the Items panel, then a unit, or drag it onto the unit. Relics can be returned later.',
        focus: 'items',
        done: (_, c) => c.equipped,
      },
      {
        id: 'compare',
        text: 'Select the geared unit and read its new stats',
        detail: 'The inspector shows the stats with the relic and the trait bonus included.',
        focus: 'bench',
        done: (_, c) => c.selectedAfterEquip,
      },
      {
        id: 'fight',
        text: 'Fight with your build',
        detail: 'Trait and relic bonuses apply to the whole fight.',
        focus: 'ready',
        done: s => fought(s),
      },
    ],
  },
  {
    id: 'awakening',
    no: 5,
    title: 'Awakening & bond',
    blurb: 'Watch a real hero awaken and fuse with its familiar.',
    minutes: 4,
    kind: 'fixture',
    intro:
      'Heroes grow through their forms as they fight; a matched familiar can fuse into the hero at full Bond. Rank and form are different things.',
    goals: [
      {
        id: 'pick',
        text: 'Choose a hero',
        detail: 'Each hero has a matched celestial familiar. The form ladder shows the real forms it can reach in a fight.',
        focus: 'heroes',
        done: s => s.did.has('hero'),
      },
      {
        id: 'awaken',
        text: 'Watch the hero awaken into a new form',
        detail:
          'Forms come from Resonance, earned by landing hits, casting and taking damage. Rank (stars) comes from combining copies and is separate.',
        focus: 'stage',
        done: s => s.did.has('awakened'),
      },
      {
        id: 'fuse',
        text: 'Watch the hero and familiar fuse',
        detail: 'Fusion needs the hero at its final form, both alive, and a full Bond meter. It lasts six seconds.',
        focus: 'stage',
        done: s => s.did.has('fused'),
      },
    ],
  },
  {
    id: 'loop',
    no: 6,
    title: 'The full round loop',
    blurb: 'Reward, scouting, Ready, results and standings in a real tournament.',
    minutes: 8,
    kind: 'tournament',
    intro:
      'This is a real eight-seat tournament against Initiate rivals. Follow the goals through the first rounds; the match continues as normal afterwards.',
    goals: [
      {
        id: 'reward',
        text: 'Win the neutral encounter and claim your reward',
        detail: 'Round 1 is a neutral fight. Winning gives a choice of relics; claim one next round.',
        focus: 'ready',
        done: (s, c) => c.rewardTaken || s.did.has('choose'),
      },
      {
        id: 'scout',
        text: 'Scout a rival',
        detail: 'Select a rival in the standings (right) to see their public board. Press Back to my board to return.',
        focus: 'standings',
        done: s => s.did.has('scout'),
      },
      {
        id: 'ready',
        text: 'Press READY for a normal round',
        detail: 'Rounds 2, 3 and 4 pair you with a rival conductor. All seats fight at the same time.',
        focus: 'ready',
        done: s => s.m.history.length >= 2,
      },
      {
        id: 'board',
        text: 'Open ALL FIGHTS and read the other results',
        detail: 'After a fight, ALL FIGHTS lists every pairing in the round and lets you watch any of them.',
        focus: 'result',
        done: s => s.did.has('board'),
      },
      {
        id: 'doctrine',
        text: 'Reach round 4 and choose a doctrine',
        detail: 'After round 3 you pick one of three permanent doctrines. Read all three before choosing.',
        focus: 'choice',
        done: s => s.m.seats[0].doctrines.length > 0,
      },
    ],
  },
];
export const LESSON = Object.fromEntries(LESSONS.map(l => [l.id, l])) as Record<LessonId, LessonDef>;

/** the scripted, legal starting state of a lesson match (seed fixed so it is the same for everyone) */
export function lessonMatch(id: LessonId, seed = 4242): Match {
  const m = newMatch(seed, 2),
    s = m.seats[0];
  if (id === 'recruit') stockShop(m, 0, ['aegis', 'lancer', 'cantor', 'bruiser', 'flanker']);
  if (id === 'formation') {
    s.level = 4;
    for (const d of ['aegis', 'lancer', 'cantor']) grantPiece(m, 0, d);
    stockShop(m, 0, ['bruiser', 'flanker', 'channeler', 'pursuer', 'choir_line']);
  }
  if (id === 'economy') {
    s.aether = 32;
    grantPiece(m, 0, 'bruiser');
    grantPiece(m, 0, 'bruiser');
    stockShop(m, 0, ['bruiser', 'aegis', 'cantor', 'lancer', 'flanker']);
  }
  if (id === 'traits') {
    s.level = 4;
    s.aether = 14;
    grantPiece(m, 0, 'bruiser');
    stockShop(m, 0, ['pursuer', 'channeler', 'aegis', 'lancer', 'cantor']);
    const r = RELICS.find(x => x.rule === undefined) ?? RELICS[0];
    grantRelic(m, s, r.id);
  }
  return m;
}
export const lessonTournament = (seed = 777): Tournament => newTournament(seed, 'initiate');
