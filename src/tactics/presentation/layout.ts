/** Where every foe stands, and how each realm is lit. Pure: positions follow from the battle state. */
import { ENEMIES } from '../content';
import type { ArenaKey, BattleState } from '../core/types';

export const ARENA_LOOK: Record<ArenaKey, { shade: number; light: number; mote: number }> = {
  gloam: { shade: 0xd8e4e4, light: 0xffffff, mote: 0x9ff0e0 },
  ashen: { shade: 0xe6d6d0, light: 0xff9a60, mote: 0xff8a40 },
  aetherfall: { shade: 0xc4c2cc, light: 0xffe6c0, mote: 0xfff0c8 },
  paradox: { shade: 0xd8d4ec, light: 0xa080ff, mote: 0xb090ff },
};
export interface Spot {
  x: number;
  y: number;
  scale?: number;
}
/** opening line-ups, by how many stand there */
const LINE: Spot[][] = [
  [{ x: 920, y: 548 }],
  [
    { x: 832, y: 516 },
    { x: 1030, y: 560 },
  ],
  [
    { x: 772, y: 492 },
    { x: 942, y: 560 },
    { x: 1112, y: 500 },
  ],
  [
    { x: 730, y: 474 },
    { x: 862, y: 574 },
    { x: 1044, y: 466 },
    { x: 1166, y: 570 },
  ],
];
/** where reinforcements appear, in order of arrival */
const SUMMON: Spot[] = [
  { x: 700, y: 434 },
  { x: 1196, y: 436 },
  { x: 706, y: 566 },
  { x: 1200, y: 566 },
  { x: 950, y: 424 },
  { x: 1076, y: 428 },
];
/** a boss with parts: the core's place, and each part kind's places */
const BOSS_FIELD: Record<string, { core: Spot; parts: Record<string, Spot[]> }> = {
  hollow_choir: {
    core: { x: 975, y: 520 },
    parts: { choir_line: [{ x: 755, y: 466 }], choir_cone: [{ x: 806, y: 576 }], choir_ring: [{ x: 1176, y: 556 }] },
  },
  paradox_regent: {
    core: { x: 950, y: 544 },
    parts: {
      regent_decoy: [
        { x: 748, y: 520, scale: 0.7 },
        { x: 1156, y: 520, scale: 0.7 },
        { x: 760, y: 450, scale: 0.7 },
        { x: 1150, y: 450, scale: 0.7 },
      ],
    },
  },
  void_sovereign: {
    core: { x: 970, y: 520 },
    parts: {
      sov_anchor: [
        { x: 700, y: 456 },
        { x: 750, y: 574 },
        { x: 1180, y: 454 },
        { x: 1190, y: 574 },
      ],
      sov_arm: [
        { x: 752, y: 552 },
        { x: 1176, y: 556 },
      ],
      sov_head: [{ x: 790, y: 410 }],
    },
  },
};
export function foeLayout(s: BattleState, id: string): Spot {
  const a = s.actors.find(x => x.id === id)!,
    foes = s.actors.filter(x => x.side === 'enemy');
  const core = a.partOf ? s.actors.find(x => x.id === a.partOf)! : null;
  if (core) {
    const list = BOSS_FIELD[core.defId]?.parts[a.defId] ?? SUMMON,
      nth = foes.filter(x => x.partOf === core.id && x.defId === a.defId && x.slot < a.slot).length;
    return list[nth % list.length];
  }
  if (a.summoned) return SUMMON[foes.filter(x => x.summoned && x.slot < a.slot).length % SUMMON.length];
  const opening = foes.filter(x => !x.partOf && !x.summoned),
    field = opening.length === 1 ? BOSS_FIELD[a.defId] : undefined;
  if (field) return field.core;
  const line = LINE[Math.min(LINE.length, opening.length) - 1],
    spot = line[opening.findIndex(x => x.id === id) % line.length];
  return opening.length === 1 && ENEMIES[a.defId].boss ? { x: 930, y: 556 } : spot;
}
