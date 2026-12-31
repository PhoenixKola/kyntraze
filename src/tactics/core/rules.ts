/** All shared Tactics tuning (contract v1). One place; nothing here is read from the UI or the presenter. Pure functions only. */
import type { Grade, TimingGrade } from './types';
export const RULES = {
  tickBase: 1000,
  energyMax: 100,
  driveMax: 100,
  odMax: 100,
  startEnergy: 60,
  queueLen: 8,
  basic: { delay: 1, energy: 15, drive: 15 },
  guard: { delay: 0.85, energy: 10, drive: 10, mul: 0.55 },
  charge: { delay: 1, energy: 35, drive: 25 },
  transform: { delay: 0.9, cost: 20 },
  revert: { delay: 0.9 },
  techniqueDrive: 10,
  hitDrive: 16,
  crit: 1.5,
  weak: 1.25,
  resist: 0.75,
  perfectAttack: 1.15,
  expose: 1.25,
  breakWeak: 1.5,
  staggerDelay: 0.8,
  react: { dodgePerfect: 0, parryPerfect: 0.25, good: 0.7, standard: 0.7, counterCoef: 0.6 },
  /** milliseconds; `scale` stretches every window in the extended mode */
  window: { total: 600, perfect: 160, good: 400, extended: 1.6, attackClose: 520, attackPerfect: 180 },
  /** Form tiers, the contract's ceilings: damage and SPD multipliers, per-own-action Drive drain and the cap on subsequent own actions. A form may sit below its damage ceiling in exchange for something else. Entry always costs transform.cost. */
  tiers: [
    null,
    { dmg: 1.3, spd: 1.05, drain: 10, acts: 6 },
    { dmg: 1.6, spd: 1.08, drain: 15, acts: 5 },
    { dmg: 1.9, spd: 1.1, drain: 20, acts: 4 },
  ] as const,
  /** passives and formation */
  passive: { furyMax: 0.2, evasionEvery: 3, evasionCounter: 0.6, riposte: 1.6, hunter: 1.2 },
  perfectParryStance: 1.5,
  /** Overdrive (contract): meter only while transformed; two further own actions of +25% damage */
  od: { onAction: 34, onHit: 24, actions: 2, dmg: 1.25, delay: 0.9 },
  /** familiar assist: cooldown of one intervening owner turn */
  familiar: { cooldown: 2 },
  mimicCap: 1.8,
  foeCap: 6,
  /** Ultimate: its own gauge, filled once per damaging action and once per hostile action that hurts; none from itself, links or assists */
  ult: { max: 100, onAction: 12, onHit: 8 },
  /** Link: shared gauge. `relay` when a different hero than the last one strikes; `edge` once per action for a weakness hit or a perfect defence */
  link: { max: 100, relay: 15, edge: 10 },
  /** equipment perks (content/items.ts says what each does) */
  perk: {
    breaker: 1.2,
    weakness: 1.15,
    keen: 1.7,
    bulwark: 0.45,
    laststandAt: 0.3,
    laststand: 0.8,
    warded: 0.15,
    kindled: 20,
    surge: 20,
    familiar: 1.35,
    link: 5,
    zenith: 30,
    opener: 1.3,
    executioner: 1.2,
    executionerAt: 0.35,
    momentum: 0.06,
    momentumMax: 4,
    counterstrike: 1.5,
    vampiric: 0.12,
    awaken: 0.4,
    enduring: 1,
    resonance: 8,
    markmaster: 1.12,
    rally: 0.08,
    precision: 1.1,
    precisionDrive: 6,
    alert: 0.5,
    afterglow: 15,
    bastion: 0.1,
    overflow: 1,
    finisher: 1.2,
  },
  /** conditions of the ground (content/fields.ts says what each does) */
  field: { burn: 0.03, burnBoss: 0.01, resonant: 1.2, hardened: 0.8, opened: 1.25, eclipse: 1.5, unanswered: 1.15, perfectEnergy: 10 },
  /** how likely a foe is to aim at the front, middle and back hero */
  formation: [3, 2, 1.5],
} as const;
export const timingScale = (mode: 'standard' | 'extended'): number => (mode === 'extended' ? RULES.window.extended : 1);
/** Grades a defensive press `ms` after the cue started. Perfect = the central 160 ms of the 600 ms window, good = the central 400 ms, anything else (or no press) is a miss. */
export function gradeReaction(ms: number | null, scale = 1): Grade {
  if (ms === null || ms < 0) return 'miss';
  const w = RULES.window,
    c = (w.total * scale) / 2,
    d = Math.abs(ms - c);
  if (ms > w.total * scale) return 'miss';
  return d <= (w.perfect * scale) / 2 ? 'perfect' : d <= (w.good * scale) / 2 ? 'good' : 'miss';
}
/** Grades an attack press against the closing ring: only the central beat is perfect, anything else is an ordinary hit (never a penalty). */
export function gradeAttack(ms: number | null, scale = 1): TimingGrade {
  if (ms === null) return 'ok';
  return Math.abs(ms - RULES.window.attackClose * scale) <= (RULES.window.attackPerfect * scale) / 2 ? 'perfect' : 'ok';
}
/** The multiplier a defensive result applies to one eligible hit (0 = a perfect dodge). Parry perfect also earns a counter, decided by the caller. */
export function reactionMul(kind: 'dodge' | 'parry' | 'standard' | 'none', grade: Grade | 'standard' | 'none'): number {
  if (kind === 'none' || grade === 'miss' || grade === 'none') return 1;
  if (kind === 'standard' || grade === 'standard') return RULES.react.standard;
  if (grade === 'good') return RULES.react.good;
  return kind === 'dodge' ? RULES.react.dodgePerfect : RULES.react.parryPerfect;
}
