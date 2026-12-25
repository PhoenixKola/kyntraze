/** Phase 04 inventory: counts and ids taken from the live registries of the five modes (never from old prose). npx tsx scripts/p04-inventory.ts > test-results/p04-inventory.json */
import { ABILITY_LIST, ENCOUNTERS, ENEMIES, HEROES as TX_HEROES, LINK_ABILITIES, STATUSES, ULTIMATES } from '../src/tactics/content';
import { CARDS, CARD, isDeckable } from '../src/legends/content/cards';
import { FORMS as LG_FORMS } from '../src/legends/content/champions';
import { UNITS, SUMMONS } from '../src/convergence/content/units';
import { NEUTRALS } from '../src/convergence/content/neutrals';
import { RELICS } from '../src/convergence/content/relics';
import { DOCTRINES } from '../src/convergence/content/doctrines';
import { SPECIES, FAMILIES, STARTERS, ECHOES } from '../src/beasts/content/species';
import { MOVES } from '../src/beasts/content/moves';
import { HEROES as AR_HEROES, KIT_COUNT } from '../src/arena/content/kits';

const by = <T>(xs: T[], k: (x: T) => string) =>
  xs.reduce<Record<string, number>>((m, x) => {
    const key = k(x);
    m[key] = (m[key] ?? 0) + 1;
    return m;
  }, {});
const tx = {
  heroes: Object.values(TX_HEROES).map(h => ({ id: h.id, forms: h.forms.map(f => ({ id: f.id, name: f.name, abilities: f.abilities })) })),
  heroAbilities: ABILITY_LIST.filter(a => a.owner in TX_HEROES).length,
  byKind: by(ABILITY_LIST, a => a.kind),
  ultimates: Object.values(ULTIMATES),
  links: LINK_ABILITIES.map(l => ({ id: l.id, name: l.name, heroes: l.heroes })),
  enemies: Object.values(ENEMIES).map(e => ({
    id: e.id,
    name: e.name,
    boss: e.boss,
    part: !!e.part,
    art: e.art,
    abilities: e.abilities.length,
  })),
  enemyAbilities: ABILITY_LIST.filter(a => a.kind === 'enemy').length,
  encounters: Object.values(ENCOUNTERS).map(e => ({ id: e.id, tier: e.tier, arena: e.arena, boss: e.boss })),
  statuses: Object.keys(STATUSES),
};
const lg = {
  cards: CARDS.length,
  deckable: CARDS.filter(isDeckable).length,
  allDefs: Object.keys(CARD).length,
  byKind: by(Object.values(CARD), c => c.kind),
  byAllegiance: by(CARDS, c => c.allegiance),
  forms: LG_FORMS.map(f => f.id),
};
const cv = {
  units: UNITS.length,
  byOrigin: by(UNITS, u => u.origin),
  byRole: by(UNITS, u => u.role),
  byTier: by(UNITS, u => String(u.tier)),
  summons: Object.keys(SUMMONS),
  neutrals: (NEUTRALS as unknown[]).length,
  relics: (RELICS as unknown[]).length,
  doctrines: (DOCTRINES as unknown[]).length,
  ids: UNITS.map(u => u.id),
};
const bs = {
  species: SPECIES.length,
  families: FAMILIES.length,
  starters: STARTERS,
  echoes: ECHOES,
  byAffinity: by(SPECIES, s => s.aff),
  byRarity: by(SPECIES, s => s.rarity),
  moves: MOVES.length,
  movesByAffinity: by(MOVES, m => m.aff),
  signatures: MOVES.filter(m => m.signature).length,
  ids: SPECIES.map(s => s.id),
};
const ar = {
  heroes: Object.keys(AR_HEROES),
  kits: KIT_COUNT,
  forms: Object.fromEntries(Object.entries(AR_HEROES).map(([k, h]) => [k, h.forms.map(f => f.name)])),
};
console.log(JSON.stringify({ tactics: tx, legends: lg, convergence: cv, beasts: bs, arena: ar }, null, 1));
