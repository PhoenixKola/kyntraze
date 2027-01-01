/** Where everything stands on the 1280×720 duel stage. The Phaser cards and the HTML controls share these anchors. Side 0 (you) is the near row, side 1 the far row. */
import type { Side } from '../core/types';

export const SW = 1280,
  SH = 720;
/** the glowing line painted across every table */
export const MID = 331;
export const ROW = [
  { x: 332, dx: 154, card: 426, scale: 1 },
  { x: 364, dx: 138, card: 226, scale: 0.9 },
] as const;
export const cardAt = (side: Side, slot: number) => ({ x: ROW[side].x + slot * ROW[side].dx, y: ROW[side].card, scale: ROW[side].scale });
/** where ground effects of a slot are centred: the lower half of its card */
export const feetAt = (side: Side, slot: number) => {
  const c = cardAt(side, slot);
  return { x: c.x, y: c.y + 26 * c.scale, scale: c.scale };
};
export const fieldAt = (side: Side) => (side === 0 ? { x: 204, y: 426, scale: 0.8 } : { x: 246, y: 226, scale: 0.72 });
export const deckAt = (side: Side) => (side === 0 ? { x: 1072, y: 426, scale: 0.8 } : { x: 1034, y: 226, scale: 0.72 });
/** where a drawn card is held up before it goes to its hand */
export const DRAW_AT = [
  { x: 900, y: 372 },
  { x: 900, y: 226 },
] as const;
/** the middle of each player's portrait medallion */
export const coreAt = (side: Side) => (side === 0 ? { x: 92, y: 606 } : { x: 92, y: 88 });
/** where blows against a Core land: beside its medallion, low enough for the number to stay on screen */
export const coreHit = (side: Side) => ({ x: coreAt(side).x + 84, y: coreAt(side).y + (side === 0 ? -30 : 44) });
export const CARD_W = 122,
  CARD_H = 166;
export const TEAM = [0xffb84a, 0x8f7bff] as const;

/** the hand: the middle of its fan, the size of a tucked card, and the line above which a dragged card is on the table */
export const HAND = { x: 686, top: 546, w: 138, h: 193, span: 556, gap: 110, line: 512 } as const;
export const TURN = { x: 1202, y: 331, w: 152 } as const;
