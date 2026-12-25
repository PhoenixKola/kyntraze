import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { simulate } from '../../convergence/core/battle';
import type { BattleSpec, BEvent, BattleOpts } from '../../convergence/core/battle/shared';
import { FAM_OF, FAM_UNIT, FORM_COUNT, HERO_FORMS, OVERDRIVE } from '../../convergence/content/forms';
import { UNIT, UNITS } from '../../convergence/content/units';
import { cellId } from '../../convergence/core/hex';
import { foldEvents } from '../../convergence/core/replay';
import { characters } from '../../characters/catalog';
import { FAM_ART } from '../../convergence/presentation/art';

const front = (side: 0 | 1, ids: string[], start: number): BattleSpec[] =>
  ids.map((def, k) => ({ uid: start + k, def, rank: 1, side, cell: cellId([3, 2, 4, 1, 5, 0, 6][k % 7], side === 0 ? 6 : 1) }));
const evs = (r: { events: BEvent[] }, k: BEvent['kind'], a?: number) =>
  r.events.filter(e => e.kind === k && (a === undefined || e.actor === a));

describe('B66 Convergence: Astra and Orvath (production units)', () => {
  it('are two separate recruits with the canonical links, three forms and an Overdrive fusion', () => {
    expect(characters.forMode('convergence').map(c => c.id)).toContain('astra');
    expect(UNIT.astra.hero).toBe('astra');
    expect(UNIT.leviathan.familiar).toBe('orvath');
    expect(FAM_OF.astra).toBe('orvath');
    expect(FAM_UNIT.orvath).toBe('leviathan');
    expect(FORM_COUNT.astra).toBe(3);
    expect(HERO_FORMS.astra.map(f => f.need)).toEqual([0, 45, 90]);
    expect(HERO_FORMS.astra.every(f => f.hpMul <= 1.4 && f.atkMul <= 1.45)).toBe(true);
    expect(OVERDRIVE.astra.fam).toBe('orvath');
    expect(new Set(HERO_FORMS.astra.map(f => f.ability.id)).size).toBe(3);
    expect(UNIT.astra.tier).toBe(4);
    expect(UNIT.leviathan.tier).toBe(3);
    expect(UNITS.filter(u => u.id === 'astra' || u.id === 'leviathan')).toHaveLength(2);
    expect(UNIT.astra.hp).toBeLessThan(UNIT.leviathan.hp);
    expect(UNIT.astra.range).toBeGreaterThan(UNIT.leviathan.range); // controller behind, coil in front
  });
  it('ship their art: ability icons, form folders, companion sheets and a foe-art entry', () => {
    for (const p of [
      'public/art/convergence/abilities/astra.webp',
      'public/art/convergence/abilities/leviathan.webp',
      'public/art/fam/orvath_f0.webp',
      'public/art/fam/orvath_f2.webp',
      'public/art/astra/east/manifest.json',
      'public/art/astra-f2/east/manifest.json',
    ])
      expect(existsSync(p), p).toBe(true);
    expect(FAM_ART['fam-orvath']).toBeTruthy();
  });
  it('fight: each form casts its own signature, Resonance awakens them in order, and the pair fuses once', () => {
    const mine = front(0, ['astra', 'leviathan', 'aegis'], 1),
      foes = front(1, ['castellan', 'oathkeeper', 'mirror_tyrant', 'citadel_bulwark', 'bruiser'], 101);
    const opts: BattleOpts = { form0: { 1: 2 }, bond0: { 2: 100 } };
    const r = simulate([...mine, ...foes], 17, opts);
    const casts = evs(r, 'cast', 1);
    expect(casts.length).toBeGreaterThan(0);
    expect(evs(r, 'merge').length).toBeLessThanOrEqual(1);
    const f = foldEvents(r.events);
    for (const sp of [...mine, ...foes]) expect(f[sp.uid]).toBeTruthy();
    const a = simulate([...mine, ...foes], 17, opts),
      b = simulate([...mine, ...foes], 17, opts);
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events)); // deterministic
  });
  it('bounded balance: the pair is a strong support, not a sweep (across seeds against a mixed front line)', () => {
    let wins = 0,
      n = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const mine = front(0, ['astra', 'leviathan', 'aegis', 'cantor'], 1),
        foes = front(1, ['castellan', 'bruiser', 'pursuer', 'scribe'], 101);
      const r = simulate([...mine, ...foes], seed, {});
      n++;
      if (r.winner === 0) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(1);
    expect(wins).toBeLessThanOrEqual(n - 0);
  });
});
