/** The single production composition point: the shipped, approved packages. Drafts and fixtures are never listed here (they live outside production entrypoints). Adding a published character = one import and one array entry. */
import { createRegistry } from './registry';
import { assertValid } from './validate';
import { kai } from './packages/kai';
import { ren } from './packages/ren';
import { sora } from './packages/sora';
import { vex } from './packages/vex';

export const PRODUCTION = [kai, ren, sora, vex] as const;
assertValid(PRODUCTION);
export const characters = createRegistry(PRODUCTION);
/** the finite release id union, derived from the catalog (no hand-maintained union anywhere) */
export type CharacterId = (typeof PRODUCTION)[number]['id'];
export const CHARACTER_IDS: readonly CharacterId[] = PRODUCTION.map(c => c.id);
