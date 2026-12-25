/** The Living Nexus spaces as data: seven walkable compositions (plaza + six districts), their art, walkable regions, anchors, exits, portals, local interactions, residents and ambient mechanisms. Shared by the world, the map and the validator. World units: every space is 1600 x 900 and maps 1:1 onto its plate. */
import type { Ellipse, Pt } from './world/nav';
import type { GameId, SpaceId } from './registry';
import type { AvatarId } from './save/profile';
import type { Motion } from './layers';

export const W = 1600,
  H = 900;
export type Dir = 'south' | 'west' | 'north' | 'east';
export type Ambient =
  | 'motes'
  | 'embers'
  | 'leaves'
  | 'fireflies'
  | 'mist'
  | 'constellation'
  | 'orbit'
  | 'beams'
  | 'glints'
  | 'crowd'
  | 'compass'
  | 'scan'
  | 'routes'
  | 'heat';
export interface Anchor {
  id: string;
  at: Pt;
  face: Dir;
}
export interface Exit {
  id: string;
  to: SpaceId;
  at: Pt;
  r: number;
  label: string /** anchor id in the target space the player arrives on */;
  arrive: string;
  face: Dir;
}
export interface Portal {
  game: GameId /** base of the structure, on its dais */;
  at: Pt /** drawn height in world units */;
  h: number /** where the avatar stands to use it */;
  spot: Pt;
  r: number;
}
export type MomentId = 'compass' | 'altar' | 'routemap' | 'cards' | 'holotable' | 'creature' | 'rally' | 'gravity' | 'bonds';
export interface Spot {
  id: string;
  at: Pt;
  r: number;
  label: string;
  moment: MomentId;
  lines: string[];
  block?: Ellipse;
}
export interface DecorDef {
  /** index of the cell in the district decor sheet (0..5) */ cell: number;
  at: Pt;
  h: number;
  anim: 'sway' | 'bob' | 'pulse' | 'flicker' | 'orbit' | 'none' /** drawn above everything (sky elements) */;
  sky?: boolean;
  flip?: boolean;
  phase?: number /** an authored motion (cloth, swing, glow) that replaces `anim` */;
  motion?: Motion;
  pivot?: [number, number];
}
export interface HostDef {
  id: string;
  name: string;
  role: string;
  cell: number;
  at: Pt;
  h: number;
  r: number;
  face: Dir;
}
export interface HeroPost {
  hero: AvatarId;
  path: Pt[];
  dwell: number;
}
export interface SpaceDef {
  id: SpaceId;
  name: string;
  kicker: string;
  accent: string;
  plate: string /** y of the front edge of the dais: the ground starts here */;
  top: number;
  dais: Ellipse;
  walk: Pt[];
  block: Ellipse[];
  anchors: Anchor[];
  exits: Exit[];
  portal?: Portal;
  spots: Spot[];
  decor: DecorDef[];
  host?: HostDef;
  heroPost?: HeroPost;
  ambient: Ambient[];
}
const ground = (top: number): Pt[] => [
  [190, top],
  [1410, top],
  [1500, top + 110],
  [1594, 886],
  [6, 886],
  [100, top + 110],
];
const toPlaza = (from: GameId, face: Dir = 'north'): Exit => ({
  id: 'to_plaza',
  to: 'plaza',
  at: [800, 828],
  r: 78,
  label: 'Back to the Plaza',
  arrive: `from_${from}`,
  face,
});
const anchorsFor = (_g: GameId, top: number, cx: number): Anchor[] => [
  { id: 'from_plaza', at: [800, 752], face: 'north' },
  { id: 'portal', at: [cx, top + 52], face: 'north' },
  { id: 'from_game', at: [cx, top + 76], face: 'south' },
];
const portalFor = (game: GameId, cx: number, top: number, cy: number, h: number): Portal => ({
  game,
  at: [cx, cy],
  h,
  spot: [cx, top + 40],
  r: 96,
});

const DISTRICT_TOPS: Record<GameId, { top: number; dais: Ellipse }> = {
  rush: { top: 426, dais: { cx: 925, cy: 375, rx: 295, ry: 44 } },
  tactics: { top: 432, dais: { cx: 870, cy: 372, rx: 300, ry: 50 } },
  legends: { top: 462, dais: { cx: 805, cy: 402, rx: 315, ry: 56 } },
  convergence: { top: 452, dais: { cx: 770, cy: 384, rx: 290, ry: 62 } },
  beasts: { top: 450, dais: { cx: 810, cy: 402, rx: 240, ry: 46 } },
  arena: { top: 470, dais: { cx: 960, cy: 422, rx: 230, ry: 46 } },
};
const D = DISTRICT_TOPS;
export const PLAZA_GATES: { game: GameId; at: Pt; face: Dir }[] = [
  { game: 'rush', at: [170, 690], face: 'west' },
  { game: 'tactics', at: [410, 492], face: 'north' },
  { game: 'legends', at: [1190, 492], face: 'north' },
  { game: 'convergence', at: [1430, 690], face: 'east' },
  { game: 'beasts', at: [380, 832], face: 'south' },
  { game: 'arena', at: [1220, 832], face: 'south' },
];
const plazaExits: Exit[] = PLAZA_GATES.map(g => ({
  id: `to_${g.game}`,
  to: g.game,
  at: g.at,
  r: 70,
  label: '',
  arrive: 'from_plaza',
  face: 'north' as Dir,
}));
const plazaAnchors: Anchor[] = [
  { id: 'start', at: [800, 640], face: 'south' },
  ...PLAZA_GATES.map(g => ({
    id: `from_${g.game}`,
    at: [g.at[0] + (800 - g.at[0]) * 0.17, g.at[1] + (640 - g.at[1]) * 0.17] as Pt,
    face: (g.at[0] < 800 ? 'east' : 'west') as Dir,
  })),
];

export const SPACES: Record<SpaceId, SpaceDef> = {
  plaza: {
    id: 'plaza',
    name: 'The Nexus Plaza',
    kicker: 'Where the realms meet',
    accent: '#7fe3d6',
    plate: 'art/nexus/plaza.webp',
    top: 430,
    dais: { cx: 806, cy: 388, rx: 250, ry: 38 },
    walk: ground(430),
    block: [{ cx: 806, cy: 388, rx: 262, ry: 50 }],
    anchors: plazaAnchors,
    exits: plazaExits,
    spots: [
      {
        id: 'compass',
        at: [800, 560],
        r: 90,
        label: 'Read the compass',
        moment: 'compass',
        lines: ['Six lines of light, one for each realm. Walk to any glowing sigil on the plaza edge to travel there.'],
      },
    ],
    decor: [],
    ambient: ['motes', 'compass', 'glints'],
    heroPost: {
      hero: 'kai',
      path: [
        [640, 600],
        [980, 620],
        [880, 760],
        [560, 720],
      ],
      dwell: 3.2,
    },
  },
  rush: {
    id: 'rush',
    name: 'Combat Sanctum',
    kicker: 'Fracture Rush',
    accent: '#ff6a3a',
    plate: 'art/nexus/rush.webp',
    ...D.rush,
    walk: ground(D.rush.top),
    block: [
      { cx: 300, cy: 598, rx: 52, ry: 16 },
      { cx: 1290, cy: 497, rx: 88, ry: 18 },
    ],
    anchors: anchorsFor('rush', D.rush.top, D.rush.dais.cx),
    exits: [toPlaza('rush')],
    portal: portalFor('rush', D.rush.dais.cx, D.rush.top, D.rush.dais.cy + 26, 400),
    spots: [
      {
        id: 'altar',
        at: [1285, 520],
        r: 80,
        label: 'Inspect the rift altar',
        moment: 'altar',
        lines: ['The old Fracture Nexus rift. It still hums when a run is won.'],
      },
      {
        id: 'anchor',
        at: [300, 610],
        r: 78,
        label: 'Touch the gravity anchor',
        moment: 'gravity',
        lines: [
          'A ring of crescent blades hangs in the air, turning without a sound. Astra left it here to keep the Sanctum from drifting.',
          'It is heavier than it looks. Everything about her is.',
        ],
      },
    ],
    host: { id: 'brann', name: 'Brann', role: 'Arena trainer', cell: 0, at: [1160, 580], h: 175, r: 90, face: 'west' },
    heroPost: {
      hero: 'ren',
      path: [
        [420, 600],
        [640, 700],
        [380, 760],
      ],
      dwell: 3.6,
    },
    decor: [],
    ambient: ['embers', 'heat', 'motes'],
  },
  tactics: {
    id: 'tactics',
    name: 'Expedition Gate',
    kicker: 'Fracture Tactics',
    accent: '#7fc48a',
    plate: 'art/nexus/tactics.webp',
    ...D.tactics,
    walk: ground(D.tactics.top),
    block: [
      { cx: 205, cy: 524, rx: 20, ry: 8 },
      { cx: 300, cy: 724, rx: 46, ry: 10 },
    ],
    anchors: anchorsFor('tactics', D.tactics.top, D.tactics.dais.cx),
    exits: [toPlaza('tactics')],
    portal: portalFor('tactics', D.tactics.dais.cx, D.tactics.top, D.tactics.dais.cy + 26, 400),
    spots: [
      {
        id: 'routemap',
        at: [1290, 560],
        r: 84,
        label: 'Study the route map',
        moment: 'routemap',
        lines: ['Every route on this map was walked by someone first.'],
      },
    ],
    host: { id: 'teodra', name: 'Teodra', role: 'Expedition guide', cell: 1, at: [1120, 590], h: 175, r: 90, face: 'west' },
    decor: [],
    ambient: ['mist', 'routes', 'motes'],
  },
  legends: {
    id: 'legends',
    name: 'Dueling Observatory',
    kicker: 'Fracture Legends',
    accent: '#a982ff',
    plate: 'art/nexus/legends.webp',
    ...D.legends,
    walk: ground(D.legends.top),
    block: [{ cx: 330, cy: 602, rx: 46, ry: 12 }],
    anchors: anchorsFor('legends', D.legends.top, D.legends.dais.cx),
    exits: [toPlaza('legends')],
    portal: portalFor('legends', D.legends.dais.cx, D.legends.top, D.legends.dais.cy + 26, 400),
    spots: [
      {
        id: 'cards',
        at: [330, 640],
        r: 86,
        label: 'Watch the card projection',
        moment: 'cards',
        lines: ['The projections replay famous duels. None of them end the same way twice.'],
      },
    ],
    host: { id: 'lume', name: 'Lume', role: 'Observatory archivist', cell: 2, at: [1150, 610], h: 175, r: 90, face: 'west' },
    heroPost: {
      hero: 'vex',
      path: [
        [520, 640],
        [740, 700],
        [1000, 650],
      ],
      dwell: 3.4,
    },
    decor: [],
    ambient: ['orbit', 'constellation', 'beams'],
  },
  convergence: {
    id: 'convergence',
    name: 'Council Chamber',
    kicker: 'Fracture Convergence',
    accent: '#58d6ff',
    plate: 'art/nexus/convergence.webp',
    ...D.convergence,
    walk: ground(D.convergence.top),
    block: [{ cx: 1280, cy: 584, rx: 84, ry: 18 }],
    anchors: anchorsFor('convergence', D.convergence.top, D.convergence.dais.cx),
    exits: [toPlaza('convergence')],
    portal: portalFor('convergence', D.convergence.dais.cx, D.convergence.top, D.convergence.dais.cy + 26, 400),
    spots: [
      {
        id: 'holotable',
        at: [1275, 560],
        r: 90,
        label: 'Read the battle table',
        moment: 'holotable',
        lines: ['A miniature board, replayed forever. Watch which side commits first.'],
      },
    ],
    host: { id: 'qell', name: 'Qell', role: 'Council strategist', cell: 3, at: [1100, 600], h: 175, r: 90, face: 'west' },
    decor: [],
    ambient: ['constellation', 'scan', 'motes'],
  },
  beasts: {
    id: 'beasts',
    name: 'Celestial Sanctuary',
    kicker: 'Fracture Beasts',
    accent: '#5fd29a',
    plate: 'art/nexus/beasts.webp',
    ...D.beasts,
    walk: ground(D.beasts.top),
    block: [],
    anchors: anchorsFor('beasts', D.beasts.top, D.beasts.dais.cx),
    exits: [toPlaza('beasts')],
    portal: portalFor('beasts', D.beasts.dais.cx, D.beasts.top, D.beasts.dais.cy + 26, 400),
    spots: [
      {
        id: 'creature',
        at: [430, 640],
        r: 84,
        label: 'Greet the creatures',
        moment: 'creature',
        lines: ['They only come as close as they are comfortable with. Stay still and let them decide.'],
      },
      {
        id: 'bonds',
        at: [1052, 846],
        r: 96,
        label: 'Visit the Bond Shrine',
        moment: 'bonds',
        lines: ['Five perches, one for every companion. They grow with the trust you earn together.'],
        block: { cx: 1052, cy: 774, rx: 112, ry: 30 },
      },
    ],
    host: { id: 'maro', name: 'Maro', role: 'Sanctuary keeper', cell: 4, at: [1130, 600], h: 175, r: 90, face: 'west' },
    heroPost: {
      hero: 'sora',
      path: [
        [620, 690],
        [900, 740],
        [1010, 660],
      ],
      dwell: 3.8,
    },
    decor: [],
    ambient: ['leaves', 'fireflies', 'glints'],
  },
  arena: {
    id: 'arena',
    name: 'Grand Stadium',
    kicker: 'Fracture Arena',
    accent: '#58a6ff',
    plate: 'art/nexus/arena.webp',
    ...D.arena,
    walk: ground(D.arena.top),
    block: [{ cx: 436, cy: 656, rx: 58, ry: 9 }],
    anchors: anchorsFor('arena', D.arena.top, D.arena.dais.cx),
    exits: [toPlaza('arena')],
    portal: portalFor('arena', D.arena.dais.cx, D.arena.top, D.arena.dais.cy + 26, 400),
    spots: [
      {
        id: 'rally',
        at: [436, 700],
        r: 90,
        label: 'Watch the practice rally',
        moment: 'rally',
        lines: ['Three touches, one goal. The core never stops until someone scores.'],
      },
    ],
    host: { id: 'ilsa', name: 'Ilsa', role: 'Stadium coach', cell: 5, at: [1210, 620], h: 175, r: 90, face: 'west' },
    decor: [],
    ambient: ['beams', 'crowd', 'glints'],
  },
};
export const SPACE_IDS = Object.keys(SPACES) as SpaceId[];
export const anchorOf = (s: SpaceDef, id: string): Anchor => s.anchors.find(a => a.id === id) ?? s.anchors[0];

/** Decor placed on the plates: ground pieces are depth-sorted with the avatar (nonblocking), `sky` pieces drift in the backdrop. Cell numbers index the district decor sheet. */
const DECOR: Record<SpaceId, DecorDef[]> = {
  plaza: [
    { cell: 0, at: [96, 650], h: 250, anim: 'sway', motion: { kind: 'hang', speed: 0.8, amp: 9 } },
    { cell: 5, at: [1506, 652], h: 230, anim: 'none' },
    { cell: 3, at: [214, 520], h: 150, anim: 'flicker' },
    { cell: 2, at: [1398, 520], h: 128, anim: 'pulse' },
    { cell: 1, at: [330, 190], h: 150, anim: 'bob', sky: true },
    { cell: 4, at: [1290, 180], h: 190, anim: 'orbit', sky: true, phase: 2 },
  ],
  rush: [
    { cell: 0, at: [112, 650], h: 260, anim: 'sway', motion: { kind: 'hang', speed: 0.95, amp: 11 } },
    { cell: 1, at: [1392, 526], h: 150, anim: 'flicker' },
    { cell: 2, at: [262, 478], h: 150, anim: 'none' },
    { cell: 3, at: [1488, 660], h: 170, anim: 'none' },
    { cell: 4, at: [330, 200], h: 150, anim: 'bob', sky: true },
    { cell: 5, at: [1496, 866], h: 130, anim: 'pulse' },
  ],
  tactics: [
    { cell: 0, at: [112, 660], h: 260, anim: 'sway', motion: { kind: 'hang', speed: 0.7, amp: 8 } },
    { cell: 1, at: [1486, 706], h: 170, anim: 'none' },
    { cell: 2, at: [1300, 586], h: 210, anim: 'none' },
    { cell: 4, at: [300, 730], h: 130, anim: 'flicker' },
    { cell: 5, at: [1420, 846], h: 160, anim: 'sway' },
  ],
  legends: [
    { cell: 0, at: [806, 250], h: 120, anim: 'orbit', sky: true },
    { cell: 2, at: [112, 660], h: 260, anim: 'sway', motion: { kind: 'hang', speed: 0.6, amp: 7 } },
    { cell: 3, at: [1386, 210], h: 150, anim: 'bob', sky: true },
    { cell: 4, at: [1444, 610], h: 150, anim: 'pulse' },
    { cell: 5, at: [300, 300], h: 90, anim: 'bob', sky: true },
  ],
  convergence: [
    { cell: 0, at: [112, 660], h: 260, anim: 'sway', motion: { kind: 'hang', speed: 0.55, amp: 6 } },
    { cell: 1, at: [400, 260], h: 90, anim: 'bob', sky: true },
    { cell: 2, at: [1446, 606], h: 170, anim: 'pulse' },
    { cell: 3, at: [1280, 590], h: 180, anim: 'pulse' },
    { cell: 4, at: [800, 200], h: 220, anim: 'orbit', sky: true },
    { cell: 5, at: [206, 530], h: 170, anim: 'none' },
  ],
  beasts: [
    { cell: 0, at: [118, 726], h: 190, anim: 'sway' },
    { cell: 1, at: [1296, 330], h: 170, anim: 'sway', sky: true },
    { cell: 2, at: [1310, 610], h: 170, anim: 'none' },
    { cell: 3, at: [1486, 790], h: 150, anim: 'none' },
    { cell: 4, at: [212, 566], h: 260, anim: 'sway', motion: { kind: 'flag', speed: 0.9, amp: 9 } },
    { cell: 5, at: [1090, 250], h: 100, anim: 'bob', sky: true },
    { cell: 6, at: [1052, 800], h: 230, anim: 'none' },
  ],
  arena: [
    { cell: 0, at: [124, 664], h: 290, anim: 'sway', motion: { kind: 'flag', speed: 1.5, amp: 14 } },
    { cell: 1, at: [1484, 566], h: 300, anim: 'pulse' },
    { cell: 2, at: [436, 660], h: 150, anim: 'none' },
    { cell: 3, at: [1404, 806], h: 140, anim: 'none' },
    { cell: 4, at: [1290, 566], h: 130, anim: 'pulse' },
    { cell: 5, at: [206, 546], h: 180, anim: 'sway', motion: { kind: 'hang', speed: 1.1, amp: 8 } },
  ],
};
for (const id of Object.keys(DECOR) as SpaceId[]) SPACES[id].decor = DECOR[id];
