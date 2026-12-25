import { CLASSIC_ARENAS, REALM_ARENAS, type ArenaId } from '../content/arenas';
import type { HeroId } from '../content/heroes';
import type { ModeChoice } from './ui/ModeSelect';
import type { RelicId } from '../b22/relics';
import {
  CLASSIC_PLAN,
  canBond,
  canLive,
  canMastery,
  dojoPlan,
  planFor,
  rivalHuntPlan,
  type RunPlan,
  withBondArts,
  withLiving,
  withMastery,
} from '../b22/plan';
import { dailyChallenge, weeklyChallenge } from '../b22/challenges';
import { parseSeed } from '../core/random';
import type { NetClient } from '../net/RemoteSimulation';

export interface RunSetup {
  odyssey?: { entry: 'gloam' | 'ashen' };
  net?: NetClient;
  coop?: HeroId;
  plan: RunPlan | null;
  challengeId?: string;
  startRelic?: RelicId | null;
  hero?: HeroId;
}
export interface PreparedRun {
  seed: number;
  arena: ArenaId;
  setup: RunSetup;
}

/** The opt-in rule sets, in the order they stack. Each one makes the run unranked with its own seed contract. */
const VARIANTS: { on: (m: ModeChoice) => boolean | undefined; can: (p: RunPlan) => boolean; add: (p: RunPlan) => RunPlan }[] = [
  { on: m => m.living, can: canLive, add: withLiving },
  { on: m => m.bond, can: canBond, add: withBondArts },
  { on: m => m.mastery, can: canMastery, add: withMastery },
];

const modeRun = (mode: ModeChoice, arena: ArenaId, seed: number, now: number): PreparedRun => {
  switch (mode.id) {
    case 'classic':
      return { seed, arena: CLASSIC_ARENAS.includes(arena) ? arena : CLASSIC_ARENAS[0], setup: { plan: null } };
    case 'daily_challenge':
    case 'weekly_challenge': {
      const ch = mode.id === 'daily_challenge' ? dailyChallenge(now) : weeklyChallenge(now);
      return {
        seed: ch.seed,
        arena: ch.arena,
        setup: { plan: ch.plan, challengeId: ch.id, startRelic: ch.startRelic, hero: ch.hero ?? undefined },
      };
    }
    case 'rival_hunt': {
      const plan = rivalHuntPlan(mode.rival ?? 'vaelor', mode.tier ?? 'standard', !!mode.practice);
      return { seed, arena: plan.arena ?? arena, setup: { plan } };
    }
    case 'odyssey': {
      const entry = mode.entry ?? 'gloam';
      return { seed, arena: entry, setup: { plan: planFor('odyssey', {}), odyssey: { entry } } };
    }
    default: {
      const trial = mode.id === 'vex_trial',
        realm = mode.id === 'fracture_expedition' && !REALM_ARENAS.includes(arena) ? REALM_ARENAS[0] : arena,
        at = trial ? (planFor('vex_trial', { chapter: mode.chapter ?? 1 }).arena ?? arena) : realm;
      return {
        seed,
        arena: at,
        setup: {
          plan: planFor(mode.id, { arena: at, track: mode.track, chapter: mode.chapter, practice: mode.practice }),
          hero: trial ? 'vex' : undefined,
        },
      };
    }
  }
};

/** Turns what the player picked in the menus into the run that will be built. */
export function prepareRun(mode: ModeChoice, arena: ArenaId, seedText: string, now: number): PreparedRun {
  const run = modeRun(mode, arena, parseSeed(seedText.trim()), now);
  if (mode.dojo && mode.id === 'classic') return { ...run, setup: { plan: dojoPlan() } };
  let plan = run.setup.plan;
  for (const v of VARIANTS) if (v.on(mode) && v.can(plan ?? CLASSIC_PLAN)) plan = v.add(plan ?? CLASSIC_PLAN);
  return { ...run, setup: { ...run.setup, plan, coop: mode.coop } };
}
