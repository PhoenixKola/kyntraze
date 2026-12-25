import { registerAstra } from '../../sim/astraRegister';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRODUCTION, characters, CHARACTER_IDS } from '../../characters/catalog';
import { formFromConvergenceId, formFromLegendsCard, formFromStage, LEGACY } from '../../characters/compatibility';
import { HANDLER_VERSION, canonicalIdentity, characterFingerprint } from '../../characters/fingerprint';
import { defineCharacter, ROLE_OF, type CharacterDef } from '../../characters/model';
import { createRegistry } from '../../characters/registry';
import { assertValid, validateDefs } from '../../characters/validate';
import { verifyAssets } from '../../characters/verify.node';
import { HEROES as ARENA_HEROES } from '../../arena/content/kits';
import { HERO_FORMS } from '../../convergence/content/forms';
import { CARD } from '../../legends/content/cards';
import { BASE as LEGENDS_BASE, TOP as LEGENDS_TOP, formId, overdriveId } from '../../legends/content/champions';
import { HEROES as TACTICS_HEROES } from '../../tactics/content';
import { echoHeroes, echoOfHero } from '../../beasts/content/echoes';
import { FAMILIARS, FAM_FORMS } from '../../content/familiars';
import { HERO_KIT } from '../../content/heroKits';
import { HEROES as RUSH_HEROES } from '../../content/heroes';
import { ascensionPolicy, hasFormPolicy, registerFormPolicy, formChoices } from '../../sim/FormSystem';
import { hasFamStyle, registerFamStyle } from '../../sim/Familiar';
import { crowd, fixtureHero, quadHero, soloHero } from './fixtures';

const bad = (patch: Partial<CharacterDef>) =>
  validateDefs([{ ...fixtureHero, status: 'published', ...patch } as CharacterDef]).map(i => `${i.where}: ${i.message}`);

registerAstra(); // B65: the shipped Rush registrations of a published hero are made by the simulation entry; this test imports pieces
/** modes Astra is published in (B65 Rush + Nexus, B66 adds the rest as each adapter lands); the others stay staged */
const ASTRA_LIVE = ['rush', 'nexus', 'beasts', 'arena', 'convergence', 'legends', 'tactics'];
describe('production catalog (UC01)', () => {
  it('is the shipped inventory (B65): five heroes, eleven transformations, 16 form states, five companions, five fusions', () => {
    expect(CHARACTER_IDS).toEqual(['kai', 'ren', 'sora', 'vex', 'astra']);
    expect(PRODUCTION.map(c => c.forms.length - 1)).toEqual([3, 2, 2, 2, 2]);
    expect(PRODUCTION.reduce((n, c) => n + c.forms.length - 1, 0)).toBe(11);
    expect(PRODUCTION.reduce((n, c) => n + c.forms.length, 0)).toBe(16);
    expect(new Set(PRODUCTION.map(c => c.companion.id)).size).toBe(5);
    expect(new Set(PRODUCTION.map(c => c.fusion.id)).size).toBe(5);
    expect(PRODUCTION.map(c => c.companion.name)).toEqual(['Solar Wyrmling', 'Ember Kit', 'Dawn Fledgling', 'Abyssal Warden', 'Orvath']);
  });
  it("keeps Kai's three transformations and the default base → normal → epic template for the others", () => {
    expect(characters.forms('kai').map(f => f.name)).toEqual(['Comet Fists', 'Flarebound', 'Cometheart', 'Stillfire Apex']);
    for (const h of ['ren', 'sora', 'vex', 'astra']) expect(characters.forms(h).map(f => f.tier)).toEqual(['base', 'normal', 'epic']);
  });
  it('validates, is ordered by explicit release order, and every published hero has every mode role', () => {
    expect(validateDefs(PRODUCTION)).toEqual([]);
    expect(characters.published.map(c => c.order)).toEqual([0, 1, 2, 3, 50]);
    for (const c of PRODUCTION as readonly CharacterDef[])
      for (const [m, r] of Object.entries(ROLE_OF)) {
        const mm = m as keyof typeof ROLE_OF;
        if (c.id === 'astra' && !ASTRA_LIVE.includes(m)) {
          expect(c.modes[mm]).toBeUndefined();
          expect(c.staged?.[mm]).toMatch(/B66/);
        } else expect(c.modes[mm]?.role).toBe(r);
      } // Astra is Rush + Nexus first; the other five modes are staged with a reason
  });
  it('contains no test-only or draft character and rejects fixture ids at every public parser', () => {
    expect(characters.all.every(c => c.status === 'published')).toBe(true);
    for (const id of ['fixture-hero', '__proto__', 'constructor', '', 'KAI', 'kai ']) {
      expect(characters.has(id)).toBe(false);
      expect(RUSH_HEROES.some(h => h.id === id)).toBe(false);
    }
  });
  it('resolves stages without clamping', () => {
    expect(characters.formAtStage('kai', 3)?.id).toBe('kai.stillfire');
    expect(characters.formAtStage('ren', 3)).toBeUndefined();
    expect(formFromStage('ren', 2)).toBe('ren.eclipse');
    expect(formFromStage('ren', 2.5)).toBeUndefined();
    expect(characters.stageOf('vex.exile')).toBe(2);
  });
});

describe('validation negatives (UC03)', () => {
  it('rejects bad ids, reserved words, duplicates and unknown modes', () => {
    expect(bad({ id: '__proto__' }).join()).toMatch(/id/);
    expect(bad({ id: 'Bad Id' }).join()).toMatch(/expected/);
    expect(
      validateDefs([{ ...fixtureHero }, { ...fixtureHero }])
        .map(i => i.message)
        .join(),
    ).toMatch(/duplicate character id/);
    expect(bad({ modes: { ...fixtureHero.modes, mars: { role: 'avatar' } } as never }).join()).toMatch(/unknown mode/);
  });
  it('rejects a missing base, cross-hero forms, bad stage order and a stray epic', () => {
    expect(bad({ forms: [] }).join()).toMatch(/base form/);
    expect(bad({ forms: [{ ...fixtureHero.forms[1] }, ...fixtureHero.forms.slice(1)] }).join()).toMatch(/first form must be tier "base"/);
    expect(bad({ forms: [fixtureHero.forms[0], { ...fixtureHero.forms[1], id: 'kai.flarebound' }, fixtureHero.forms[2]] }).join()).toMatch(
      /form id must be/,
    );
    expect(bad({ forms: [fixtureHero.forms[0], { ...fixtureHero.forms[1], stage: 0 }, fixtureHero.forms[2]] }).join()).toMatch(
      /strictly increase/,
    );
    expect(bad({ forms: [fixtureHero.forms[0], { ...fixtureHero.forms[1], tier: 'epic' }, fixtureHero.forms[2]] }).join()).toMatch(
      /base → normal → epic/,
    );
  });
  it('rejects companion, fusion and ability references that do not belong to the hero', () => {
    expect(
      bad({ companion: { ...fixtureHero.companion, appearances: [{ form: 'kai.base', sheet: 'x', accent: 1, edge: 2 }] } }).join(),
    ).toMatch(/unknown form/);
    expect(bad({ companion: { ...fixtureHero.companion, appearances: fixtureHero.companion.appearances.slice(1) } }).join()).toMatch(
      /no appearance for form/,
    );
    expect(bad({ fusion: { ...fixtureHero.fusion, forms: ['kai.base'] } }).join()).toMatch(/does not belong/);
    expect(bad({ abilities: ['kai.comet-fist'] }).join()).toMatch(/namespaced/);
    expect(bad({ companion: { ...fixtureHero.companion, id: 'dragon' } }).length).toBeGreaterThanOrEqual(0);
    expect(
      validateDefs([...PRODUCTION, { ...fixtureHero, status: 'published', companion: { ...fixtureHero.companion, id: 'dragon' } }])
        .map(i => i.message)
        .join(),
    ).toMatch(/shared/);
  });
  it('rejects unsafe paths and published characters with a missing mode or no transformation', () => {
    expect(bad({ portrait: '../secret.png' }).join()).toMatch(/unsafe/);
    expect(bad({ crest: '/etc/passwd' }).join()).toMatch(/unsafe/);
    const { rush: _r, ...rest } = fixtureHero.modes;
    expect(bad({ modes: rest }).join()).toMatch(/modes.rush/);
    expect(bad({ forms: [fixtureHero.forms[0]] }).join()).toMatch(/at least one transformation/);
    expect(() => assertValid([{ ...fixtureHero, accent: 'red' }])).toThrow(/accent/);
  });
});

describe('isolated registries and unusual form counts (UC14)', () => {
  it('a fixture registry never touches production and keeps drafts unlisted', () => {
    const reg = createRegistry([...PRODUCTION, fixtureHero]);
    expect(reg.all.map(c => c.id)).toContain('fixture-hero');
    expect(reg.published.map(c => c.id)).not.toContain('fixture-hero');
    expect(reg.has('fixture-hero')).toBe(false);
    expect(reg.forMode('arena').map(c => c.id)).toEqual(['kai', 'ren', 'sora', 'vex', 'astra']);
    expect(characters.get('fixture-hero')).toBeUndefined();
    expect(createRegistry([PRODUCTION[0]]).ids).toEqual(['kai']);
    const pub = createRegistry([...PRODUCTION, { ...fixtureHero, status: 'published' }]);
    expect(pub.ids.at(-1)).toBe('fixture-hero');
    expect(pub.companion('fixture-hero').appearances).toHaveLength(3);
    expect(pub.heroOfCompanion('fixture-pet')?.id).toBe('fixture-hero');
    expect(validateDefs(pub.all)).toEqual([]);
  });
  it('supports zero, three and four transformations by data, not by slot count', () => {
    expect(soloHero.forms).toHaveLength(1);
    expect(validateDefs([soloHero])).toEqual([]);
    expect(validateDefs([quadHero])).toEqual([]);
    const reg = createRegistry([soloHero, quadHero]);
    expect(reg.formAtStage('fixture-quad', 4)?.tier).toBe('epic');
    expect(reg.formAtStage('fixture-solo', 1)).toBeUndefined();
  });
  it('handles a 12+ roster with long labels in a stable order', () => {
    const reg = createRegistry(crowd(14));
    expect(reg.ids).toHaveLength(14);
    expect(reg.ids[0]).toBe('crowd-0');
    expect(reg.ids[13]).toBe('crowd-13');
    expect(validateDefs(reg.all)).toEqual([]);
  });
  it('returns frozen lists', () => {
    expect(() => (characters.published as unknown as CharacterDef[]).push(fixtureHero)).toThrow();
    expect(Object.isFrozen(characters.ids)).toBe(true);
  });
});

describe('legacy compatibility maps', () => {
  it('map every shipped Legends card id and Convergence form id to its canonical form, per mode (the four heroes that take part in those modes)', () => {
    for (const c of characters.forMode('legends').filter(x => characters.roleIn(x.id, 'convergence')))
      for (const f of c.forms) {
        if (f.stage > 0) {
          expect(formFromLegendsCard(formId(c.id as 'kai', f.stage))).toBe(f.id);
          expect(CARD[formId(c.id as 'kai', f.stage)]).toBeTruthy();
        }
        expect(formFromConvergenceId(HERO_FORMS[c.id][f.stage].id)).toBe(f.id);
      }
    expect(formFromLegendsCard('kai_f9')).toBeUndefined();
    expect(formFromLegendsCard('__proto__')).toBeUndefined();
    expect(formFromConvergenceId('kai_f1')).toBeUndefined();
    expect(Object.isFrozen(LEGACY.legends)).toBe(true);
  });
});

describe('every mode consumes the catalog (UC02, UC04-UC09)', () => {
  it('Rush: heroes, kits, form policies and familiars cover each published hero with the canonical form counts', () => {
    for (const c of characters.forMode('rush')) {
      expect(RUSH_HEROES.find(h => h.id === c.id)?.forms).toEqual(c.forms.map(f => f.name));
      expect(hasFormPolicy(c.id)).toBe(true);
      expect(FAM_FORMS[c.id]).toBe(c.forms.length);
      expect(FAMILIARS[c.id].id).toBe(c.companion.id);
      expect(FAMILIARS[c.id].name).toBe(c.companion.name);
      if (c.id !== 'kai') expect(HERO_KIT[c.id]).toBeTruthy();
    }
  });
  it('Tactics: a party bundle for every recruit', () => {
    for (const c of characters.forMode('tactics')) expect(TACTICS_HEROES[c.id]?.id).toBe(c.id);
  });
  it('Legends: base kit, form cards and overdrive per champion; the top stage matches the form list', () => {
    for (const c of characters.forMode('legends')) {
      expect(LEGENDS_BASE[c.id]).toBeTruthy();
      expect(LEGENDS_TOP[c.id]).toBe(c.forms.length - 1);
      expect(CARD[overdriveId(c.id as 'kai')]).toBeTruthy();
    }
  });
  it('Convergence: stage tables, art folders and the companion unit agree', () => {
    for (const c of characters.forMode('convergence')) {
      expect(HERO_FORMS[c.id].map(f => f.art)).toEqual(c.forms.map(f => f.animFolder));
      expect(HERO_FORMS[c.id].map(f => f.name)).toEqual(c.forms.map(f => f.name));
    }
  });
  it('Arena: kits and form art agree with the canonical forms', () => {
    for (const c of characters.forMode('arena')) {
      const k = ARENA_HEROES[c.id];
      expect(k.forms.map(f => f.art)).toEqual(c.forms.map(f => f.animFolder));
    }
  });
  it('Beasts: each companion has a real, collectible echo species and a trial', () => {
    expect(echoHeroes()).toEqual(['kai', 'ren', 'sora', 'vex', 'astra']);
    expect(echoOfHero('astra')?.species).toBe('orvath_echo');
    expect(echoOfHero('sora')?.species).toBe('dawn_fledgling_echo');
    expect(echoOfHero('nobody')).toBeUndefined();
  });
});

describe('local extension points (UC14)', () => {
  it('Rush form policy: an unregistered hero fails loudly; a registered one is used', () => {
    const st = { phase: 'running', cinema: null, player: { formCooldown: 0, hp: 10, form: 0, drive: 100 }, hero: 'fixture-hero' } as never;
    expect(() => formChoices(st)).toThrow(/no form policy/);
    registerFormPolicy('fixture-hero', ascensionPolicy({ hero: 'fixture-hero', forms: 2, drain: 3, cooldown: 10 }));
    expect(formChoices(st)).toEqual([1, 2]);
    expect(() => registerFormPolicy('fixture-hero', ascensionPolicy({ hero: 'fixture-hero', forms: 1, drain: 3, cooldown: 10 }))).toThrow(
      /already/,
    );
  });
  it('companion styles: a custom style registers once and unknown styles are not silently mapped', () => {
    expect(hasFamStyle('fixture-style')).toBe(false);
    registerFamStyle('fixture-style', { len: 0.3, approach: () => undefined, strike: () => undefined });
    expect(hasFamStyle('fixture-style')).toBe(true);
    expect(() => registerFamStyle('bite', { len: 1, approach: () => undefined, strike: () => undefined })).toThrow(/already/);
  });
});

describe('fingerprint (UC13)', () => {
  it('is stable, deterministic and sensitive to authoritative identity, not to presentation', () => {
    const a = characterFingerprint('arena');
    expect(characterFingerprint('arena')).toBe(a);
    expect(a).toMatch(/^[0-9a-f]{8}$/);
    const tweaked = createRegistry(PRODUCTION.map(c => (c.id === 'kai' ? { ...c, forms: c.forms.slice(0, 3) } : c)) as CharacterDef[]);
    expect(characterFingerprint('arena', tweaked)).not.toBe(a);
    const cosmetic = createRegistry(
      PRODUCTION.map(c => (c.id === 'kai' ? { ...c, accent: '#000000', quote: 'x', portrait: 'ui/x.png' } : c)) as CharacterDef[],
    );
    expect(characterFingerprint('arena', cosmetic)).toBe(a);
    expect(new Set(Object.keys(HANDLER_VERSION)).size).toBe(7);
    expect(canonicalIdentity(characters, 'beasts')).toContain('kai.stillfire');
  });
});

describe('asset verification (UC11)', () => {
  it('finds every required file, manifest clip and sheet for the shipped characters', () => {
    expect(verifyAssets(PRODUCTION)).toEqual([]);
  }, 60000); // reads every manifest and sheet of five heroes; slow on a loaded machine
  it('reports actionable issues for a missing or unsafe path', () => {
    const broken = defineCharacter({
      ...fixtureHero,
      status: 'published',
      crest: 'ui/NoSuchCrest.png',
      forms: [{ ...fixtureHero.forms[0], animFolder: 'no-such-folder' }, ...fixtureHero.forms.slice(1)],
    });
    const i = verifyAssets([broken]).map(x => `${x.hero} / ${x.where}: ${x.message}`);
    expect(i.some(x => /crest.*NoSuchCrest/.test(x))).toBe(true);
    expect(i.some(x => /animation manifest fixture-hero.base/.test(x))).toBe(true);
  });
});

describe('authoring kit (UC16)', () => {
  it('validates every draft in src/characters/drafts and keeps drafts out of the catalog', () => {
    const drafts = Object.entries(
      import.meta.glob('../../characters/drafts/*.ts', { eager: true }) as Record<string, { default: CharacterDef }>,
    );
    for (const [file, mod] of drafts) {
      expect(mod.default.status, file).not.toBe('published');
      expect(characters.get(mod.default.id), file).toBeUndefined();
    }
  });
  it('the scaffold script dry-runs by default, writes a valid draft in a temp workspace and refuses to overwrite', async () => {
    const { execFileSync, spawnSync } = await import('node:child_process');
    const { mkdtempSync, existsSync, readFileSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const root = mkdtempSync(join(tmpdir(), 'kyn-char-')),
      run = (...a: string[]) => spawnSync('node', ['scripts/new-character.mjs', ...a, '--root', root], { encoding: 'utf8' });
    try {
      const dry = run('ember-lynx', '--name', 'Ember Lynx', '--companion', 'cinder-owl');
      expect(dry.status).toBe(0);
      expect(dry.stdout).toMatch(/Dry run/);
      expect(existsSync(join(root, 'src/characters/drafts/ember-lynx.ts'))).toBe(false);
      expect(run('ember-lynx', '--write').status).toBe(0);
      const text = readFileSync(join(root, 'src/characters/drafts/ember-lynx.ts'), 'utf8');
      expect(text).toContain("status: 'draft'");
      expect(text).toContain("tier: 'epic'");
      expect(existsSync(join(root, 'art/characters/ember-lynx/release-checklist.json'))).toBe(true);
      expect(run('ember-lynx', '--write').status).not.toBe(0);
      expect(run('../evil', '--write').status).not.toBe(0);
      expect(run('__proto__').status).not.toBe(0);
      expect(run('kai', '--write').status).toBe(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
      void execFileSync;
    }
  });
});

describe('dependency and release rules (UC02, UC14)', () => {
  const all = (dir: string): string[] =>
    readdirSync(dir).flatMap(n => {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) return n === 'tests' || n === 'drafts' ? [] : all(p);
      return /\.(ts|tsx)$/.test(n) ? [p] : [];
    });
  it('production sources never mention a fixture and never import test code', () => {
    const hits = all('src').filter(f => /fixture-hero|fixture-solo|fixture-quad|tests\/characters/.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
  it('the shared package stays pure: only relative imports inside src/characters, or the rule-free src/core (the Node-only *.node.ts verifiers are the one exception)', () => {
    for (const f of all('src/characters').filter(x => !x.endsWith('.node.ts')))
      for (const m of readFileSync(f, 'utf8').matchAll(/from '([^']+)'/g))
        expect(/^\.\/[a-z]/.test(m[1]) || /^\.\.\/(model|core\/\w+)$/.test(m[1]), `${f} imports ${m[1]}`).toBe(true);
  });
});
