import { describe, expect, it } from 'vitest';
import { flat } from '../sourceText';
import { readFileSync } from 'node:fs';
import { MOVES } from '../../beasts/content/moves';

const css = readFileSync('src/beasts/fam.css', 'utf8').replace(/\r\n/g, '\n');
const battle = readFileSync('src/beasts/ui/battle/usePlayback.ts', 'utf8');

describe('Beasts move-family effects', () => {
  it('every family and every status mark has a stylesheet', () => {
    for (const f of ['rush', 'hex', 'mark', 'ward', 'guard', 'drain', 'surge', 'sap', 'whiff', 'recoil'])
      expect(css, f).toContain(`.fam-${f}`);
    for (const piece of ['tongue', 'coil', 'reticle', 'orbit', 'seal', 'bed']) expect(css, piece).toContain(`.fam-mark .${piece}`);
    for (const aff of ['flame', 'tide', 'verdant', 'stone', 'storm', 'umbral', 'neutral']) expect(css, aff).toContain(`.fam-rush.a-${aff}`);
  });
  it('every animation runs on the battle speed', () => {
    const lines = [...flat(css).matchAll(/animation:[^;}]*/g)].map(m => m[0]).filter(l => !/animation: none/.test(l));
    expect(lines.length).toBeGreaterThan(10);
    for (const l of lines) expect(l, l.slice(0, 80)).toMatch(/var\(--u\)/);
  });
  it('the lane reads its own angle variable, not the app-wide registered --ang', () => {
    expect(css).toMatch(/\.lane \{[^}]*rotate: var\(--fa\)/);
    expect(css).not.toMatch(/var\(--ang\)/);
  });
  it('status techniques never draw an attack path: physical moves rush, status moves only hex or aura', () => {
    const use = battle.slice(battle.indexOf("if (mv.cat === 'status') {"), battle.indexOf("else if (mv.cat === 'spirit')"));
    expect(use).toContain("fam('hex'");
    expect(use).toContain("else if (mv.cat === 'phys') fam('rush'");
    expect(use.slice(0, use.indexOf("else if (mv.cat === 'phys')"))).not.toContain("fam('rush'");
    const statusFoe = MOVES.filter(
      m =>
        m.cat === 'status' &&
        !m.signature &&
        m.effects.some(e => (e.k === 'inflict' && e.to === 'foe') || (e.k === 'energy' && e.to === 'foe')),
    );
    expect(statusFoe.map(m => m.id).sort()).toEqual([
      'bramble_snare',
      'dread_whisper',
      'gravitic_anchor',
      'smolder',
      'squall_veil',
      'umbra_snare',
    ]);
  });
});
