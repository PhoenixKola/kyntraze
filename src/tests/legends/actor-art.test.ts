import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD } from '../../legends/content/cards';
import { CREATURE_ANIMS } from '../../legends/content/creatureAnims';
import { OWN_ART_TABLE } from '../../legends/content/ownArt';
import { FOE_ART } from '../../tactics/presentation/foeArt';

/** P04 M4: no unit on the Legends table is a single painted frame; every one has its own wind-up, strike and recoil poses and the idle/cast/recoil/fall loops */
describe('Legends unit actors', () => {
  const foes = [...new Set(Object.values(CARD).flatMap(c => (c.actor?.kind === 'foe' ? [c.actor] : [])).map(a => JSON.stringify({ art: a.art, own: !!(a as { own?: boolean }).own })))].map(s => JSON.parse(s) as { art: string; own: boolean });
  it('covers every unit actor', () => { expect(foes.length).toBeGreaterThanOrEqual(37); });
  for (const { art, own } of foes) it(`${art} has authored poses and loops`, () => {
    const m = FOE_ART[art] ?? OWN_ART_TABLE[art];
    expect(m, art).toBeDefined();
    expect(m.count, art).toBeGreaterThan(1);
    expect(new Set([m.frames.idle, m.frames.windup, m.frames.hurt]).size, art).toBe(3);
    expect(m.frames.strike, art).not.toBe(m.frames.idle);
    expect(CREATURE_ANIMS[art], art).toBeDefined();
    expect(existsSync(`public/art/legends/anim/${art}.webp`), art).toBe(true);
    if (own) expect(existsSync(`public/art/legends/foe/${art}.webp`), art).toBe(true);
  });
});
