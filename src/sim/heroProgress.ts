/** Hero progress for a Rush run, in one place. Every hero's transformation stage comes from `earned` (generic, registry-driven); the heroes in LEGACY_RUSH_KITS predate the B64 extension points and keep their hand-written meters, ultimates and the older `unlocks` / `b22` save fields. RunConfig applies each legacy flag only to its own hero, so callers never branch on hero names. */
import type { HeroId } from '../content/heroes';
import type { RunConfig } from './RunConfig';
import type { SaveV1 } from './SaveSystem';
import type { GameState } from './GameState';
import { migrateB22 } from '../b22/save';

/** Frozen at the four launch heroes: a hero registered later must use the generic Overdrive / ultimate / stage paths, never join this set. */
export const LEGACY_RUSH_KITS: ReadonlySet<string> = new Set(['kai', 'ren', 'sora', 'vex']);
export const hasLegacyRushKit = (hero: string) => LEGACY_RUSH_KITS.has(hero);

export type ProgressConfig = Pick<RunConfig, 'heroForm' | 'vexForms' | 'renF2' | 'soraF2' | 'heroStage'>;
/** What the save has unlocked for `hero` (solo runner or local co-op partner). */
export const progressConfig = (save: SaveV1, hero: HeroId): ProgressConfig => ({
  heroForm: !!(save.unlocks as Record<string, boolean | undefined> | undefined)?.[hero],
  vexForms: save.b22?.vexForms,
  renF2: !!save.b22?.renF2,
  soraF2: !!save.b22?.soraF2,
  heroStage: save.earned?.[hero] ?? 0,
});
/** ?unlock=all progress: every form of every hero (online rooms mark such runs unranked). */
export const UNLOCK_ALL_PROGRESS: Readonly<ProgressConfig> = {
  heroForm: true,
  vexForms: [true, true],
  renF2: true,
  soraF2: true,
  heroStage: 9,
};

type UnlockFlags = Pick<
  GameState,
  'hero' | 'cometUnlockedNow' | 'apexUnlockedNow' | 'heroFormUnlockedNow' | 'renF2Now' | 'soraF2Now' | 'earnedNow'
>;
/** Moves what one fighter just earned into the save and clears the flags. True when the save changed. */
export function bankUnlocks(save: SaveV1, f: UnlockFlags): boolean {
  const h = f.hero,
    stage = Math.max(f.earnedNow, f.heroFormUnlockedNow && !hasLegacyRushKit(h) ? 1 : 0);
  if (!(stage || f.cometUnlockedNow || f.apexUnlockedNow || f.heroFormUnlockedNow || f.renF2Now || f.soraF2Now)) return false;
  if (stage) save.earned = { ...(save.earned ?? {}), [h]: Math.max(save.earned?.[h] ?? 0, stage) };
  const named = f.heroFormUnlockedNow && hasLegacyRushKit(h) && h !== 'kai',
    riftbound = named && h === 'vex';
  if (named || f.cometUnlockedNow || f.apexUnlockedNow)
    save.unlocks = {
      cometheart: false,
      ...(save.unlocks ?? {}),
      ...(f.cometUnlockedNow ? { cometheart: true } : {}),
      ...(f.apexUnlockedNow ? { stillfire: true } : {}),
      ...(named ? { [h]: true } : {}),
    };
  if (f.renF2Now || f.soraF2Now || riftbound) {
    const b = save.b22 ?? migrateB22(null);
    save.b22 = {
      ...b,
      ...(f.renF2Now ? { renF2: true } : {}),
      ...(f.soraF2Now ? { soraF2: true } : {}),
      ...(riftbound ? { vexForms: [true, b.vexForms[1]] as [boolean, boolean] } : {}),
    };
  }
  f.cometUnlockedNow = f.apexUnlockedNow = f.heroFormUnlockedNow = f.renF2Now = f.soraF2Now = false;
  f.earnedNow = 0;
  return true;
}
