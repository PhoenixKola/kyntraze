import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART } from '../../legends/content/artList';
import { CARD, CARDS, isStandard } from '../../legends/content/cards';

describe('card inventory', () => {
  const standard = CARDS.filter(c => isStandard(c.id));
  it('has exactly 144 deckable cards, eleven forms and five Overdrive states, none deckable', () => {
    expect(standard.length).toBe(144);
    const virtual = Object.values(CARD).filter(c => c.kind === 'form' || c.kind === 'overdrive');
    expect(virtual.filter(c => c.kind === 'form').length).toBe(11);
    expect(virtual.filter(c => c.kind === 'overdrive').length).toBe(5);
    for (const c of virtual) expect(isStandard(c.id), c.id).toBe(false);
  });
  it('gives every card an illustration that is listed and exists on disk', () => {
    for (const c of CARDS.filter(x => !x.id.startsWith('rule_'))) {
      expect(ART.has(c.id), `${c.id} is not in the art list`).toBe(true);
      expect(existsSync(`public/art/legends/cards/${c.id}.webp`), `${c.id}.webp missing`).toBe(true);
    }
  });
  it('lists no art that is missing from disk', () => {
    for (const a of ART)
      expect(existsSync(`public/art/legends/${a}.webp`) || existsSync(`public/art/legends/cards/${a}.webp`), `${a}.webp missing`).toBe(
        true,
      );
  });
  it('has unique ids and a rule text on every deckable card', () => {
    expect(new Set(CARDS.map(c => c.id)).size).toBe(CARDS.length);
    for (const c of standard) expect(c.text.trim().length, c.id).toBeGreaterThan(0);
  });
});
