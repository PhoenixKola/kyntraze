/** `?unlock=all` for Fracture Tactics (the same switch as Rush): it plays from its own store with everything open, so the real save is never touched. Pure. */
import { ENCOUNTERS, HERO_IDS } from '../content';
import { CONTRACTS, MILESTONES, type Difficulty } from '../content/contracts';
import { ITEMS, MATERIALS, SUPPLY_CAP, SUPPLY_IDS } from '../content/items';
import { ALL_HEROES, completed, mark, newCampaign, type CampaignState } from '../campaign/state';
import { QUESTS, STEPS, TRIALS } from '../campaign/steps';
import { xpFor } from '../progression/levels';
import { blankProfile, rest, type Profile } from '../progression/profile';
import type { TacticsSave } from './save';

const UNLOCKED_SHARDS = 99999,
  UNLOCKED_MATERIALS = 99;
/** Every hero at the level cap and healed, every awakening and Ultimate, one of every piece of gear, full pockets. Wins, equipment worn and tempering are kept. */
function unlockedProfile(p: Profile): Profile {
  const next = rest(p),
    bosses = CONTRACTS.map(c => c.id).filter(id => ENCOUNTERS[id].boss);
  for (const h of HERO_IDS) {
    next.heroes[h].xp = xpFor(20);
    next.bossWins[h] = [...bosses];
  }
  for (const item of Object.keys(ITEMS)) if (!next.inventory.some(o => o.item === item)) next.inventory.push({ uid: next.nextUid++, item });
  next.milestones = MILESTONES.map(m => m.id);
  next.shards = Math.max(next.shards, UNLOCKED_SHARDS);
  for (const m of Object.keys(MATERIALS)) next.materials[m] = Math.max(next.materials[m] ?? 0, UNLOCKED_MATERIALS);
  for (const s of SUPPLY_IDS) next.supplies[s] = SUPPLY_CAP;
  return next;
}
const questsDone = (c: CampaignState): CampaignState =>
  mark(
    { ...c, quests: Object.fromEntries(QUESTS.map(q => [q.id, 'done' as const])) },
    ...QUESTS.flatMap(q => q.parts.map(p => `part:${p}`)),
  );
/** The finished story: every realm open, every scene in the codex, every fight ready for a rematch. */
export function openStory(save: TacticsSave): TacticsSave {
  const profile = unlockedProfile(save.profile);
  for (const c of CONTRACTS) profile.cleared[c.id] ||= 1;
  const campaign: CampaignState = mark(
    questsDone({ ...newCampaign(), step: STEPS.length - 1, tutorials: false }),
    ALL_HEROES,
    'credits',
    ...TRIALS.flatMap(t => [`scene:${t.before}`, `scene:${t.won}`]),
  );
  return { ...save, profile, campaign, session: null };
}
/** Applied to the unlock-all store on every load: a store without a story opens finished, a replay in progress keeps its place. */
export function withEverything(save: TacticsSave): TacticsSave {
  if (!save.campaign) return openStory(save);
  const campaign = completed(save.campaign) ? questsDone(save.campaign) : save.campaign;
  return { ...save, profile: unlockedProfile(save.profile), campaign: mark(campaign, ALL_HEROES) };
}
/** A replay from the first scene with all four heroes and everything they can learn. */
export function unlockedNewGame(difficulty: Difficulty): { profile: Profile; campaign: CampaignState } {
  return { profile: unlockedProfile({ ...blankProfile(), difficulty }), campaign: mark(newCampaign(), ALL_HEROES) };
}
