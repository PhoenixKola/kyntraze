/** B55: the Odyssey stage clock. `state.time` is monotonic across the whole journey (absolute expiry timers, cooldowns, score and mastery keep reading it); everything that is "relative to this encounter" reads one of these instead. Outside an Odyssey they all equal `state.time`, so every other mode is bit-for-bit unchanged. */
import type { GameState } from './GameState';
/** Seconds since this stage began (encounter steps, hazard cadence, spawn windows). */
export const planTime = (s: GameState): number => (s.odyssey ? s.time - s.odyssey.stageStart : s.time);
/** Stage time plus the chapter escalation offset: what enemy intro times, health growth and speed read, so later realms start where earlier ones ended. */
export const pressureTime = (s: GameState): number => (s.odyssey ? s.time - s.odyssey.stageStart + s.odyssey.bias : s.time);
/** Seconds to subtract from state.time to get pressure time (for values stored as absolute sim times, such as the last boss defeat). */
export const clockOffset = (s: GameState): number => (s.odyssey ? s.odyssey.stageStart - s.odyssey.bias : 0);
/** One bounded, cumulative threat factor per chapter (applied to the live-threat budget only; enemy health and speed use the pressure clock). */
export const chapterBudget = (s: GameState): number => (s.odyssey ? (1 + 0.12 * s.odyssey.node.chapter) * (s.odyssey.pact > 1 ? 1 : 1) : 1);
