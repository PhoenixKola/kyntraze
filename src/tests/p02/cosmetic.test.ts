// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { GROWTH_GEOMETRY, STAGE1_GEOMETRY, frameStyle, growthSheet, viewerLook, viewerLooks } from '../../bonds/cosmetic';
import { BOND_KEY, blankBond, blankProfile, saveBond } from '../../bonds/profile';
import { MODE_CAPS, bondDefs, type BondStage } from '../../bonds/model';
import { FAM_ART, withGrowth, type ArtTables } from '../../convergence/presentation/art';
import { mentorOfTrial } from '../../beasts/ui/mentor';
import { ECHO_LINKS } from '../../beasts/content/echoes';
import { SPECIES_BY_ID } from '../../beasts/content/species';

/** labelled fixture: a bond profile that owns a stage and chose a look, written the way the real profile store writes it */
function owns(looks: Record<string, BondStage>) {
  const p = blankProfile();
  for (const [c, look] of Object.entries(looks))
    p.c[c] = {
      ...blankBond(),
      stage: look,
      look,
      trials: look >= 2 ? { A: true, B: true, ...(look >= 3 ? { D: true, E: true } : {}) } : {},
    };
  saveBond(p);
}
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    store.set(k, v);
  },
  removeItem: (k: string) => {
    store.delete(k);
  },
  clear: () => store.clear(),
};
beforeEach(() => {
  store.clear();
});

describe('P02 C2: the shared growth-look adapter', () => {
  it('its geometry tables equal the shipped manifest, and every Stage II / III sheet it names exists', () => {
    const m = JSON.parse(readFileSync('public/art/fam/manifest.json', 'utf8')) as Record<string, object>;
    for (const [k, g] of Object.entries(GROWTH_GEOMETRY)) expect(g, k).toEqual(m[k]);
    for (const [k, g] of Object.entries(STAGE1_GEOMETRY)) expect(g, k).toEqual(m[k]);
    for (const d of bondDefs())
      for (const st of [2, 3] as const)
        for (let f = 0; f < 4; f++) {
          const g = growthSheet(d.companion, st, f)!;
          expect(existsSync(join('public', g.path)), g.path).toBe(true);
        }
  });
  it('Stage I and companions without growth return null, so every mode keeps its original art; forms are clamped to the drawn set', () => {
    expect(growthSheet('dragon', 1, 0)).toBeNull();
    expect(growthSheet('nobody', 3, 0)).toBeNull();
    expect(growthSheet('fox', 3, 9)!.path).toBe('art/fam/fox_s3_f2.webp');
    expect(growthSheet('dragon', 2, 3)!.path).toBe('art/fam/dragon_s2_f3.webp');
  });
  it("the viewer look comes from this device's profile, never above the owned stage, and is read in one pass", () => {
    expect(viewerLook('dragon')).toBe(1);
    owns({ dragon: 3, phoenix: 2 });
    expect(viewerLook('dragon')).toBe(3);
    expect(viewerLooks(['dragon', 'phoenix', 'fox'])).toEqual({ dragon: 3, phoenix: 2, fox: 1 });
    const p = JSON.parse(localStorage.getItem(BOND_KEY)!);
    p.c.fox = { ...blankBond(), stage: 1, look: 3 };
    localStorage.setItem(BOND_KEY, JSON.stringify(p));
    expect(viewerLook('fox')).toBe(1); // a look above the owned stage is never drawn
  });
  it('frame styles address one cell of the sheet grid', () => {
    expect(frameStyle('u.webp', { cols: 4, rows: 4 }, 0).backgroundPosition).toBe('0% 0%');
    expect(frameStyle('u.webp', { cols: 4, rows: 3 }, 5).backgroundPosition).toBe('33.33333333333333% 50%');
  });
});

describe('P02 C2: per-mode adapters are presentation only', () => {
  it('Convergence: a chosen growth swaps only the familiar sheet geometry and stands on its own feet; every other table is untouched', () => {
    const t: ArtTables = { heroes: {}, forms: {}, foes: { ...FAM_ART, slime: FAM_ART['fam-dragon'] } };
    const none = withGrowth(t, {});
    expect(none.art.foes).toEqual(t.foes);
    expect(none.famUrl('fam-dragon', 0)).toContain('art/fam/dragon_f0.webp');
    const g = withGrowth(t, { dragon: 3 }),
      a = g.art.foes['fam-dragon'],
      s3 = GROWTH_GEOMETRY.dragon_s3,
      base = FAM_ART['fam-dragon'];
    expect([a.fw, a.fh, a.count, a.frames]).toEqual([s3.fw, s3.fh, base.count, base.frames]);
    expect(a.hover).toBe(base.hover);
    expect(a.oy * a.fh).toBeGreaterThan(s3.py); // it stands on its feet, not on the middle of its body
    expect(g.famUrl('fam-dragon', 2)).toContain('art/fam/dragon_s3_f2.webp');
    expect(g.art.foes.slime).toBe(t.foes.slime);
    expect(t.foes['fam-dragon']).toBe(base); // the shared tables are not mutated
  });
  it('Beasts: a legendary trial shows the linked companion as a mentor in the chosen body; the echo species is never changed', () => {
    const before = JSON.stringify(ECHO_LINKS.map(l => SPECIES_BY_ID[l.species]));
    expect(mentorOfTrial('trial_solar')!.url).toContain('art/fam/dragon_f0.webp');
    expect(mentorOfTrial('trial_solar')!.stage).toBe(1);
    owns({ dragon: 2, orvath: 3 });
    const m = mentorOfTrial('trial_solar')!;
    expect(m.url).toContain('dragon_s2_f0.webp');
    expect(m.name).toBe('Radiant Wyrm');
    expect(m.rows).toBe(4);
    expect(mentorOfTrial('trial_weight')!.url).toContain('orvath_s3_f0.webp');
    expect(mentorOfTrial('not_a_trial')).toBeNull();
    expect(JSON.stringify(ECHO_LINKS.map(l => SPECIES_BY_ID[l.species]))).toBe(before);
  });
  it('MODE_CAPS is truthful: every mode that claims an in-play look actually reads the shared look, and viewer-local modes never put it on the wire', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap(f => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
      });
    const reads = (dir: string) => files(dir).some(f => /bonds\/(cosmetic|runtime)'/.test(readFileSync(f, 'utf8')));
    const where: Record<string, string> = {
      tactics: 'src/tactics',
      legends: 'src/legends',
      convergence: 'src/convergence',
      beasts: 'src/beasts',
      arena: 'src/arena',
      nexus: 'src/nexus',
      rush: 'src/game',
    };
    for (const [m, c] of Object.entries(MODE_CAPS)) {
      if (c.cosmeticInPlay) expect(reads(where[m]), m).toBe(true);
      expect(c.where.length, m).toBeGreaterThan(5);
    }
    for (const m of ['legends', 'convergence', 'beasts', 'arena']) {
      expect(MODE_CAPS[m as keyof typeof MODE_CAPS].viewerLocal).toBe(true);
      for (const f of files(`src/${m}/net`).concat(files(`src/${m}/core`)))
        expect(readFileSync(f, 'utf8'), f).not.toMatch(/bonds\/(cosmetic|runtime|profile)/);
    }
    expect(
      Object.entries(MODE_CAPS)
        .filter(([, c]) => c.bondArts)
        .map(([m]) => m),
    ).toEqual(['rush']);
  });
});
