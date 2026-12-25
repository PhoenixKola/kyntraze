import { describe, expect, it } from 'vitest';
import { HAND, SW, SH, TURN, cardAt, coreAt, deckAt, fieldAt } from '../../legends/presentation/layout';
import { arrow, dropCard, fan, type DropAsk } from '../../legends/ui/tableMath';
import { RULES } from '../../legends/core/types';

const ask = (over: Partial<DropAsk>): DropAsk => ({
  over: null,
  at: { x: 640, y: 420 },
  slots: new Set(),
  targets: [],
  needSlot: false,
  needTarget: false,
  ...over,
});

describe('the hand', () => {
  it('fans evenly around its middle and never reaches the medallion or the turn button, up to a full hand', () => {
    for (let n = 1; n <= RULES.handMax; n++) {
      const cards = Array.from({ length: n }, (_, i) => fan(i, n)),
        first = cards[0],
        last = cards[n - 1];
      expect((first.x + last.x + HAND.w) / 2).toBeCloseTo(HAND.x);
      expect(first.tilt).toBeCloseTo(-last.tilt);
      expect(first.y).toBeCloseTo(last.y);
      expect(first.x).toBeGreaterThan(300);
      expect(last.x + HAND.w).toBeLessThan(1072);
      for (const c of cards) expect(SH - c.y).toBeGreaterThan(HAND.h * 0.7);
      for (let i = 1; i < n; i++) expect(cards[i].x - cards[i - 1].x).toBeGreaterThan(HAND.w * 0.55);
    }
  });
  it('keeps every board anchor on the stage and clear of the turn button', () => {
    for (const side of [0, 1] as const)
      for (const p of [...Array.from({ length: RULES.slots }, (_, i) => cardAt(side, i)), fieldAt(side), deckAt(side), coreAt(side)]) {
        expect(p.x).toBeGreaterThan(60);
        expect(p.x).toBeLessThan(TURN.x - TURN.w / 2 - 20);
        expect(p.y).toBeLessThan(SH);
        expect(p.x).toBeLessThan(SW);
      }
  });
});

describe('dropping a dragged card', () => {
  it('puts a unit on the slot under the pointer, or on the nearest free one', () => {
    const slots = new Set([3, 4]);
    expect(dropCard(ask({ needSlot: true, slots, over: 'slot:4' }))).toEqual({ kind: 'slot', slot: 4 });
    expect(dropCard(ask({ needSlot: true, slots, at: { x: cardAt(0, 3).x - 60, y: 430 } }))).toEqual({ kind: 'slot', slot: 3 });
    expect(dropCard(ask({ needSlot: true, slots, at: { x: cardAt(0, 0).x, y: 430 } })).kind).toBe('back');
  });
  it('gives the card back when it is let go over the hand or the far side', () => {
    expect(dropCard(ask({ needSlot: true, slots: new Set([2]), at: { x: 640, y: 640 } })).kind).toBe('back');
    expect(dropCard(ask({ needSlot: true, slots: new Set([2]), at: { x: 640, y: 120 } })).kind).toBe('back');
    expect(dropCard(ask({ at: { x: 640, y: 640 } })).kind).toBe('back');
  });
  it('casts a Technique by leaving the hand, and aims one that needs a target', () => {
    expect(dropCard(ask({})).kind).toBe('cast');
    expect(dropCard(ask({ needTarget: true, targets: ['u:7'], over: 'u:7' }))).toEqual({ kind: 'target', ref: 'u:7' });
    expect(dropCard(ask({ needTarget: true, targets: ['u:7'], over: 'u:9' })).kind).toBe('aim');
  });
});

describe('arrows', () => {
  it('end exactly on their target in every direction and disappear when there is no room', () => {
    for (const to of [
      { x: 200, y: 90 },
      { x: 900, y: 230 },
      { x: 640, y: 100 },
      { x: 640, y: 700 },
      { x: 100, y: 420 },
    ]) {
      const d = arrow({ x: 640, y: 420 }, to);
      expect(d).not.toMatch(/NaN|Infinity/);
      expect(d).toContain(`L ${to.x.toFixed(1)} ${to.y.toFixed(1)}`);
      expect(d.endsWith('Z')).toBe(true);
    }
    expect(arrow({ x: 10, y: 10 }, { x: 14, y: 12 })).toBe('');
  });
});
