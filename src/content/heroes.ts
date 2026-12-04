import { characters, type CharacterId } from '../characters/catalog';
/** Rush identity is derived from the canonical catalog (src/characters). Local kit data stays in heroKits.ts. */
export type HeroId = CharacterId;
export const HERO_IDS: readonly HeroId[] = characters.ids;
export const isHeroId = (v: unknown): v is HeroId => characters.has(v);
export interface HeroDef { id: HeroId; name: string; title: string; accent: string; weapon: string; role: string; playable: boolean; /** display names of every form, base first */ forms: readonly string[] }
export const HEROES: readonly HeroDef[] = characters.forMode('rush').map(c => ({ id: c.id, name: c.name, title: c.title, accent: c.accent, weapon: c.weapon, role: c.role, playable: true, forms: c.forms.map(f => f.name) }));
export const HERO_BY_ID = Object.fromEntries(HEROES.map(h => [h.id, h])) as Record<HeroId, HeroDef>;
