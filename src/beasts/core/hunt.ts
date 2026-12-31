/** The state of the named hunts. It lives in the journal's flags, so a journal from before the hunts simply has none begun. */
import { HUNTS, huntOf, type Hunt } from '../content/hunts';
import type { Creature, ZoneId } from './types';
import { addCharm, addItem, makeCreature, newJournal, type Journal } from './progress';

export const TRACKS = 3,
  /** battles until its tracks can be found again */ REST = 8;
const n = (j: Journal, f: string) => j.flags[f] ?? 0;
export const huntWins = (j: Journal, h: Hunt) => n(j, `${h.id}_won`);
export const huntSteps = (j: Journal, h: Hunt) => Math.min(TRACKS, n(j, `${h.id}_steps`));
export const huntKnown = (j: Journal, h: Hunt) => n(j, h.needs) > 0;
/** under way in this realm: heard of, and not resting after the last meeting */
export function activeHunt(j: Journal, zone: ZoneId): Hunt | null {
  const h = huntOf(zone);
  if (!h || !huntKnown(j, h)) return null;
  return huntWins(j, h) && j.records.battles < n(j, `${h.id}_at`) + REST ? null : h;
}
export function readTrack(j: Journal, h: Hunt): number {
  const s = Math.min(TRACKS, huntSteps(j, h) + 1);
  j.flags[`${h.id}_steps`] = s;
  return s;
}
/** It got away: one track back. */
export function lostHunt(j: Journal, h: Hunt) {
  j.flags[`${h.id}_steps`] = TRACKS - 1;
  j.flags[`${h.id}_lost`] = n(j, `${h.id}_lost`) + 1;
}
/** changes with every meeting, so tracks never lie where they lay before */
export const huntSeed = (j: Journal, h: Hunt) => `${h.id}|${huntWins(j, h)}|${n(j, `${h.id}_lost`)}`;
export const huntCreature = (h: Hunt): Creature => ({
  ...makeCreature(newJournal('x'), h.species, h.level, h.zone),
  uid: 'wild',
  nick: h.name,
  rare: true,
});
/** Beaten or bound: the first time it leaves its charm. */
export function finishHunt(j: Journal, h: Hunt): { charm?: string; coins: number } {
  const first = !huntWins(j, h);
  j.flags[`${h.id}_won`] = huntWins(j, h) + 1;
  j.flags[`${h.id}_steps`] = 0;
  j.flags[`${h.id}_at`] = j.records.battles;
  j.coins += h.coins;
  if (first) addCharm(j, h.charm);
  else addItem(j, 'seal_great', 1);
  return first ? { charm: h.charm, coins: h.coins } : { coins: h.coins };
}
export const huntsWon = (j: Journal) => HUNTS.filter(h => huntWins(j, h) > 0).length;
/** A den opened by a talent: every few battles something from another realm rests there. */
export const denReady = (j: Journal, secret: string) => j.secrets.includes(secret) && j.records.battles >= n(j, `den_${secret}`);
export const enterDen = (j: Journal, secret: string) => {
  j.flags[`den_${secret}`] = j.records.battles + 6;
};
