/** Read-only per-fighter presentation views of one authoritative GameState. A renderer draws a fighter from its view: the shared world is referenced
 * (never copied), the fighter fields come from wherever that fighter lives (the live fields for the active slot, its bag otherwise), and `abilityEvents`
 * holds only that fighter's events. Building a view never writes to the state, never switches the active slot and never advances anything. */
import type { GameState } from './GameState';
import type { AbilityEvent } from './abilityEvents';
import { SHARED_KEYS, SLOT_KEYS } from './CoopSystem';

export type FighterView = Readonly<GameState>;
export class FighterProjection {
  private readonly view: Record<string, unknown> = {};
  private readonly evs: AbilityEvent[] = [];
  /** `onlyOwn`: filter the event list to this fighter (two fighters on screen); a solo fighter sees every event */
  of(s: GameState, slot: number, onlyOwn = true): FighterView {
    const v = this.view,
      st = s as unknown as Record<string, unknown>,
      P = s.party;
    const src = (P && P.cur !== slot ? P.slots[slot].bag : s) as unknown as Record<string, unknown>;
    for (const k of SHARED_KEYS) v[k] = st[k];
    for (const k of SLOT_KEYS) v[k] = src[k];
    this.evs.length = 0;
    for (const e of s.abilityEvents) if (!onlyOwn || (e.slot ?? 0) === slot) this.evs.push(e);
    v.abilityEvents = this.evs;
    return v as unknown as FighterView;
  }
}
