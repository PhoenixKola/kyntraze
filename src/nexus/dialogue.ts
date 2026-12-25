/** Short, skippable resident lines (two or three sentences at most per beat). Offline local residents, never presented as other players. First visit, revisit and an earned-progress variant per speaker. */
import { characters } from '../characters/catalog';
import type { AvatarId } from './save/profile';
import type { DistrictStatus } from './status';

export interface Speaker {
  id: string;
  name: string;
  role: string /** a hero id uses the real portrait; anything else uses a host figure */;
  hero?: AvatarId;
  accent: string;
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
/** speakers for every published avatar, built from the canonical catalog */
export const HERO_SPEAKERS = Object.fromEntries(
  characters
    .forMode('nexus')
    .map(c => [c.id, { id: c.id, name: cap(c.name), role: cap(c.title), hero: c.id, accent: c.accent } as Speaker]),
) as Record<AvatarId, Speaker>;
interface Lines {
  first: string[];
  again: string[];
  earned: string[];
}
const L: Record<string, Lines> = {
  kai: {
    first: [
      'Welcome to the Nexus. Every realm keeps a door here.',
      'Walk up to a glowing gate and press E. Or just open Quick Play and go.',
    ],
    again: ['Back again? The city remembers where you stood.'],
    earned: ['The Sanctum shrines are glowing brighter. Whatever you did out there, it shows from here.'],
  },
  ren: {
    first: ['This is the Combat Sanctum. It never really sleeps.', 'Spar whenever you are ready. The gate is right there.'],
    again: ['Embers are warm. You know where the gate is.'],
    earned: ['Those shrines only light for forms you have earned. Not bad.'],
  },
  sora: {
    first: ['The sanctuary is the one calm place in the city.', 'Go gently. The creatures remember faces.'],
    again: ['They keep asking about you, you know.'],
    earned: ['More of them come close since you started meeting them. They trust you.'],
  },
  vex: {
    first: ['Cards and stars. A strange place to find quiet.', 'Mind the orrery. It never stops turning.'],
    again: ['The rings still turn. Some things do not change.'],
    earned: ['Your emblems are catching the light. Even the orrery noticed.'],
  },
  astra: {
    first: [
      'Astra. I keep the weight of this place. Mind the blades over the anchor; they only turn for people who stand still.',
      'Orvath dislikes crowds. He likes you well enough.',
    ],
    again: ['The anchor held while you were away. It always does.'],
    earned: ['The Sanctum feels lighter since you started winning. Even the anchor noticed.'],
  },
  brann: {
    first: ['Trainer Brann. I keep the Sanctum honest.', 'The rift gate takes you to your runner, your arena and your next run.'],
    again: ['Another run? Good. The horde does not wait.'],
    earned: ['I have seen those lit shrines before. Only the committed ones glow like that.'],
  },
  teodra: {
    first: [
      'Teodra, expedition guide. Every route starts at this gate.',
      'Bring a party. Or try a practice battle first, nothing is saved.',
    ],
    again: ['The paths are as you left them. Shall we continue?'],
    earned: ['You have walked a few of these chapters already. The lanterns remember.'],
  },
  lume: {
    first: ['Lume, keeper of the observatory. The cards here tell their own stories.', 'The Academy is a gentle place to begin.'],
    again: ['The orrery is aligned again. Shall we duel?'],
    earned: ['More emblems on the wall than last time. The constellations approve.'],
  },
  qell: {
    first: ['Qell, council strategist. Every board is a conversation.', 'The Academy teaches the grammar. The tournament tests it.'],
    again: ['The table is set. Whenever you are ready.'],
    earned: ['That placement is on the plate now. The council noticed.'],
  },
  maro: {
    first: [
      'Maro, keeper of the sanctuary. Welcome. Quietly, please.',
      'The creatures you have met visit the garden. The rest are still shy.',
    ],
    again: ['They were hoping you would come back.'],
    earned: ['Look at them all. They came because you were kind.'],
  },
  ilsa: {
    first: ['Coach Ilsa. Three players, one core, one rule: score.', 'Warm up with the Academy drills, or go straight for the Cup.'],
    again: ['Back on the pitch? Stretch first.'],
    earned: ['That cup result is hanging in the tunnel. The crowd knows your name.'],
  },
};
/** a registered hero without authored city lines still greets the player (authored lines replace this) */
const GENERIC_HERO: Lines = {
  first: ['Welcome to the Nexus. Walk up to any glowing gate and press E.'],
  again: ['Good to see you again.'],
  earned: ['The city shows what you have earned. It suits you.'],
};
export const GUIDE_LINES = [
  'Welcome to the Living Nexus. This is where the six realms meet.',
  'Use WASD or the arrow keys to walk. Press E at a gate or a resident, M for the map, Q for Quick Play.',
  'You can skip all of this at any time: Quick Play opens any game in one step.',
];
export const ALL_SPEAKER_IDS = Object.keys(L);
export function linesFor(id: string, ctx: { visits: number; status?: DistrictStatus | null }): string[] {
  const l = L[id] ?? (characters.has(id) ? GENERIC_HERO : undefined);
  if (!l) return [];
  if (ctx.status && (ctx.status.state === 'earned' || ctx.status.state === 'preview')) return l.earned;
  return ctx.visits <= 0 ? l.first : l.again;
}
export const lineCount = () =>
  Object.values(L).reduce((n, l) => n + l.first.length + l.again.length + l.earned.length, 0) + GUIDE_LINES.length;
