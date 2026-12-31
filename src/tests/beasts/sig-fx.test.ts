import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MOVE } from '../../beasts/content/moves';
import { SPECIES } from '../../beasts/content/species';
import { SIGNATURE_FX } from '../../beasts/ui/sigFx';

const css = ['day', 'night', 'rift'].map(n => readFileSync(`src/beasts/css/signatures-${n}.css`, 'utf8')).join('\n');
const sigs = Object.values(MOVE)
  .filter(m => m.signature)
  .map(m => m.id);

describe('Beasts signature effects', () => {
  it('every signature technique has its own composed effect and stylesheet', () => {
    expect(sigs.length).toBe(23);
    for (const id of sigs) {
      expect(SIGNATURE_FX, id).toContain(id);
      expect(css, id).toContain(`.sig-${id} `);
    }
    for (const id of SIGNATURE_FX) expect(sigs, `${id} is not a signature`).toContain(id);
  });
  it('every signature has an owner species', () => {
    for (const id of sigs)
      expect(
        SPECIES.some(s => s.signature === id),
        id,
      ).toBe(true);
  });
  it('every effect animation scales with battle speed', () => {
    const anims = [...css.matchAll(/animation:\s*([^;]+);/g)].map(m => m[1]).filter(a => !/^none/.test(a));
    for (const a of anims) for (const part of a.split(/,(?![^(]*\))/)) expect(part, part).toMatch(/var\(--u\)/);
  });
});
