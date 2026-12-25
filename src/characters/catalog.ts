/** The single production composition point: the shipped, approved packages. Drafts and fixtures are never listed here (they live outside production entrypoints). Adding a published character = one import and one array entry. */
import { createRegistry } from './registry';
import { assertValid } from './validate';
import { kai } from './packages/kai';
import { ren } from './packages/ren';
import { sora } from './packages/sora';
import { vex } from './packages/vex';
import { astra } from './packages/astra';

export const PRODUCTION = [kai, ren, sora, vex, astra] as const;
assertValid(PRODUCTION);
export const characters = createRegistry(PRODUCTION);
/** the finite release id union, derived from the catalog (no hand-maintained union anywhere) */
export type CharacterId = (typeof PRODUCTION)[number]['id'];
/** ids of the published characters that take part in one mode (a staged mode does not list a hero that is not declared there): mode-local tables are typed by this, so a hero published for other modes needs no entry in them */
export type ModeCharacterId<M extends import('./model').ModeId> = Extract<
  (typeof PRODUCTION)[number],
  { modes: { [K in M]: unknown } }
>['id'];
export const idsFor = <M extends import('./model').ModeId>(mode: M): readonly ModeCharacterId<M>[] =>
  characters.forMode(mode).map(c => c.id) as ModeCharacterId<M>[];
export const CHARACTER_IDS: readonly CharacterId[] = PRODUCTION.map(c => c.id);
