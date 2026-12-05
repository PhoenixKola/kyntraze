import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD, CARDS } from '../../legends/content/cards';
import { blankSave, validate } from '../../legends/save/save';
import { BOSSES, FAMILY_FX, SHOWPIECES } from '../../legends/presentation/kits';
import { fxFiles } from '../../tactics/presentation/choreo';
import { ANIM_FRAMES, ANIM_RANGES, CREATURE_ANIMS } from '../../legends/content/creatureAnims';

describe('creature animation frames', () => {
  it('exist for every creature card, in frames the sheet can hold', () => {
    for (const c of CARDS) { if (c.actor?.kind !== 'foe' || (c.actor as { own?: boolean }).own) continue; const m = CREATURE_ANIMS[c.actor.art]; expect(m, c.id).toBeTruthy(); expect(existsSync(`public/art/legends/anim/${c.actor.art}.webp`)).toBe(true); expect(m.ox > 0 && m.ox < 1 && m.oy > 0 && m.oy <= 1).toBe(true); }
    expect(ANIM_RANGES.fall[1]).toBe(ANIM_FRAMES - 1);
  });
});

describe('B47 showpieces', () => {
  it('name real cards and shipped effect art, covering all six pairs and every boss follower', () => {
    for (const id of Object.keys(SHOWPIECES)) expect(CARD[id]?.kind, id).toBe('technique');
    expect(CARDS.filter(c => c.boost?.with).every(c => SHOWPIECES[c.id])).toBe(true);
    const bossArt = ['warden', 'seraph', 'castellan', 'regent', 'oathkeeper', 'mirror_tyrant', 'chronophage', 'hollow_choir', 'sovereign'];
    expect(CARDS.filter(c => c.actor?.kind === 'foe' && bossArt.includes(c.actor.art)).map(c => c.id).sort()).toEqual(Object.keys(BOSSES).sort());
    for (const key of [...Object.values(BOSSES).flatMap(b => [b.fx, b.ground]), ...Object.values(FAMILY_FX)]) { expect(fxFiles(key).length, key).toBeGreaterThan(0); for (const [, path] of fxFiles(key)) expect(existsSync(`public/${path}`), path).toBe(true); }
  });
  it('keeps the effect volume in the save and repairs a bad one', () => {
    expect(blankSave().settings.volume).toBe('full'); expect(validate({ ...blankSave(), settings: { volume: 'half' } })!.settings.volume).toBe('half'); expect(validate({ ...blankSave(), settings: { volume: 11 } })!.settings.volume).toBe('full');
  });
});
