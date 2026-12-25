/** Authored scene layers of the Living Nexus (P05 closeout): every moving landmark, light, cloth and foreground piece placed on the district plates, as data. Drawing lives in `render/layers.ts`; the runtime only sorts and draws. Coordinates are world units (1600 x 900, 1:1 with the plate). */
import type { Pt } from './world/nav';
import type { MomentId } from './content';
import type { SpaceId } from './registry';

/** back: right after the plate (sky, far architecture) · ground: floor decals under every actor · sort: depth-sorted with actors by `sortY ?? at[1]` · front: foreground occluders over actors (fade when the avatar is behind them) · glow: additive light over the sorted scene */
export type LayerClass = 'back' | 'ground' | 'sort' | 'front' | 'glow';
export type Motion =
  | { kind: 'spin'; speed: number }
  | { kind: 'ground'; speed: number; squash: number }
  | { kind: 'turn'; speed: number; tilt: number }
  | { kind: 'holo'; speed: number; n: number; i: number }
  | { kind: 'ring'; speed: number; tilt: number; squash: number }
  | { kind: 'bob'; speed: number; amp: number }
  | { kind: 'swing'; speed: number; amp: number }
  | { kind: 'sway'; speed: number; amp: number }
  | { kind: 'glow'; speed: number; min: number; max: number }
  | { kind: 'flame'; speed: number }
  | { kind: 'drift'; speed: number; range: number }
  | { kind: 'hang'; speed: number; amp: number }
  | { kind: 'flag'; speed: number; amp: number }
  | { kind: 'scroll'; speed: number; vy: number }
  | { kind: 'orbit'; speed: number; rx: number; ry: number; phase: number; spin: number; lift?: number; scale?: number };
export interface LayerDef {
  id: string /** file name under art/nexus/p05c/ (without extension) or `nexus:<file>` for an existing art/nexus asset */;
  img: string;
  at: Pt;
  h: number;
  /** anchor inside the image as fractions (default bottom centre) */ pivot?: [number, number];
  cls: LayerClass;
  motion?: Motion;
  alpha?: number;
  add?: boolean;
  flip?: boolean;
  rot?: number /** depth used by `sort` layers when it differs from at[1] */;
  sortY?: number;
  /** the local moment this piece answers to, and how much faster it moves while that moment plays */ moment?: MomentId;
  boost?: number;
  /** reduced effects: 'still' freezes the motion at rest (default), 'hide' drops a purely decorative light */ calm?: 'still' | 'hide';
  /** a ring drawn as two layers: the far half sorts behind what it circles, the near half in front */ half?: 'back' | 'front';
  /** a screen inside the image (fractions x0,y0,x1,y1) that shows the district's real save status, label over detail */ screen?: [
    number,
    number,
    number,
    number,
  ];
  /** share another layer's motion phase (a light that swings with its lantern) */ sync?: string;
  /** world ellipse the layer must not paint over (e.g. a raised dais in front of a floor ring) */ clipOut?: {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
  };
}

const blades = (n: number): LayerDef[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `rush-blade-${i}`,
    img: 'rush-blade',
    at: [300, 468] as [number, number],
    h: 50,
    pivot: [0.5, 0.5] as [number, number],
    cls: 'sort' as const,
    sortY: 600,
    motion: {
      kind: 'orbit' as const,
      speed: 0.55,
      rx: 118,
      ry: 30,
      phase: (i / n) * Math.PI * 2,
      spin: 1.3 + i * 0.17,
      lift: 14,
      scale: 0.16,
    },
    moment: 'gravity' as const,
    boost: 2.4,
  }));
const cracks = (x0: number, x1: number, i: number): LayerDef => ({
  id: `rush-cracks-${i}`,
  img: `rush-cracks-${i}`,
  at: [(x0 + x1) / 2, 900],
  h: 520,
  cls: 'ground',
  add: true,
  motion: { kind: 'glow', speed: 0.35 + i * 0.09, min: 0.18, max: 0.75 },
  moment: 'altar',
  boost: 1,
});

/** The Dueling Observatory orrery: two rings around the globe, each split so its far half passes behind the globe. */
const rings = (): LayerDef[] =>
  (
    [
      ['a', 112, 0.32, 0.38, 0.5],
      ['b', 90, -0.52, 0.56, -0.72],
    ] as const
  ).flatMap(([n, h, tilt, squash, speed]) =>
    (['back', 'front'] as const).map(
      (half): LayerDef => ({
        id: `legends-ring-${n}-${half}`,
        img: 'legends-orrery-ring',
        at: [330, 487],
        h,
        pivot: [0.5, 0.5],
        cls: 'sort',
        sortY: half === 'back' ? 606 : 610,
        half,
        sync: `legends-ring-${n}`,
        motion: { kind: 'ring', speed, tilt, squash },
        moment: 'cards',
        boost: 3,
      }),
    ),
  );

export const LAYERS: Record<SpaceId, LayerDef[]> = {
  plaza: [
    {
      id: 'plaza-inlay',
      img: 'plaza-inlay-0',
      at: [800, 900],
      h: 530,
      cls: 'ground',
      add: true,
      motion: { kind: 'glow', speed: 0.3, min: 0.1, max: 0.42 },
      moment: 'compass',
      boost: 1,
    },
    {
      id: 'plaza-ring-outer',
      img: 'plaza-glyphring',
      at: [806, 458],
      h: 1180,
      cls: 'ground',
      alpha: 0.9,
      motion: { kind: 'ground', speed: -0.028, squash: 0.155 },
      moment: 'compass',
      boost: 6,
      clipOut: { cx: 806, cy: 386, rx: 262, ry: 50 },
    },
    {
      id: 'plaza-ring-inner',
      img: 'plaza-glyphring',
      at: [806, 462],
      h: 440,
      cls: 'ground',
      alpha: 0.95,
      motion: { kind: 'ground', speed: 0.07, squash: 0.17 },
      moment: 'compass',
      boost: 5,
      clipOut: { cx: 806, cy: 386, rx: 262, ry: 50 },
    },
    ...(
      [
        [700, 150, 920, 250, 30],
        [610, 250, 1010, 326, 24],
      ] as const
    ).map(
      ([x0, y0, x1, y1, vy], i): LayerDef => ({
        id: `plaza-falls-${i}`,
        img: `plaza-falls-${i}`,
        at: [(x0 + x1) / 2, y1],
        h: y1 - y0,
        cls: 'back',
        add: true,
        alpha: 0.26,
        motion: { kind: 'scroll', speed: 1, vy },
      }),
    ),
    {
      id: 'plaza-ponds',
      img: 'plaza-ponds',
      at: [812, 336],
      h: 46,
      cls: 'back',
      add: true,
      motion: { kind: 'glow', speed: 0.8, min: 0.1, max: 0.55 },
      moment: 'compass',
      boost: 1,
      calm: 'still',
    },
    {
      id: 'plaza-lightfall',
      img: 'plaza-lightfall',
      at: [806, 330],
      h: 330,
      cls: 'back',
      add: true,
      alpha: 0.5,
      motion: { kind: 'scroll', speed: 1, vy: 140 },
    },
    { id: 'plaza-planter-l', img: 'plaza-planter', at: [92, 940], h: 300, cls: 'front' },
    { id: 'plaza-planter-r', img: 'plaza-planter', at: [1508, 940], h: 300, cls: 'front', flip: true },
  ],
  rush: [
    cracks(0, 560, 0),
    cracks(520, 1080, 1),
    cracks(1040, 1600, 2),
    { id: 'rush-flame-l', img: 'rush-flame', at: [701, 240], h: 62, cls: 'back', add: true, motion: { kind: 'flame', speed: 1.1 } },
    {
      id: 'rush-flame-r',
      img: 'rush-flame',
      at: [1199, 240],
      h: 62,
      cls: 'back',
      add: true,
      motion: { kind: 'flame', speed: 0.93 },
      flip: true,
    },
    {
      id: 'rush-flame-decor',
      img: 'rush-flame',
      at: [1392, 438],
      h: 92,
      cls: 'sort',
      sortY: 527,
      add: true,
      motion: { kind: 'flame', speed: 1.24 },
    },
    { id: 'rush-anchor', img: 'rush-anchor', at: [300, 600], h: 190, cls: 'sort' },
    ...blades(5),
    { id: 'rush-altar', img: 'rush-altar', at: [1290, 500], h: 118, cls: 'sort' },
    {
      id: 'rush-rift',
      img: 'rush-riftglow',
      at: [1290, 497],
      h: 66,
      cls: 'sort',
      sortY: 501,
      add: true,
      motion: { kind: 'glow', speed: 0.8, min: 0.45, max: 1 },
      moment: 'altar',
      boost: 2,
    },
    { id: 'rush-front-rack', img: 'nexus:decor-rush-2.webp', at: [70, 935], h: 250, cls: 'front' },
  ],
  tactics: [
    {
      id: 'tactics-mist-a',
      img: 'tactics-mist',
      at: [820, 304],
      h: 64,
      cls: 'back',
      alpha: 0.42,
      motion: { kind: 'drift', speed: 0.5, range: 46 },
    },
    {
      id: 'tactics-mist-b',
      img: 'tactics-mist',
      at: [1160, 252],
      h: 44,
      cls: 'back',
      alpha: 0.32,
      flip: true,
      motion: { kind: 'drift', speed: 0.4, range: 38 },
    },
    ...(
      [
        [560, 268],
        [665, 284],
        [1078, 268],
        [1200, 270],
        [1510, 282],
        [44, 240],
        [190, 196],
        [1543, 624],
      ] as const
    ).map(
      ([x, y], i): LayerDef => ({
        id: `tactics-bloom-${i}`,
        img: 'tactics-bloom',
        at: [x, y],
        h: i < 4 ? 120 : 100,
        pivot: [0.5, 0.5],
        cls: 'glow',
        add: true,
        alpha: 0.55,
        motion: { kind: 'glow', speed: 0.7 + i * 0.07, min: 0.55, max: 1 },
        calm: 'still',
      }),
    ),
    { id: 'tactics-post', img: 'tactics-post', at: [204, 528], h: 200, pivot: [0.227, 1], cls: 'sort' },
    {
      id: 'tactics-lantern',
      img: 'tactics-lantern',
      at: [264, 364],
      h: 56,
      pivot: [0.5, 0],
      cls: 'sort',
      sortY: 529,
      motion: { kind: 'swing', speed: 0.9, amp: 0.13 },
    },
    {
      id: 'tactics-lantern-bloom',
      img: 'tactics-bloom',
      at: [264, 364],
      h: 130,
      pivot: [0.5, 0.5 - 34 / 130],
      cls: 'glow',
      add: true,
      alpha: 0.75,
      sync: 'tactics-lantern',
      motion: { kind: 'swing', speed: 0.9, amp: 0.13 },
    },
    {
      id: 'tactics-fire',
      img: 'rush-flame',
      at: [297, 716],
      h: 40,
      cls: 'sort',
      sortY: 731,
      add: true,
      motion: { kind: 'flame', speed: 1.3 },
    },
    {
      id: 'tactics-fire-bloom',
      img: 'tactics-bloom',
      at: [297, 700],
      h: 150,
      pivot: [0.5, 0.5],
      cls: 'glow',
      add: true,
      alpha: 0.5,
      motion: { kind: 'glow', speed: 1.6, min: 0.6, max: 1 },
      calm: 'still',
    },
    {
      id: 'tactics-smoke',
      img: 'tactics-smoke',
      at: [296, 660],
      h: 150,
      cls: 'sort',
      sortY: 732,
      alpha: 0.75,
      motion: { kind: 'sway', speed: 0.6, amp: 0.18 },
      calm: 'hide',
    },
    { id: 'tactics-front-crates', img: 'nexus:decor-tactics-1.webp', at: [96, 958], h: 230, cls: 'front', flip: true },
  ],
  legends: [
    {
      id: 'legends-sun',
      img: 'tactics-bloom',
      at: [800, 132],
      h: 250,
      pivot: [0.5, 0.5],
      cls: 'back',
      add: true,
      alpha: 0.32,
      motion: { kind: 'glow', speed: 0.35, min: 0.5, max: 1 },
      moment: 'cards',
      boost: 1,
      calm: 'still',
    },
    ...(
      [
        [565, 286],
        [467, 322],
        [296, 352],
        [1130, 320],
        [1228, 347],
        [1370, 357],
        [146, 218],
        [1548, 290],
      ] as const
    ).map(
      ([x, y], i): LayerDef => ({
        id: `legends-bloom-${i}`,
        img: 'tactics-bloom',
        at: [x, y],
        h: i < 6 ? 90 : 120,
        pivot: [0.5, 0.5],
        cls: 'glow',
        add: true,
        alpha: 0.5,
        motion: { kind: 'glow', speed: 0.6 + i * 0.08, min: 0.55, max: 1 },
        calm: 'still',
      }),
    ),
    ...rings(),
    { id: 'legends-orrery', img: 'legends-orrery-base', at: [330, 608], h: 175, cls: 'sort' },
    { id: 'legends-front-books', img: 'nexus:decor-legends-5.webp', at: [1530, 962], h: 215, cls: 'front', flip: true },
  ],
  convergence: [
    {
      id: 'conv-sky-table',
      img: 'conv-holoring',
      at: [1196, 246],
      h: 330,
      cls: 'back',
      add: true,
      alpha: 0.45,
      motion: { kind: 'ground', speed: 0.12, squash: 0.17 },
    },
    {
      id: 'conv-sky-core',
      img: 'conv-bloom',
      at: [715, 60],
      h: 220,
      pivot: [0.5, 0.5],
      cls: 'back',
      add: true,
      alpha: 0.5,
      motion: { kind: 'glow', speed: 0.5, min: 0.5, max: 1 },
      calm: 'still',
    },
    ...(
      [
        [40, 418],
        [1546, 400],
        [1190, 346],
        [1441, 372],
        [480, 50],
        [1300, 50],
      ] as const
    ).map(
      ([x, y], i): LayerDef => ({
        id: `conv-bloom-${i}`,
        img: 'conv-bloom',
        at: [x, y],
        h: 110,
        pivot: [0.5, 0.5],
        cls: 'glow',
        add: true,
        alpha: 0.45,
        motion: { kind: 'glow', speed: 0.5 + i * 0.09, min: 0.5, max: 1 },
        calm: 'still',
      }),
    ),
    {
      id: 'conv-table-ring',
      img: 'conv-holoring',
      at: [1280, 484],
      h: 172,
      cls: 'sort',
      sortY: 591,
      add: true,
      alpha: 0.8,
      motion: { kind: 'ground', speed: 0.3, squash: 0.3 },
      moment: 'holotable',
      boost: 4,
    },
    {
      id: 'conv-table-ring-hi',
      img: 'conv-holoring',
      at: [1280, 452],
      h: 120,
      cls: 'sort',
      sortY: 592,
      add: true,
      alpha: 0.45,
      motion: { kind: 'ground', speed: -0.45, squash: 0.3 },
      moment: 'holotable',
      boost: 4,
    },
    ...[0, 1, 2].map(
      (i): LayerDef => ({
        id: `conv-holo-${i}`,
        img: `conv-holo-${i}`,
        at: [1280, 438],
        h: 74,
        cls: 'sort',
        sortY: 593,
        add: true,
        motion: { kind: 'holo', speed: 0.22, n: 3, i },
        moment: 'holotable',
        boost: 4,
      }),
    ),
    { id: 'conv-front-pylon', img: 'nexus:decor-convergence-2.webp', at: [64, 968], h: 300, cls: 'front' },
  ],
  beasts: [
    ...(
      [
        [796, 166, 866, 330, 64],
        [362, 372, 422, 424, 40],
        [1274, 368, 1326, 426, 44],
      ] as const
    ).map(
      ([x0, y0, x1, y1, vy], i): LayerDef => ({
        id: `beasts-falls-${i}`,
        img: `beasts-falls-${i}`,
        at: [(x0 + x1) / 2, y1],
        h: y1 - y0,
        cls: 'back',
        add: true,
        alpha: 0.42,
        motion: { kind: 'scroll', speed: 1, vy },
      }),
    ),
    {
      id: 'beasts-ponds',
      img: 'beasts-ponds',
      at: [835, 446],
      h: 74,
      cls: 'back',
      add: true,
      motion: { kind: 'glow', speed: 0.9, min: 0.08, max: 0.5 },
      moment: 'creature',
      boost: 1,
      calm: 'still',
    },
    ...(
      [
        [140, 208],
        [1428, 264],
        [585, 264],
        [1018, 270],
        [1552, 318],
      ] as const
    ).map(
      ([x, y], i): LayerDef => ({
        id: `beasts-bloom-${i}`,
        img: 'tactics-bloom',
        at: [x, y],
        h: 100,
        pivot: [0.5, 0.5],
        cls: 'glow',
        add: true,
        alpha: 0.45,
        motion: { kind: 'glow', speed: 0.6 + i * 0.1, min: 0.55, max: 1 },
        calm: 'still',
      }),
    ),
    { id: 'beasts-front-fern-l', img: 'beasts-fern', at: [96, 968], h: 220, cls: 'front', motion: { kind: 'sway', speed: 0.5, amp: 0.03 } },
    {
      id: 'beasts-front-fern-r',
      img: 'beasts-fern',
      at: [1520, 972],
      h: 190,
      cls: 'front',
      flip: true,
      motion: { kind: 'sway', speed: 0.45, amp: 0.03 },
    },
  ],
  arena: [
    { id: 'arena-scoreboard', img: 'arena-scoreboard', at: [560, 302], h: 86, cls: 'back', screen: [0.11, 0.39, 0.89, 0.86] },
    ...(
      [
        [522, 104, 220],
        [1365, 46, 220],
        [1477, 318, 170],
        [463, 372, 90],
        [700, 372, 90],
        [1200, 356, 90],
        [1365, 371, 90],
      ] as const
    ).map(
      ([x, y, h], i): LayerDef => ({
        id: `arena-bloom-${i}`,
        img: 'tactics-bloom',
        at: [x, y],
        h,
        pivot: [0.5, 0.5],
        cls: 'glow',
        add: true,
        alpha: i < 3 ? 0.42 : 0.5,
        motion: { kind: 'glow', speed: 0.5 + i * 0.08, min: 0.6, max: 1 },
        calm: 'still',
      }),
    ),
    {
      id: 'arena-core',
      img: 'tactics-bloom',
      at: [436, 574],
      h: 96,
      pivot: [0.5, 0.5],
      cls: 'sort',
      sortY: 661,
      add: true,
      motion: { kind: 'glow', speed: 1.4, min: 0.55, max: 1 },
      moment: 'rally',
      boost: 2,
    },
    { id: 'arena-front-barrier-l', img: 'arena-barrier', at: [150, 948], h: 120, cls: 'front' },
    { id: 'arena-front-barrier-r', img: 'arena-barrier', at: [1460, 948], h: 120, cls: 'front', flip: true },
  ],
};
/** Art a district's local moment draws (under art/nexus/p05c/), loaded with the district. */
export const MOMENT_ART: Partial<Record<SpaceId, string[]>> = {
  legends: ['legends-card-back', 'legends-card-kai', 'legends-card-sora', 'legends-card-vex'],
};
export const layerUrl = (L: LayerDef) => (L.img.startsWith('nexus:') ? L.img.slice(6) : `p05c/${L.img}.webp`);
