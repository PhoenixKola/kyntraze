/** `?unlock=all` for Fracture Legends: every lesson, badge, path difficulty and codex entry counts as done, in its own store. Cards are opened by the `everything` flag. Pure. */
import { BADGES } from '../adventure/store';
import { RELICS, RUN } from '../adventure/data';
import { BOSSES, ENCOUNTERS } from '../adventure/encounters';
import { LESSONS } from '../tutorial/lessons';
import { PUZZLES } from '../tutorial/puzzles';
import type { LegendsSave } from './save';

export function withEverything(save: LegendsSave): LegendsSave {
  const p = save.adventure.profile;
  return {
    ...save,
    academy: { ...save.academy, done: LESSONS.map(l => l.id), graduated: true },
    puzzles: PUZZLES.map(p => p.id),
    adventure: {
      ...save.adventure,
      profile: {
        ...p,
        unlocked: RUN.maxAscension,
        badges: BADGES.map(b => b.id),
        seen: { ...p.seen, bosses: BOSSES.map(b => b.id), relics: RELICS.map(r => r.id), encounters: ENCOUNTERS.map(e => e.id) },
      },
    },
  };
}
