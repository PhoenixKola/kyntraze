/** Fracture Cup: six clubs, five fixtures, one table. Pure and seeded; CPU-versus-CPU fixtures are resolved by a strength model, the player's fixtures are real matches. */
import { CLUBS } from '../content/progression';
import { Rng } from './rng';
import { HERO_IDS, type Difficulty, type HeroId } from './types';

export interface CupClub {
  name: string;
  crest: number;
  heroes: HeroId[];
  strength: number;
}
export interface Row {
  club: number;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
  sow: number;
  sol: number;
}
export interface Fixture {
  round: number;
  home: number;
  away: number;
  hs: number;
  as: number;
  how: 'reg' | 'ot' | 'so' | 'draw';
  sw: number;
  played: boolean;
  real: boolean;
}
export interface Cup {
  v: 1;
  id: string;
  seed: number;
  difficulty: Difficulty;
  hero: HeroId;
  round: number;
  clubs: CupClub[];
  fixtures: Fixture[];
  done: boolean;
  startedAt: number;
}

export const CUP_ROUNDS = 5,
  CUP_DURATION = 180;
const STRENGTH: Record<Difficulty, number[]> = {
  initiate: [0.78, 0.86, 0.94, 1.0, 1.06],
  adept: [0.9, 1.0, 1.08, 1.16, 1.24],
  ascendant: [1.05, 1.15, 1.25, 1.36, 1.48],
};
const FOE_NAMES = CLUBS.map((c, i) => ({ ...c, i }));

/** Circle-method round robin for six teams: team 0 is the player. Returns five rounds of three pairings. */
export function schedule(): [number, number][][] {
  const ids = [0, 1, 2, 3, 4, 5],
    out: [number, number][][] = [];
  for (let r = 0; r < 5; r++) {
    const row: [number, number][] = [];
    for (let i = 0; i < 3; i++) {
      const a = ids[i],
        b = ids[5 - i];
      row.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    out.push(row);
    ids.splice(1, 0, ids.pop() as number);
  }
  return out;
}
export function newCup(opts: { seed: number; difficulty: Difficulty; hero: HeroId; clubName: string; crest: number }): Cup {
  const rng = new Rng(opts.seed ^ 0x51ed270b),
    pool = rng.shuffle(FOE_NAMES.filter(c => c.i !== opts.crest % FOE_NAMES.length)).slice(0, 5),
    st = STRENGTH[opts.difficulty];
  const clubs: CupClub[] = [{ name: opts.clubName, crest: opts.crest, heroes: [opts.hero], strength: 1 }];
  pool.forEach((c, i) => {
    const hs = rng.shuffle(HERO_IDS);
    clubs.push({ name: c.name, crest: c.i, heroes: hs, strength: st[i] });
  });
  const fixtures: Fixture[] = [];
  schedule().forEach((round, r) =>
    round.forEach(([home, away]) =>
      fixtures.push({ round: r, home, away, hs: 0, as: 0, how: 'reg', sw: -1, played: false, real: home === 0 || away === 0 }),
    ),
  );
  return {
    v: 1,
    id: `cup${opts.seed}`,
    seed: opts.seed >>> 0,
    difficulty: opts.difficulty,
    hero: opts.hero,
    round: 0,
    clubs,
    fixtures,
    done: false,
    startedAt: Date.now(),
  };
}
const poisson = (rng: Rng, lam: number) => {
  const L = Math.exp(-lam);
  let k = 0,
    p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > L && k < 12);
  return k - 1;
};
function simulateCpu(cup: Cup, f: Fixture): Fixture {
  const rng = new Rng(cup.seed * 31 + f.round * 17 + f.home * 5 + f.away),
    a = cup.clubs[f.home].strength,
    b = cup.clubs[f.away].strength;
  const hs = poisson(rng, 2.2 * Math.pow(a / b, 0.8)),
    as = poisson(rng, 2.2 * Math.pow(b / a, 0.8));
  if (hs !== as) return { ...f, hs, as, how: 'reg', sw: -1, played: true };
  return { ...f, hs, as, how: 'so', sw: rng.next() < a / (a + b) ? f.home : f.away, played: true };
}

/** Points: 3 for a win in play, 2 for a shoot-out win, 1 for a shoot-out loss (or a draw after sudden death), 0 for a loss. */
export function standings(cup: Cup): Row[] {
  const rows: Row[] = cup.clubs.map((_, club) => ({ club, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, sow: 0, sol: 0 }));
  for (const f of cup.fixtures) {
    if (!f.played) continue;
    const h = rows[f.home],
      a = rows[f.away];
    h.p++;
    a.p++;
    h.gf += f.hs;
    h.ga += f.as;
    a.gf += f.as;
    a.ga += f.hs;
    if (f.how === 'draw') {
      h.d++;
      a.d++;
      h.pts++;
      a.pts++;
      continue;
    }
    const winner = f.how === 'so' ? f.sw : f.hs > f.as ? f.home : f.away,
      loser = winner === f.home ? f.away : f.home;
    if (f.how === 'so') {
      rows[winner].pts += 2;
      rows[winner].sow++;
      rows[loser].pts += 1;
      rows[loser].sol++;
    } else rows[winner].pts += 3;
    rows[winner].w++;
    rows[loser].l++;
  }
  return rows.sort(
    (x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || cup.clubs[x.club].name.localeCompare(cup.clubs[y.club].name),
  );
}

export const playerFixture = (cup: Cup): Fixture | undefined => cup.fixtures.find(f => f.round === cup.round && f.real);
export const placement = (cup: Cup) => standings(cup).findIndex(r => r.club === 0) + 1;

/** Record the player's fixture result and resolve the other two matches of the round. */
export function recordRound(cup: Cup, r: { mine: number; theirs: number; winner: 0 | 1 | -1; overtime: boolean; shootout: boolean }): Cup {
  const next: Cup = JSON.parse(JSON.stringify(cup)) as Cup;
  next.fixtures = next.fixtures.map(f => {
    if (f.round !== next.round || f.played) return f;
    if (f.real) {
      const mineHome = f.home === 0,
        hs = mineHome ? r.mine : r.theirs,
        as = mineHome ? r.theirs : r.mine;
      const opp = f.home === 0 ? f.away : f.home;
      return {
        ...f,
        hs,
        as,
        played: true,
        how: r.shootout ? (r.winner < 0 ? 'draw' : 'so') : r.overtime ? 'ot' : 'reg',
        sw: r.shootout && r.winner >= 0 ? (r.winner === 0 ? 0 : opp) : -1,
      };
    }
    return simulateCpu(next, f);
  });
  next.round++;
  if (next.round >= CUP_ROUNDS) next.done = true;
  return next;
}
export function parseCup(x: unknown): Cup | null {
  if (!x || typeof x !== 'object') return null;
  const c = x as Partial<Cup>;
  if (
    c.v !== 1 ||
    !Array.isArray(c.clubs) ||
    c.clubs.length !== 6 ||
    !Array.isArray(c.fixtures) ||
    c.fixtures.length !== 15 ||
    typeof c.round !== 'number' ||
    c.round < 0 ||
    c.round > CUP_ROUNDS
  )
    return null;
  for (const k of c.clubs) if (!k || typeof k.name !== 'string' || typeof k.strength !== 'number' || !Array.isArray(k.heroes)) return null;
  for (const f of c.fixtures)
    if (
      !f ||
      typeof f.hs !== 'number' ||
      typeof f.as !== 'number' ||
      typeof f.home !== 'number' ||
      typeof f.away !== 'number' ||
      f.home > 5 ||
      f.away > 5 ||
      f.home < 0 ||
      f.away < 0
    )
      return null;
  if (!['initiate', 'adept', 'ascendant'].includes(c.difficulty as string) || !HERO_IDS.includes(c.hero as HeroId)) return null;
  return { ...(c as Cup), seed: (c.seed ?? 1) >>> 0, id: String(c.id ?? 'cup').slice(0, 24), done: !!c.done };
}
