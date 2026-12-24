/** When each blow first lands, in milliseconds from the start of its move at pace 1, so the timing ring can close on it. Measured from the running scene (art/tactics/ui8/measure.mjs); the scene snaps to the real contact, so a small drift never shows. */
import type { AbilityDef } from '../core/types';
import { CONTACT } from './contactTimes';
import { timelineFor } from './timeline';

const UNKNOWN = 620;
/** what a repeat of a finisher saves on its cut-in and its gathering */
const REPEAT = 453;
export const repeatSaves = (ab: AbilityDef, again: boolean) => (again && timelineFor(ab).tier === 'finisher' ? REPEAT : 0);
export const heroContact = (ab: AbilityDef, again: boolean) => (CONTACT[ab.id] ?? UNKNOWN) - repeatSaves(ab, again);
export const foeContact = (foe: string, ability: string) => CONTACT[`${foe}:${ability}`] ?? UNKNOWN / 2;
