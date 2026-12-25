/** Heroes whose shared pictures are finished: standing figure, Legends table, Tactics impact and ultimate effects.
 *  A hero published before its art is ready plays with the stand-ins until its id is added here; roster-art.test.ts checks the files. */
import type { CharacterId } from './catalog';

export const PAINTED_HEROES: readonly CharacterId[] = ['kai', 'ren', 'sora', 'vex', 'astra'];
export const isPainted = (hero: string): boolean => (PAINTED_HEROES as readonly string[]).includes(hero);
