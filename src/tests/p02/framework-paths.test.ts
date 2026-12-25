// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { characters } from '../../characters/catalog';
import { companionBody, companionFxPath, crestPath, fusionArtPath, portraitPath } from '../../characters/resolve';

/* P02 E: the Rush renderer and HUD now ask the registry for companion effect / fusion / body sheets and HUD portraits instead of building them from
   ids. For the five shipped heroes every resolved path must equal what the old id-built path was, and the file must exist. */
const pub = (p: string) => existsSync(`public/${p}`);
describe('P02 E: registry-resolved art paths equal the shipped id-built paths', () => {
  for (const c of characters.published)
    it(`${c.id}: companion fx, fusion and body sheets`, () => {
      const id = c.companion.id;
      c.forms.forEach((_, f) => {
        for (const k of ['shot', 'burst', 'sigil']) {
          const p = companionFxPath(c.id, f, k);
          expect(p).toBe(`art/fam/fx_${id}_f${f}_${k}.webp`);
          expect(pub(p), p).toBe(true);
        }
        const b = companionBody(c.id, f);
        expect(b).toEqual({ url: `art/fam/${id}_f${f}.webp`, manifest: id });
        expect(pub(b.url), b.url).toBe(true);
      });
      for (const k of ['wrap', 'crest', 'flare']) {
        const p = fusionArtPath(c.id, k as 'wrap');
        expect(p).toBe(`art/fam/fuse_${id}_${k}.webp`);
        expect(pub(p), p).toBe(true);
      }
    });
  for (const c of characters.published.filter(h => h.id !== 'kai'))
    it(`${c.id}: HUD portrait per form and crest`, () => {
      c.forms.forEach((f, i) => {
        const p = portraitPath(c.id, f.stage);
        expect(p).toBe(`ui/heroes/${c.id}-portrait-${i === 0 ? 'base' : i === 1 ? 'f1' : 'f2'}.webp`);
        expect(pub(p), p).toBe(true);
      });
      expect(crestPath(c.id)).toBe(`ui/heroes/${c.id}-crest-base.webp`);
      expect(pub(crestPath(c.id).replace('-crest-base', '-crest-form'))).toBe(true);
    });
});
