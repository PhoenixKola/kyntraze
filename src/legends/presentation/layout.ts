/** Where everything stands on the 1280×720 duel stage. The Phaser holograms and the HTML cards share these anchors. Side 0 (you) is the near row, side 1 the far row. */
import type { Side } from '../core/types';

export const SW = 1280, SH = 720;
export const ROW = [{ x: 392, dx: 136, card: 478, scale: 1 }, { x: 432, dx: 126, card: 252, scale: 0.84 }] as const;
export const cardAt = (side: Side, slot: number) => ({ x: ROW[side].x + slot * ROW[side].dx, y: ROW[side].card, scale: ROW[side].scale });
/** the hologram's feet: just above the middle of its card */
export const feetAt = (side: Side, slot: number) => { const c = cardAt(side, slot); return { x: c.x, y: c.y - 10 * c.scale, scale: c.scale }; };
export const fieldAt = (side: Side) => (side === 0 ? { x: 240, y: 478, scale: 1 } : { x: 296, y: 252, scale: 0.84 });
export const deckAt = (side: Side) => (side === 0 ? { x: 1056, y: 478, scale: 1 } : { x: 1046, y: 252, scale: 0.84 });
export const coreAt = (side: Side) => (side === 0 ? { x: 88, y: 636 } : { x: 88, y: 74 });
/** where blows against a Core land: beside its orb, low enough for the number to stay on screen */
export const coreHit = (side: Side) => ({ x: coreAt(side).x + 60, y: coreAt(side).y + (side === 0 ? -10 : 34) });
export const CARD_W = 104, CARD_H = 134;
export const TEAM = [0xffb84a, 0x8f7bff] as const;
