import { characters } from '../characters/catalog';
import type { HeroDef } from './heroes';
import type { UpgradeDef } from './upgrades';
export function isHeroDef(value: unknown): value is HeroDef {
  const v = value as Partial<HeroDef> | null;
  return (
    !!v &&
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    Array.isArray(v.forms) &&
    characters.has(v.id) &&
    v.forms.length === characters.forms(v.id).length
  );
} /* the form count comes from the canonical catalog (Kai four incl. base, the others three) */
export function isUpgradeDef(value: unknown): value is UpgradeDef {
  const v = value as Partial<UpgradeDef> | null;
  return (
    !!v &&
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    typeof v.maxStacks === 'number' &&
    v.maxStacks >= 1 &&
    typeof v.weight === 'number' &&
    v.weight > 0
  );
}
