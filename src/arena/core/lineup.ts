/** Builds legal rosters for a match: unique hero per team, original bot aliases, club names. */
import { HERO_IDS, MODE_SIZE, type Difficulty, type HeroId, type MatchCfg, type ModeId, type SeatCfg } from './types';
import { Rng } from './rng';
import type { SpecialRule } from './special';
export const ALIASES = [
  'Rook',
  'Vale',
  'Ember',
  'Sable',
  'Kite',
  'Onyx',
  'Wren',
  'Juno',
  'Flint',
  'Nyx',
  'Lark',
  'Quill',
  'Brisk',
  'Cinder',
  'Dusk',
  'Halo',
  'Ivy',
  'Jade',
  'Knox',
  'Lumen',
];
export interface LineupOpts {
  mode: ModeId;
  hero: HeroId;
  mate?: HeroId | null;
  mate2?: HeroId | null;
  p2?: HeroId | null;
  difficulty: Difficulty;
  seed: number;
  clubName: string;
  foeClub?: string;
  foes?: HeroId[];
  arena: string;
  duration: number;
  goalLimit: number;
  cup?: boolean;
  practice?: boolean;
  fixture?: boolean;
  humanName?: string;
  p2Name?: string;
  edge?: number;
  rule?: SpecialRule;
}
const others = (taken: HeroId[], rng: Rng) => (rng.int(100) >= 0 ? HERO_IDS.filter(h => !taken.includes(h)) : []);
export function buildLineup(o: LineupOpts): MatchCfg {
  const n = MODE_SIZE[o.mode],
    rng = new Rng(o.seed ^ 0x9e3779b1),
    seats: SeatCfg[] = [];
  const mine: HeroId[] = [o.hero];
  const want = [o.p2 ?? null, o.mate ?? null, o.mate2 ?? null];
  for (const w of want) {
    if (mine.length >= n) break;
    if (w && !mine.includes(w)) mine.push(w);
  }
  while (mine.length < n) mine.push(rng.pick(others(mine, rng)));
  const foes: HeroId[] = [];
  for (const h of o.foes ?? []) if (foes.length < n && !foes.includes(h)) foes.push(h);
  while (foes.length < n) foes.push(rng.pick(others(foes, rng)));
  const pool = rng.shuffle(ALIASES);
  let ai = 0;
  mine.forEach((h, i) => {
    const human = i === 0 || (i === 1 && !!o.p2);
    seats.push({
      team: 0,
      hero: h,
      human,
      name: i === 0 ? (o.humanName ?? 'You') : human ? (o.p2Name ?? 'P2') : pool[ai++ % pool.length],
      bot: human ? undefined : o.difficulty,
    });
  });
  foes.forEach(h => seats.push({ team: 1, hero: h, human: false, name: pool[ai++ % pool.length], bot: o.difficulty }));
  return {
    mode: o.mode,
    seats,
    seed: o.seed,
    duration: o.duration,
    overtime: 120,
    goalLimit: o.goalLimit,
    cup: !!o.cup,
    practice: !!o.practice,
    arena: o.arena,
    fixture: o.fixture,
    ...(o.rule ? { rule: o.rule } : null),
  };
}
