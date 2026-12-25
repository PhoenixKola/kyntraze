/** 'seam' (The Seam's Heart) and 'archive' (The Silent Archive) are Fracture Odyssey-only: never in ARENA_IDS, so no selector, challenge pool, story or save filter can reach them. */
export type ArenaId = 'gloam' | 'ashen' | 'aetherfall' | 'paradox' | 'seam' | 'archive';
export const ODYSSEY_ARENAS: readonly ArenaId[] = ['seam', 'archive'];
export const ARENA_IDS: ArenaId[] = ['gloam', 'ashen', 'aetherfall', 'paradox'];
/** The two original arenas (Classic and the original bosses); the realms are Fractured Realms content. */
export const CLASSIC_ARENAS: readonly ArenaId[] = ['gloam', 'ashen'];
export const REALM_ARENAS: readonly ArenaId[] = ['aetherfall', 'paradox'];
export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Footprint rect (ground plane, world px) of every solid prop; the art manifests must match these numbers (tested). */
export const PROP_FOOTPRINTS = {
  generator: { w: 125, h: 55 },
  'freight-pod': { w: 90, h: 180 },
  'console-bank': { w: 155, h: 64 },
  'reactor-block': { w: 165, h: 70 },
  'vent-stack': { w: 145, h: 48 },
  'crate-stack': { w: 120, h: 80 },
  pylon: { w: 60, h: 44 },
  'fallen-column': { w: 170, h: 56 },
  'broken-statue': { w: 80, h: 70 },
  sarcophagus: { w: 130, h: 60 },
  monolith: { w: 70, h: 110 },
  brazier: { w: 50, h: 50 },
  // B22 Aetherfall Citadel
  'sky-pillar': { w: 70, h: 60 },
  'broken-standard': { w: 50, h: 44 },
  'celestial-plinth': { w: 130, h: 70 },
  'fallen-arch': { w: 180, h: 56 },
  'gilded-brazier': { w: 50, h: 50 },
  'hanging-mass': { w: 120, h: 80 },
  // B22 The Paradox Expanse
  'mirror-shard': { w: 60, h: 100 },
  'folded-monolith': { w: 80, h: 100 },
  'prism-cluster': { w: 110, h: 70 },
  'inverted-spire': { w: 70, h: 90 },
  'echo-obelisk': { w: 56, h: 110 },
  'rift-plinth': { w: 130, h: 60 },
  // B55 Odyssey: The Seam's Heart
  'seam-arch': { w: 170, h: 56 },
  'convergence-pylon': { w: 60, h: 44 },
  'star-obelisk': { w: 70, h: 110 },
  'fallen-plinth': { w: 130, h: 60 },
  'shard-cluster': { w: 80, h: 70 },
  'seam-brazier': { w: 50, h: 50 },
  // B55 Odyssey: The Silent Archive
  'crystal-shelf': { w: 150, h: 56 },
  'star-ring': { w: 80, h: 80 },
  'reading-desk': { w: 130, h: 60 },
  'toppled-shelf': { w: 170, h: 56 },
  'cold-lantern': { w: 50, h: 50 },
  'book-pedestal': { w: 60, h: 60 },
} as const;
export type SolidProp = keyof typeof PROP_FOOTPRINTS;
/** x,y = top-left of the footprint rect. */
export interface Placement {
  prop: SolidProp;
  x: number;
  y: number;
}
export interface DecorPlacement {
  prop: string;
  x: number;
  y: number;
  rot?: 0 | 90 | 180 | 270;
  flip?: boolean;
}

export interface ArenaHazardDef {
  id: 'lane-surge' | 'pylon-pulse' | 'shatterfall' | 'reality-fold';
  name: string;
  startAt: number;
  intervalStart: number;
  intervalEnd: number;
  intervalEndAt: number;
  warn: number;
  active: number;
  damage: number;
  /** lane-surge: rect centres/sizes cycled in order. pylon-pulse: circle radius around each pylon's footprint (ground point), cycled in `order`. */
  lanes?: { x: number; y: number; w: number; h: number }[];
  radius?: number;
  order?: number[];
  /** shatterfall: floor sections (centre x,y + size) and the patterns (indices into `cells`) cycled in order; every pattern leaves a safe lane. `stagger` = seconds between cells inside one pattern; `late` patterns only start at `lateAt` seconds. reality-fold: `folds` are the marked circles, `echoGap` the seconds between a pattern and its echo. */
  cells?: { x: number; y: number; w: number; h: number }[];
  patterns?: number[][];
  stagger?: number;
  lateAt?: number;
  latePatterns?: number[][];
  folds?: { x: number; y: number; r: number }[];
  echoGap?: number;
}
export interface ArenaDef {
  id: ArenaId;
  name: string;
  blurb: string;
  mood: string[];
  hazardCue: string;
  difficulty: string;
  solids: Placement[];
  decor: DecorPlacement[];
  hazard: ArenaHazardDef;
  /** floor tile directory (relative to public/) and the palette used for the baked value shaping */
  floorDir: string;
  artDir: string;
  rimMode: 'rotate' | 'strips' /** px of arena edge covered by wall art: collision keeps characters this far in (plus their radius) */;
  inset: number;
  shade: { tint: string; alpha: number; vignette: number };
  unlocked: boolean;
  /** B22: drawn by the realm renderer (no ImageGen tile set yet); `palette` drives floor, seams, rim and sky colours */ procedural?: boolean;
  palette?: { floorA: string; floorB: string; seam: string; accent: string; rim: string; sky: string };
  /** B22: which music cue the arena plays */ theme?: string;
}
export const obstaclesOf = (solids: readonly Placement[]): Obstacle[] => solids.map(s => ({ x: s.x, y: s.y, ...PROP_FOOTPRINTS[s.prop] }));

export const ARENAS = {
  gloam: {
    id: 'gloam',
    name: 'The Gloam Circuit',
    unlocked: true,
    difficulty: 'STANDARD',
    blurb: 'A powered machine-floor still running its last duty cycle. Cold steel, teal circuitry, and lanes that flood with current.',
    mood: ['COLD', 'MECHANICAL', 'OPEN'],
    hazardCue: 'LANE SURGE: teal lanes flood after a striped warning',
    solids: [
      { prop: 'generator', x: 690, y: 465 },
      { prop: 'freight-pod', x: 1340, y: 500 },
      { prop: 'console-bank', x: 780, y: 1155 },
      { prop: 'reactor-block', x: 1490, y: 1200 },
      { prop: 'vent-stack', x: 1070, y: 235 },
      { prop: 'crate-stack', x: 370, y: 930 },
    ],
    decor: [
      { prop: 'core-glyph', x: 1100, y: 832 },
      { prop: 'cable-a', x: 520, y: 660 },
      { prop: 'cable-b', x: 1580, y: 940, flip: true },
      { prop: 'grate', x: 900, y: 1010 },
      { prop: 'grate', x: 1480, y: 330 },
      { prop: 'scorch-a', x: 1260, y: 1050 },
      { prop: 'scorch-b', x: 620, y: 300 },
      { prop: 'crack-a', x: 1700, y: 700 },
      { prop: 'crack-b', x: 440, y: 1240 },
      { prop: 'stripes', x: 1880, y: 1010 },
      { prop: 'puddle', x: 1020, y: 1330 },
      { prop: 'stripes', x: 330, y: 560, rot: 90 },
    ],
    // the existing teal lane tiles: row 6 (tx 2..14) and column 8 (ty 2..10)
    hazard: {
      id: 'lane-surge',
      name: 'Lane Surge',
      startAt: 45,
      intervalStart: 14,
      intervalEnd: 9,
      intervalEndAt: 600,
      warn: 1.6,
      active: 0.6,
      damage: 22,
      lanes: [
        { x: 1088, y: 832, w: 1664, h: 84 },
        { x: 1088, y: 832, w: 84, h: 1152 },
      ],
    },
    floorDir: 'art/arena',
    artDir: 'art/arenas/gloam',
    rimMode: 'rotate',
    inset: 50,
    shade: { tint: 'rgba(4,9,18,0.46)', alpha: 0.46, vignette: 0.62 },
  },
  ashen: {
    id: 'ashen',
    name: 'The Ashen Reliquary',
    unlocked: true,
    difficulty: 'STANDARD',
    blurb:
      'The burned sanctum of a forgotten order. Ash drifts over old verdigris, and charged pylons wake without warning, except for the one you can read.',
    mood: ['HEAVY', 'ASHEN', 'RUINED'],
    hazardCue: 'PYLON PULSE: a charging pylon discharges a ring around itself',
    solids: [
      { prop: 'pylon', x: 500, y: 400 },
      { prop: 'pylon', x: 1640, y: 400 },
      { prop: 'pylon', x: 500, y: 1160 },
      { prop: 'pylon', x: 1640, y: 1160 },
      { prop: 'fallen-column', x: 840, y: 330 },
      { prop: 'sarcophagus', x: 1230, y: 1210 },
      { prop: 'broken-statue', x: 330, y: 760 },
      { prop: 'monolith', x: 1820, y: 740 },
      { prop: 'brazier', x: 1010, y: 560 },
      { prop: 'brazier', x: 1150, y: 1010 },
    ],
    decor: [
      { prop: 'reliquary-sigil', x: 1100, y: 832 },
      { prop: 'rubble-a', x: 640, y: 620 },
      { prop: 'rubble-b', x: 1560, y: 920 },
      { prop: 'rubble-a', x: 1380, y: 360, flip: true },
      { prop: 'ash-a', x: 760, y: 1010 },
      { prop: 'ash-b', x: 1420, y: 640 },
      { prop: 'crack-a', x: 560, y: 960 },
      { prop: 'crack-b', x: 1700, y: 520 },
      { prop: 'bones', x: 940, y: 1260 },
      { prop: 'bones', x: 1900, y: 1180, flip: true },
      { prop: 'ash-a', x: 420, y: 420 },
      { prop: 'ash-b', x: 1000, y: 280 },
    ],
    hazard: {
      id: 'pylon-pulse',
      name: 'Pylon Pulse',
      startAt: 45,
      intervalStart: 14,
      intervalEnd: 9,
      intervalEndAt: 600,
      warn: 1.5,
      active: 0.35,
      damage: 20,
      radius: 150,
      order: [0, 3, 1, 2],
    },
    floorDir: 'art/arenas/ashen',
    artDir: 'art/arenas/ashen',
    rimMode: 'strips',
    inset: 64,
    shade: { tint: 'rgba(8,6,4,0.06)', alpha: 0.06, vignette: 0.6 },
  },
} as Record<ArenaId, ArenaDef>;

const AETHER_CELLS = [
  // 3 columns x 3 rows of floor sections (centres), each 360x240 so a column / row can be marked as a linked fracture row
  ...[0, 1, 2].flatMap(r => [0, 1, 2].map(c => ({ x: 480 + c * 620, y: 380 + r * 420, w: 360, h: 240 }))),
];
ARENAS.aetherfall = {
  id: 'aetherfall',
  name: 'Aetherfall Citadel',
  unlocked: true,
  difficulty: 'REALM',
  procedural: true,
  theme: 'aetherfall',
  blurb:
    'A ruined sky fortress over an open abyss. Pale gold stone, broken standards and hanging masonry. Marked floor sections crack, pulse and discharge: read the glow and leave.',
  mood: ['CELESTIAL', 'BROKEN', 'OPEN SKY'],
  hazardCue: 'SHATTERFALL: cracked floor sections pulse gold, then discharge',
  solids: [
    { prop: 'sky-pillar', x: 520, y: 330 },
    { prop: 'sky-pillar', x: 1600, y: 330 },
    { prop: 'broken-standard', x: 340, y: 770 },
    { prop: 'celestial-plinth', x: 930, y: 1140 },
    { prop: 'fallen-arch', x: 1300, y: 250 },
    { prop: 'gilded-brazier', x: 1800, y: 800 },
    { prop: 'hanging-mass', x: 1520, y: 1160 },
    { prop: 'sky-pillar', x: 560, y: 1160 },
  ],
  decor: [],
  hazard: {
    id: 'shatterfall',
    name: 'Shatterfall',
    startAt: 40,
    intervalStart: 12,
    intervalEnd: 7,
    intervalEndAt: 900,
    warn: 1.9,
    active: 0.7,
    damage: 20,
    cells: AETHER_CELLS,
    stagger: 0.28,
    lateAt: 480,
    // indices into the 3x3 grid (row-major). Every pattern leaves at least one full column free so a safe lane always exists.
    patterns: [
      [0, 3],
      [2, 5],
      [7, 8],
      [3, 4, 5],
      [0, 1, 2],
      [6, 8],
      [1, 4],
    ],
    latePatterns: [
      [0, 3, 6, 1, 7],
      [2, 5, 8, 1, 7],
      [0, 1, 2, 6, 8],
      [3, 4, 5, 0, 2],
    ],
  },
  floorDir: '',
  artDir: 'art/arenas/aetherfall',
  rimMode: 'strips',
  inset: 90,
  shade: { tint: 'rgba(40,30,10,0.10)', alpha: 0.1, vignette: 0.55 },
  palette: { floorA: '#cfc6a8', floorB: '#bcb292', seam: '#8f866a', accent: '#f4d78a', rim: '#4a4636', sky: '#101a33' },
};
ARENAS.paradox = {
  id: 'paradox',
  name: 'The Paradox Expanse',
  unlocked: true,
  difficulty: 'REALM',
  procedural: true,
  theme: 'paradox',
  blurb:
    'A folded dimension of black-violet glass and mirrored relics. Marked folds remember an attack and repeat it: the echo always shows first.',
  mood: ['FOLDED', 'MIRRORED', 'UNCANNY'],
  hazardCue: 'REALITY FOLD: a marked fold previews a pattern, strikes, then echoes it',
  solids: [
    { prop: 'mirror-shard', x: 560, y: 380 },
    { prop: 'folded-monolith', x: 1560, y: 350 },
    { prop: 'prism-cluster', x: 330, y: 790 },
    { prop: 'inverted-spire', x: 1830, y: 780 },
    { prop: 'echo-obelisk', x: 950, y: 1140 },
    { prop: 'rift-plinth', x: 1330, y: 1180 },
    { prop: 'mirror-shard', x: 520, y: 1150 },
    { prop: 'prism-cluster', x: 1180, y: 270 },
  ],
  decor: [],
  hazard: {
    id: 'reality-fold',
    name: 'Reality Fold',
    startAt: 40,
    intervalStart: 13,
    intervalEnd: 8,
    intervalEndAt: 900,
    warn: 1.8,
    active: 0.5,
    damage: 20,
    radius: 120,
    echoGap: 2.2,
    folds: [
      { x: 700, y: 640, r: 150 },
      { x: 1500, y: 640, r: 150 },
      { x: 1100, y: 1000, r: 170 },
      { x: 560, y: 1040, r: 130 },
      { x: 1700, y: 1040, r: 130 },
    ],
  },
  floorDir: '',
  artDir: 'art/arenas/paradox',
  rimMode: 'strips',
  inset: 90,
  shade: { tint: 'rgba(10,4,30,0.18)', alpha: 0.18, vignette: 0.7 },
  palette: { floorA: '#171433', floorB: '#201a45', seam: '#5b4fb0', accent: '#6fe3e1', rim: '#07050f', sky: '#04020c' },
};

ARENAS.seam = {
  id: 'seam',
  name: "The Seam's Heart",
  unlocked: true,
  difficulty: 'FINALE',
  procedural: true,
  theme: 'aetherfall',
  blurb:
    'Where every seam of the fracture meets. A circular convergence of star-metal and four colours of light, and the Sovereign waiting at its core.',
  mood: ['CONVERGENT', 'RADIANT', 'FINAL'],
  hazardCue: 'The route modifier you chose decides how the floor strikes',
  solids: [
    { prop: 'convergence-pylon', x: 500, y: 400 },
    { prop: 'convergence-pylon', x: 1640, y: 400 },
    { prop: 'convergence-pylon', x: 500, y: 1160 },
    { prop: 'convergence-pylon', x: 1640, y: 1160 },
    { prop: 'seam-arch', x: 840, y: 330 },
    { prop: 'fallen-plinth', x: 1230, y: 1210 },
    { prop: 'shard-cluster', x: 330, y: 760 },
    { prop: 'star-obelisk', x: 1820, y: 740 },
    { prop: 'seam-brazier', x: 1010, y: 560 },
    { prop: 'seam-brazier', x: 1150, y: 1010 },
  ],
  decor: [],
  hazard: {
    id: 'shatterfall',
    name: 'Seam Pressure',
    startAt: 40,
    intervalStart: 12,
    intervalEnd: 8,
    intervalEndAt: 400,
    warn: 1.9,
    active: 0.7,
    damage: 20,
    cells: AETHER_CELLS,
    stagger: 0.28,
    lateAt: 240,
    patterns: [
      [0, 3],
      [2, 5],
      [7, 8],
      [3, 4, 5],
      [0, 1, 2],
      [6, 8],
      [1, 4],
    ],
    latePatterns: [
      [0, 3, 6, 1, 7],
      [2, 5, 8, 1, 7],
      [0, 1, 2, 6, 8],
      [3, 4, 5, 0, 2],
    ],
  },
  floorDir: '',
  artDir: 'art/odyssey/seam',
  rimMode: 'strips',
  inset: 90,
  shade: { tint: 'rgba(20,16,40,0.10)', alpha: 0.1, vignette: 0.6 },
  palette: { floorA: '#1a1c33', floorB: '#222640', seam: '#d8b45a', accent: '#fff0b8', rim: '#07060f', sky: '#05030f' },
};
ARENAS.archive = {
  id: 'archive',
  name: 'The Silent Archive',
  unlocked: true,
  difficulty: 'SECRET',
  procedural: true,
  theme: 'paradox',
  blurb: 'A hush of crystal shelves and slow star-charts. Nothing here is hostile until you wake it.',
  mood: ['HUSHED', 'COLD', 'HIDDEN'],
  hazardCue: 'No floor hazards: the Archive tests the seals and its keeper',
  solids: [
    { prop: 'crystal-shelf', x: 560, y: 380 },
    { prop: 'crystal-shelf', x: 1480, y: 380 },
    { prop: 'crystal-shelf', x: 560, y: 1160 },
    { prop: 'crystal-shelf', x: 1480, y: 1160 },
    { prop: 'reading-desk', x: 330, y: 780 },
    { prop: 'toppled-shelf', x: 1130, y: 250 },
    { prop: 'cold-lantern', x: 1850, y: 780 },
    { prop: 'book-pedestal', x: 1060, y: 1190 },
    { prop: 'star-ring', x: 1800, y: 420 },
  ],
  decor: [],
  hazard: {
    id: 'reality-fold',
    name: 'Hush',
    startAt: 99999,
    intervalStart: 99999,
    intervalEnd: 99999,
    intervalEndAt: 100000,
    warn: 1.8,
    active: 0.5,
    damage: 0,
    radius: 120,
    echoGap: 2.2,
    folds: [{ x: 1100, y: 800, r: 120 }],
  },
  floorDir: '',
  artDir: 'art/odyssey/archive',
  rimMode: 'strips',
  inset: 90,
  shade: { tint: 'rgba(8,16,40,0.14)', alpha: 0.14, vignette: 0.7 },
  palette: { floorA: '#1b2a44', floorB: '#223350', seam: '#7fa8d8', accent: '#cfe6ff', rim: '#050a14', sky: '#02050c' },
};

export const DEFAULT_ARENA: ArenaId = 'gloam';
export const isArenaId = (v: unknown): v is ArenaId => typeof v === 'string' && (ARENA_IDS as string[]).includes(v);
