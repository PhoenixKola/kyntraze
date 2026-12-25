import { characters, type ModeCharacterId } from '../characters/catalog';
import { activeRegistry } from '../characters/resolve';
/** Rush identity is derived from the canonical catalog (src/characters). Local kit data stays in heroKits.ts. */
export type HeroId = ModeCharacterId<'rush'>;
export const HERO_IDS: readonly HeroId[] = characters.ids;
/** a Rush hero of the ACTIVE registry (the catalog in production): a hero registered through the public extension points survives save migration and selection */
export const isHeroId = (v: unknown): v is HeroId =>
  typeof v === 'string' &&
  activeRegistry()
    .forMode('rush')
    .some(c => c.id === v);
export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  accent: string;
  weapon: string;
  role: string;
  playable: boolean /** display names of every form, base first */;
  forms: readonly string[];
}
export const HEROES: readonly HeroDef[] = characters.forMode('rush').map(c => ({
  id: c.id,
  name: c.name,
  title: c.title,
  accent: c.accent,
  weapon: c.weapon,
  role: c.role,
  playable: true,
  forms: c.forms.map(f => f.name),
}));
export const HERO_BY_ID = Object.fromEntries(HEROES.map(h => [h.id, h])) as Record<HeroId, HeroDef>;

/** the Rush roster of the ACTIVE registry (the production catalog unless an isolated composition provides its own): selectors read this at render time, so they never hold a stale four-hero list */
export const heroesNow = (): HeroDef[] =>
  activeRegistry()
    .forMode('rush')
    .map(c => ({
      id: c.id as HeroId,
      name: c.name,
      title: c.title,
      accent: c.accent,
      weapon: c.weapon,
      role: c.role,
      playable: true,
      forms: c.forms.map(f => f.name),
    }));
