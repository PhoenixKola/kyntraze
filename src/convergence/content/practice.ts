import { cellId } from '../core/hex';

/** a unit placed on the practice board */
export interface Placed {
  uid: number;
  def: string;
  rank: 1 | 2 | 3;
  side: 0 | 1;
  cell: number;
  relic?: string;
}

export const SAMPLE: Placed[] = [
  { uid: 1, def: 'aegis', rank: 1, side: 0, cell: cellId(3, 4) },
  { uid: 2, def: 'kai', rank: 1, side: 0, cell: cellId(2, 5) },
  { uid: 3, def: 'sora', rank: 1, side: 0, cell: cellId(4, 7) },
  { uid: 4, def: 'cantor', rank: 1, side: 0, cell: cellId(3, 7) },
  { uid: 101, def: 'ren', rank: 1, side: 1, cell: cellId(3, 3) },
  { uid: 102, def: 'scribe', rank: 1, side: 1, cell: cellId(2, 1) },
  { uid: 103, def: 'lancer', rank: 1, side: 1, cell: cellId(4, 0) },
  { uid: 104, def: 'vex', rank: 1, side: 1, cell: cellId(5, 2) },
];
const mk = (near: string[], far: string[]): Placed[] => [
  ...near.map((d, i) => ({
    uid: i + 1,
    def: d,
    rank: 1 as const,
    side: 0 as const,
    cell: [cellId(3, 4), cellId(2, 5), cellId(4, 5), cellId(3, 7), cellId(1, 6), cellId(5, 6), cellId(0, 5), cellId(6, 5)][i],
  })),
  ...far.map((d, i) => ({
    uid: 101 + i,
    def: d,
    rank: 1 as const,
    side: 1 as const,
    cell: [cellId(3, 3), cellId(2, 2), cellId(4, 2), cellId(3, 0), cellId(1, 1), cellId(5, 1), cellId(0, 2), cellId(6, 2)][i],
  })),
];

export const LINEUPS: { id: string; testId: string; name: string; make: () => Placed[]; note?: string }[] = [
  { id: 'sample', testId: 'cv-pr-sample', name: 'Four each', make: () => SAMPLE },
  {
    id: 'mirror',
    testId: 'cv-pr-preset-mirror',
    name: 'Mirror match',
    make: () => mk(['aegis', 'kai', 'cantor'], ['aegis', 'kai', 'cantor']),
  },
  {
    id: 'wall',
    testId: 'cv-pr-preset-wall',
    name: 'Wall or back line',
    make: () => mk(['aegis', 'aegis', 'lancer', 'cantor'], ['sora', 'scribe', 'vex', 'ren']),
  },
  {
    id: 'astra',
    testId: 'cv-pr-preset-astra',
    name: 'Astra and Orvath',
    make: () => mk(['astra', 'leviathan', 'aegis'], ['bruiser', 'pursuer', 'cantor']),
  },
  {
    id: 'heroes',
    testId: 'cv-pr-preset-heroes',
    name: 'Hero duel',
    make: () => mk(['kai', 'ren', 'sora', 'vex'], ['kai', 'ren', 'sora', 'vex']),
  },
  {
    id: 'full',
    testId: 'cv-pr-stress',
    name: 'Eight each',
    make: () =>
      mk(
        ['aegis', 'kai', 'ren', 'sora', 'wyrmling', 'kit', 'fledgling', 'cantor'],
        ['lancer', 'vex', 'astra', 'scribe', 'guardian', 'leviathan', 'bruiser', 'channeler'],
      ),
    note: 'Eight against eight, to see a full board.',
  },
];
