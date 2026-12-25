/** One-time academy grants, kept in the existing ledger of claimed rewards so a lesson can never pay twice. */
import type { LegendsSave } from '../save/save';

export const ACADEMY_PAY = { lesson: 10, graduation: 60 } as const;
const once = (save: LegendsSave, id: string, shards: number, line: string): { save: LegendsSave; rewards: string[] } =>
  save.claimed.includes(id)
    ? { save, rewards: [] }
    : { save: { ...save, claimed: [...save.claimed, id], shards: save.shards + shards }, rewards: [`+${shards} Echo Shards: ${line}`] };

/** A finished lesson: remembered, and paid the first time only. Replays can improve the best mistake count. */
export function finishLesson(save: LegendsSave, id: string, title: string, mistakes: number): { save: LegendsSave; rewards: string[] } {
  const best = save.academy.mistakes[id],
    academy = {
      ...save.academy,
      done: save.academy.done.includes(id) ? save.academy.done : [...save.academy.done, id],
      mistakes: { ...save.academy.mistakes, [id]: best === undefined ? mistakes : Math.min(best, mistakes) },
    };
  return once({ ...save, academy }, `academy:${id}`, ACADEMY_PAY.lesson, title);
}
/** The graduation duel, played to its end whatever the result. */
export function graduate(save: LegendsSave): { save: LegendsSave; rewards: string[] } {
  return once(
    { ...save, academy: { ...save.academy, graduated: true } },
    'academy:graduation',
    ACADEMY_PAY.graduation,
    'Academy graduation',
  );
}
