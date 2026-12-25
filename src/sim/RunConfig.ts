import { CONTRACT_RULES, RUN_TOOLS, type BoonId, type ContractId } from '../content/meta';
import type { UpgradeId } from '../content/upgrades';
import type { GameState } from './GameState';
import type { HeroId } from '../content/heroes';
import { heroBase } from '../content/heroKits';
import { CLASSIC_PLAN, type RunPlan } from '../b22/plan';
import type { RelicId } from '../b22/relics';
import { MODIFIER_RULES } from '../b22/challenges';
import { artOf } from '../bonds/arts';
import { initMastery } from './mastery/transient';
import { bondOfHero } from '../bonds/model';
import { blankStats, type BondRunStats } from '../bonds/ingest';

/** B18: what the player chose before deploying. Captured once at run start and applied deterministically (no RNG), so a seed + config always replays identically. */
export interface RunConfig {
  /** B68: the chosen Bond Art (only honoured when the plan opted in; an online Bond Arts room sets each seat's validated choice) */ bondArt?: string;
  /** P02: the companion growth look drawn for this fighter (cosmetic only; set by the online room from the seat's choice, absent locally where the profile decides) */ bondLook?:
    | 1
    | 2
    | 3;
  /** earned transformation stage of a hero registered after B64 (from the save's `earned` table) */ heroStage?: number;
  boon: BoonId | null;
  contract: ContractId | null;
  rerolls: number;
  banishes: number;
  /** B19: the runner and whether its transformation is unlocked in the save (Kai's own forms keep their separate flags) */ hero?: HeroId;
  heroForm?: boolean;
  /** B33: Ren's Ashen Eclipse unlocked in the save */ renF2?: boolean;
  /** B34: Sora's Eventide Seraph unlocked in the save */ soraF2?: boolean;
  /** B22: the run plan (omitted = Classic), Vex's transformation unlocks (Riftbound, Voidheart), a starting relic, whether the ultimate may be earned, and the co-op partner (set by the party layer) */ plan?: RunPlan;
  vexForms?: [boolean, boolean];
  startRelic?: RelicId | null;
  /** B55: the Fracture Odyssey entry realm and run id (the plan carries the mode; the journey itself is built by the simulation) */ odyssey?: {
    entry: 'gloam' | 'ashen';
    runId?: string;
  };
}
export const NO_CONFIG: RunConfig = { boon: null, contract: null, rerolls: 0, banishes: 0 };
export const toolCharges = (rerollOwned: boolean, banishOwned: boolean) => ({
  rerolls: rerollOwned ? RUN_TOOLS.rerolls : 0,
  banishes: banishOwned ? RUN_TOOLS.banishes : 0,
});

export interface RunState {
  config: RunConfig;
  /** QA / isolation tests only: no Celestial Familiar for this fighter */ noFamiliar?: boolean;
  rerollsLeft: number;
  banishesLeft: number;
  /** cards struck by the player this run */ banished: UpgradeId[];
  /** cards a contract removes from the pool */ excluded: UpgradeId[];
  spawnMult: number;
  hazardMult: number;
  /** B22 contracts */ damageTakenMult: number;
  enemyHpMult: number;
  noRegen: boolean;
  formsUsed: number[];
  /** B68: the Bond Art this fighter chose for the run (set once at start, immutable) */ bondArt?: string;
  /** B68: what this fighter's companion did this run (feeds bond trials at the end of an eligible run) */ bond: BondRunStats;
}
export const makeRunState = (config: RunConfig = NO_CONFIG): RunState => ({
  config,
  rerollsLeft: config.rerolls,
  banishesLeft: config.banishes,
  banished: [],
  excluded: [],
  spawnMult: 1,
  hazardMult: 1,
  damageTakenMult: 1,
  enemyHpMult: 1,
  noRegen: false,
  formsUsed: [],
  bond: blankStats(),
});

/** Applies the boon and contract to a fresh state. Every effect is a small fixed number from content/meta.ts. */
export function applyRunConfig(state: GameState, config: RunConfig) {
  const p = state.player;
  state.run = makeRunState(config);
  state.plan = config.plan ?? CLASSIC_PLAN;
  state.b22.modifiers = [...state.plan.modifiers];
  applyHero(state, config.hero ?? 'kai', !!config.heroForm);
  initMastery(state); // B69: only when the plan opted in
  {
    const a = artOf(config.bondArt);
    if (a && state.plan.bondArts && bondOfHero(state.hero)?.companion === a.companion) state.run.bondArt = a.id;
  }
  state.earnedStage = Math.max(0, Math.floor(config.heroStage ?? 0));
  if (state.earnedStage >= 1 && state.hero !== 'kai') state.heroFormUnlocked = true;
  if (config.vexForms) state.b22.vex.forms = [...config.vexForms];
  state.renF2 = state.hero === 'ren' && state.heroFormUnlocked && !!config.renF2;
  state.soraF2 = state.hero === 'sora' && state.heroFormUnlocked && !!config.soraF2;
  if (config.startRelic) state.b22.relics.push(config.startRelic);
  const mods = state.plan.modifiers;
  if (mods.includes('glass_vanguard')) {
    p.maxHp = Math.round(p.maxHp * MODIFIER_RULES.glass.hp);
    p.hp = p.maxHp;
    state.mods.xp *= MODIFIER_RULES.glass.xp;
  }
  if (mods.includes('no_second_wind') && !state.run.excluded.includes('secondwind')) state.run.excluded.push('secondwind');
  switch (config.boon) {
    case 'bulwark':
      p.maxHp += 20;
      p.hp += 20;
      break;
    case 'swift':
      p.speed *= 1.08;
      break;
    case 'magnet':
      p.pickupRadius *= 1.4;
      break;
    case 'spark':
      p.drive = Math.max(p.drive, 25);
      break;
    case 'scholar':
      state.mods.xp *= 1.1;
      break;
    default:
      break;
  }
  switch (config.contract) {
    case 'overrun':
      state.run.spawnMult = CONTRACT_RULES.overrunSpawn;
      break;
    case 'glass': {
      const hp = Math.round(p.maxHp * CONTRACT_RULES.glassHp);
      p.maxHp = hp;
      p.hp = hp;
      break;
    }
    case 'pressure':
      state.run.hazardMult = CONTRACT_RULES.pressureHazard;
      break;
    case 'bloodoath':
      state.run.damageTakenMult = CONTRACT_RULES.bloodDamage;
      state.run.noRegen = true;
      break;
    case 'hollow':
      state.run.enemyHpMult = CONTRACT_RULES.hollowHp;
      break;
    case 'longnight':
      state.run.spawnMult = CONTRACT_RULES.longNightSpawn;
      state.run.hazardMult = CONTRACT_RULES.longNightHazard;
      break;
    case 'voidpact':
      state.mods.dashCd *= CONTRACT_RULES.voidDash;
      state.run.damageTakenMult = CONTRACT_RULES.voidDamage;
      state.run.enemyHpMult = CONTRACT_RULES.voidHp;
      state.run.spawnMult = CONTRACT_RULES.voidSpawn;
      break;
    case 'nosw':
      state.run.excluded = ['secondwind'];
      break;
    default:
      break;
  }
}

/** Base body of the chosen runner. Kai keeps the engine defaults untouched. */
export function applyHero(state: GameState, hero: HeroId, formUnlocked: boolean) {
  const p = state.player;
  state.hero = hero;
  state.heroFormUnlocked = hero !== 'kai' && formUnlocked;
  if (hero === 'kai') return;
  const b = heroBase(hero);
  p.maxHp = b.hp;
  p.hp = b.hp;
  p.speed = b.speed;
  p.attackDamage = b.attackDamage;
  p.attackPeriod = b.attackPeriod;
  p.attackRange = b.attackRange;
  p.targets = b.targets;
  p.qDamage = b.qDamage;
  p.qRadius = b.qRadius;
  p.radius = b.radius;
}
