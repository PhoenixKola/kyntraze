import { expect } from 'vitest';
import { CARD } from '../../legends/content/cards';
import { ALL_DECKS, deckCards } from '../../legends/content/decks';
import { applyAction, createMatch } from '../../legends/core/engine';
import type { Action, GameEvent, Side, State, Unit } from '../../legends/core/types';

export const decks = (a = 0, b = 1): [string[], string[]] => [deckCards(ALL_DECKS[a]), deckCards(ALL_DECKS[b])];
export const events: GameEvent[] = [];
export function act(s: State, a: Action): State {
  const r = applyAction(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.error}`);
  events.push(...r.events);
  return r.state;
}
export const pass = (s: State) => act(s, { type: 'pass', side: s.priority });
let serial = 500;
export interface Side0 {
  units?: (string | [string, Partial<Unit>] | null)[];
  hand?: string[];
  field?: string;
  energy?: number;
  reserve?: number;
  core?: number;
}
/** A mid-duel position with side 0 to act and holding the attack token. */
export function position(a: Side0 = {}, b: Side0 = {}, patch: Partial<State> = {}): State {
  let s = createMatch({ seed: 7, decks: decks() }).state;
  s = act(s, { type: 'mulligan', side: 0, cards: [] });
  s = act(s, { type: 'mulligan', side: 1, cards: [] });
  [a, b].forEach((cfg, i) => {
    const p = s.players[i];
    p.energy = cfg.energy ?? 10;
    p.maxEnergy = 10;
    p.reserve = cfg.reserve ?? 0;
    p.core = cfg.core ?? 25;
    p.hand = (cfg.hand ?? []).map(card => ({ iid: ++serial, card }));
    p.field = cfg.field ? { iid: ++serial, card: cfg.field } : null;
    p.units = [0, 1, 2, 3, 4].map(slot => {
      const u = cfg.units?.[slot];
      if (!u) return null;
      const [card, o] = typeof u === 'string' ? [u, {}] : u;
      expect(CARD[card]).toBeTruthy();
      return {
        iid: ++serial,
        card,
        owner: i as Side,
        slot,
        damage: 0,
        atk: 0,
        hp: 0,
        roundAtk: 0,
        roundHp: 0,
        keywords: Object.fromEntries((CARD[card].keywords ?? []).map(k => [k, 'permanent'])),
        exhausted: false,
        relic: null,
        marks: {},
        guard: 0,
        form: 0,
        overdrive: false,
        progress: {},
        hurtBy: [],
        uses: {},
        ...o,
      } as Unit;
    });
  });
  return Object.assign(
    s,
    {
      round: 3,
      phase: 'main',
      priority: 0,
      token: 0,
      tokenUsed: false,
      initiator: 0,
      mainPasses: 0,
      windowPasses: 0,
      attack: null,
      stack: [],
    },
    patch,
  );
}
export const unit = (s: State, side: Side, slot: number) => s.players[side].units[slot];
export const held = (s: State, side: Side, card: string) => {
  const c = s.players[side].hand.find(x => x.card === card);
  if (!c) throw new Error(`no ${card} in hand`);
  return c.iid;
};
export const play = (s: State, side: Side, card: string, targets: string[] = [], slot?: number) =>
  act(s, { type: 'play', side, card: held(s, side, card), targets, ...(slot === undefined ? {} : { slot }) });
export const ref = (s: State, side: Side, slot: number) => `u:${unit(s, side, slot)!.iid}`;
export const attack = (s: State, ...slots: number[]) =>
  act(s, { type: 'attack', side: s.priority, attackers: slots.map(n => unit(s, s.priority, n)!.iid) });
export const block = (s: State, ...pairs: [attackerSlot: number, blockerSlot: number][]) =>
  act(s, {
    type: 'block',
    side: s.priority,
    blocks: pairs.map(([a, b]) => [unit(s, s.attack!.side, a)!.iid, unit(s, s.priority, b)!.iid]),
  });
/** pass until the window closes */
export const resolve = (s: State) => {
  let c = s;
  while (c.phase === 'window') c = pass(c);
  return c;
};
export const awaken = (s: State, side: Side, slot: number) => act(s, { type: 'awaken', side, unit: unit(s, side, slot)!.iid });
export const fuse = (s: State, side: Side, slot: number, beast: number) =>
  act(s, { type: 'fuse', side, unit: unit(s, side, slot)!.iid, beast: unit(s, side, beast)!.iid });
