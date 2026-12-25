import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { PRODUCTION } from '../../characters/catalog';
import { createRegistry } from '../../characters/registry';
import { provideRegistry } from '../../characters/resolve';
import { validateDefs } from '../../characters/validate';
import { verifyAssets } from '../../characters/verify.node';
import { ACCENT_BEATS, type CharacterDef, type FormDef } from '../../characters/model';
import { accentKeys, accentLook, beatKeys, coreFxFolder, coreKey, coreUrl, elementLook, hasAccents } from '../../presentation/accents';
import { coreFxFolder as rushFolder } from '../../game/render/coreFx';
import { accent } from '../../tactics/presentation/accents';
import type { BattleScene } from '../../tactics/presentation/BattleScene';
import type { HeroView } from '../../tactics/presentation/views';
import { fixtureHero } from './fixtures';

/* the mapping every mode used before the descriptors moved into the character packages (P04 shipped state) */
const OLD_FOLDER: Record<string, string[]> = {
  kai: ['core-kai', 'core-kai-f1', 'core-kai-f1', 'core-kai-f3'],
  ren: ['core-ren', 'core-ren-f1', 'core-ren-f2'],
  vex: ['core-vex', 'core-vex-f1', 'core-vex-f2'],
  sora: ['core-sora', 'core-sora', 'core-sora'],
  astra: ['core-astra', 'core-astra-f1', 'core-astra'],
};
const OLD_PICK: Record<string, Record<string, string>> = {
  kai: { contact: 'spark', heavy: 'nova', finish: 'head', cast: 'muzzle', gather: 'gather', ground: 'nova' },
  ren: { contact: 'claw', heavy: 'smash', finish: 'flare', cast: 'jab', gather: 'embers', ground: 'shock' },
  sora: { contact: 'shards', heavy: 'star', finish: 'pillar', cast: 'feather', gather: 'sigil', ground: 'ring' },
  vex: { contact: 'cut', heavy: 'flash', finish: 'shards', cast: 'wisp', gather: 'sigil', ground: 'ripple' },
  astra: { contact: 'blade', heavy: 'implode', finish: 'burst', cast: 'streak', gather: 'inflow', ground: 'vortex' },
};
const OLD_FLAT = new Set(['nova', 'shock', 'ring', 'ripple', 'vortex', 'sigil', 'cyclone', 'halo']),
  OLD_RISE = new Set(['pillar', 'flare']);

const form = (id: string, name: string, tier: FormDef['tier'], stage: number): FormDef => ({
  id: `${id}.${name}`,
  name,
  tier,
  stage,
  animFolder: 'sora',
  portrait: 'ui/kai-portrait-base.png',
  accent: '#33ccaa',
});
/** five forms with non-contiguous stages and borrowed folders under other heroes' names: nothing may assume `core-<id>` or three forms */
const accentHero: CharacterDef = {
  ...fixtureHero,
  id: 'fixture-accent',
  order: 97,
  status: 'published',
  forms: [
    form('fixture-accent', 'base', 'base', 0),
    form('fixture-accent', 'first', 'normal', 1),
    form('fixture-accent', 'second', 'special', 2),
    form('fixture-accent', 'third', 'special', 4),
    form('fixture-accent', 'final', 'epic', 7),
  ],
  companion: {
    ...fixtureHero.companion,
    id: 'fixture-accent-pet',
    appearances: ['base', 'first', 'second', 'third', 'final'].map(n => ({
      form: `fixture-accent.${n}`,
      sheet: 'phoenix_f0',
      accent: 1,
      edge: 2,
    })),
  },
  fusion: { ...fixtureHero.fusion, id: 'fixture-accent-fusion' },
  abilities: ['fixture-accent.zap'],
  presentation: {
    accents: {
      folders: ['core-vex-f1', 'core-vex'],
      byForm: [1, 1, 0, 1, 0],
      names: ['halo', 'aegis', 'flash', 'shards', 'sigil', 'wisp', 'cut', 'ripple'],
      beats: { contact: 'cut', heavy: 'flash', finish: 'shards', cast: 'wisp', gather: 'sigil', ground: 'ripple' },
      flat: ['ripple', 'sigil'],
      rise: ['shards'],
    },
  },
};
const bare: CharacterDef = {
  ...accentHero,
  id: 'fixture-plain',
  order: 98,
  companion: {
    ...accentHero.companion,
    id: 'fixture-plain-pet',
    appearances: accentHero.companion.appearances.map(a => ({ ...a, form: a.form.replace('fixture-accent', 'fixture-plain') })),
  },
  forms: accentHero.forms.map(f => ({ ...f, id: f.id.replace('fixture-accent', 'fixture-plain') })),
  fusion: { ...fixtureHero.fusion, id: 'fixture-plain-fusion' },
  abilities: ['fixture-plain.zap'],
  presentation: undefined,
};

let undo: (() => void) | null = null;
afterEach(() => {
  undo?.();
  undo = null;
});
const withFixtures = () => {
  undo = provideRegistry(createRegistry([...PRODUCTION, accentHero, bare]) as never);
};

describe('P04 shared accent descriptors', () => {
  it('reproduce the shipped per-hero folders, beats and footprints exactly', () => {
    for (const [hero, folders] of Object.entries(OLD_FOLDER))
      folders.forEach((f, stage) => {
        expect(coreFxFolder(hero, stage), `${hero} ${stage}`).toBe(f);
        expect(rushFolder(hero, stage)).toBe(f);
      });
    for (const [hero, pick] of Object.entries(OLD_PICK))
      for (const b of ACCENT_BEATS) {
        const l = accentLook(hero, b)!;
        expect(l.name).toBe(pick[b]);
        expect(l.flat).toBe(OLD_FLAT.has(l.name));
        expect(l.rise).toBe(OLD_RISE.has(l.name));
      }
    expect(coreKey('ren', 2, 'claw')).toBe('p3/core-ren-f2.claw');
    expect(coreUrl('p3/core-ren-f2.claw')).toBe('art/fx/p03/core-ren-f2/claw.png');
    expect(accentKeys('sora', [0, 1, 2])).toHaveLength(8); // three forms share one folder: loaded once
    expect(accentKeys('kai', [1, 2])).toEqual(accentKeys('kai', [1]));
    expect(beatKeys('vex', [1]).every(k => k.startsWith('p3/core-vex-f1.'))).toBe(true);
  });
  it('every production descriptor validates and every promised accent file exists on disk', () => {
    expect(validateDefs(PRODUCTION)).toEqual([]);
    expect(verifyAssets(PRODUCTION).filter(i => i.where.startsWith('accent'))).toEqual([]);
    for (const c of PRODUCTION) expect(hasAccents(c.id), c.id).toBe(true);
  });
  it("an incomplete descriptor is refused with the field named, not drawn with another hero's art", () => {
    const bad = {
      ...accentHero,
      presentation: {
        accents: {
          ...accentHero.presentation!.accents!,
          byForm: [0, 1],
          beats: { ...accentHero.presentation!.accents!.beats, heavy: 'meteor' },
        },
      },
    };
    const where = validateDefs([bad]).map(i => i.where);
    expect(where).toContain('presentation.accents.byForm');
    expect(where).toContain('presentation.accents.beats.heavy');
  });
  it('a registered fixture with alternate folders and five non-contiguous stages resolves through the shared module', () => {
    withFixtures();
    expect(validateDefs([accentHero])).toEqual([]);
    expect([0, 1, 2, 4, 7].map(s => coreFxFolder('fixture-accent', s))).toEqual([
      'core-vex',
      'core-vex',
      'core-vex-f1',
      'core-vex',
      'core-vex-f1',
    ]);
    expect(coreFxFolder('fixture-accent', 9)).toBe('core-vex-f1'); // past the last stage: the last form, never another hero
    expect(accentKeys('fixture-accent', [0, 1, 2, 4, 7])).toHaveLength(16);
    expect(elementLook('fixture-accent', 'shards')).toEqual({ name: 'shards', flat: false, rise: true });
    expect(accentLook('fixture-accent', 'ground')).toEqual({ name: 'ripple', flat: true, rise: false });
    expect(verifyAssets([accentHero]).filter(i => i.where.startsWith('accent'))).toEqual([]);
  });
  it('a hero without accent metadata gets a neutral presentation: no look, no keys, and the Tactics adapter draws nothing', () => {
    withFixtures();
    expect(hasAccents('fixture-plain')).toBe(false);
    expect(accentLook('fixture-plain', 'contact')).toBeNull();
    expect(coreKey('fixture-plain', 0, 'cut')).toBeNull();
    expect(accentKeys('fixture-plain', [0, 1])).toEqual([]);
    expect(beatKeys('fixture-plain', [0])).toEqual([]);
    expect(rushFolder('fixture-plain', 0)).toBe('core-fixture-plain');
    const { sc, drawn } = fakeScene(false);
    accent(sc, view('fixture-plain', 0), 'contact', { x: 0, y: 0 }, 100);
    expect(drawn).toEqual([]);
  });
  it("the real Tactics adapter draws the fixture's own element for its form, and drops the gathering under reduced effects", () => {
    withFixtures();
    const a = fakeScene(false);
    accent(a.sc, view('fixture-accent', 2), 'contact', { x: 10, y: 20 }, 100);
    accent(a.sc, view('fixture-accent', 4), 'ground', { x: 0, y: 0 }, 100);
    accent(a.sc, view('fixture-accent', 4), 'gather', { x: 0, y: 0 }, 100);
    expect(a.drawn).toEqual(['p3/core-vex-f1.cut', 'p3/core-vex.ripple', 'p3/core-vex.sigil']);
    const r = fakeScene(true);
    accent(r.sc, view('fixture-accent', 4), 'gather', { x: 0, y: 0 }, 100);
    expect(r.drawn).toEqual([]);
  });
});

function view(hero: string, form: number) {
  return { hero, form } as unknown as HeroView;
}
function fakeScene(reducedEffects: boolean) {
  const drawn: string[] = [];
  const im = {
    scaleX: 1,
    scaleY: 1,
    setFlipX() {
      return im;
    },
    destroy() {},
  };
  const sc = {
    reducedEffects,
    textures: { exists: (k: string) => k.startsWith('p3/') },
    fx: {
      img: (k: string) => {
        drawn.push(k);
        return im;
      },
    },
    tweens: { add: () => undefined },
    T: (ms: number) => ms,
  } as unknown as BattleScene;
  return { sc, drawn };
}

/* The neutral module must stay neutral: walk its real (non-type) import graph and the three consumers' direct imports. */
const SRC = resolve(__dirname, '../..');
function imports(file: string): string[] {
  const src = readFileSync(file, 'utf8'),
    out: string[] = [];
  for (const m of src.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)) out.push(m[1]);
  return out;
}
function resolveImport(from: string, spec: string): string | null {
  if (!spec.startsWith('.')) return spec;
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')])
    if (existsSync(c) && !c.endsWith(dirname(c)))
      try {
        readFileSync(c);
        return c;
      } catch {
        /* a directory */
      }
  return null;
}
function graph(entry: string): Set<string> {
  const seen = new Set<string>(),
    todo = [entry];
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    if (!f.startsWith(SRC)) continue;
    for (const s of imports(f)) {
      const r = resolveImport(f, s);
      if (r) todo.push(r);
    }
  }
  return seen;
}
describe('P04 accent dependency boundary', () => {
  it('the shared accent module reaches only the character registry: no mode, renderer, Phaser or React', () => {
    const g = [...graph(join(SRC, 'presentation/accents.ts'))].map(f =>
      f.startsWith(SRC) ? f.slice(SRC.length + 1).replace(/\\/g, '/') : f,
    );
    expect(g.filter(f => !f.startsWith('presentation/') && !f.startsWith('characters/'))).toEqual([]);
  });
  it('Arena, Convergence and Legends presentation no longer import the Tactics accent module or the Rush core-set renderer', () => {
    for (const f of ['arena/presentation/view.ts', 'convergence/presentation/ConvScene.ts', 'legends/presentation/LegendsScene.ts']) {
      const direct = imports(join(SRC, f))
        .map(s => resolveImport(join(SRC, f), s) ?? s)
        .map(p => p.replace(/\\/g, '/'));
      expect(
        direct.filter(p => /\/src\/tactics\/presentation\/accents|\/src\/game\/render\/coreFx/.test(p)),
        f,
      ).toEqual([]);
    }
  });
});
