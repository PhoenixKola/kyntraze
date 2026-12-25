// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { think } from '../../legends/ai/brain';
import { DECKS, deckCards } from '../../legends/content/decks';
import { CLOCK_DEFAULT, type IntentBody, type ServerMsg } from '../../legends/net/protocol';
import type { Action, Side } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';
import { LegendsGame } from '../../server/legends/game';

const T = { main: 30_000, block: 30_000, mulligan: 45_000, grace: 90_000, strikes: 3 };
function table(clock: Partial<typeof T> = {}) {
  const box = { t: 1_000_000 },
    sent: [ServerMsg[], ServerMsg[]] = [[], []];
  let end: unknown = null;
  const game = new LegendsGame({
    decks: [deckCards(DECKS[0]), deckCards(DECKS[1])],
    clock,
    now: () => box.t,
    send: (s, m) => {
      sent[s].push(m);
    },
    onEnd: e => {
      end = e;
    },
  });
  let n = 0;
  const body = (a: Action): IntentBody => {
    const { side: _s, ...rest } = a as unknown as { side: Side };
    return rest as unknown as IntentBody;
  };
  const act = (seat: Side, b: IntentBody) => game.submit(seat, `r${++n}`, game.revision, b);
  const advance = (ms: number) => {
    box.t += ms;
    game.tick();
  };
  const keepBoth = () => {
    act(0, { type: 'mulligan', cards: [] });
    act(1, { type: 'mulligan', cards: [] });
  };
  const ai = (seat: Side) => body(think(viewFor(game.state, seat), { tier: 'initiate', seed: ++n, deck: deckCards(DECKS[seat]) }).action);
  return { box, sent, game, act, advance, keepBoth, ai, ended: () => end };
}

describe('Legends online clock (server-owned, injected time)', () => {
  it('publishes deadlines, not durations the client could stretch', () => {
    const { game, sent, box } = table();
    const c = game.clock();
    expect(c).toMatchObject({ kind: 'mulligan', seats: [0, 1], deadline: box.t + T.mulligan, suspended: false, strikes: [0, 0] });
    expect(c.serverTime).toBe(box.t);
    expect(CLOCK_DEFAULT).toMatchObject(T);
    expect((sent[0][0] as { clock: { deadline: number } }).clock.deadline).toBe(box.t + T.mulligan);
  });
  it('mulligan timeout keeps the hand for whoever has not chosen; nobody auto-plays a card', () => {
    const t = table();
    t.act(0, { type: 'mulligan', cards: [] });
    const hand1 = t.game.state.players[1].hand.map(c => c.iid);
    t.advance(T.mulligan - 1);
    expect(t.game.state.phase).toBe('mulligan');
    t.advance(2);
    expect(t.game.state.phase).toBe('main');
    expect(
      t.game.state.players[1].hand
        .map(c => c.iid)
        .slice(0, hand1.length)
        .sort(),
    ).toEqual([...hand1].sort());
    expect(t.game.strikes).toEqual([0, 1]);
    const units = t.game.state.players.map(p => p.units.filter(Boolean).length);
    t.advance(T.main + 1);
    expect(t.game.state.players.map(p => p.units.filter(Boolean).length)).toEqual(units);
  });
  it('a main-phase timeout only passes, the clock restarts for the next priority, and a voluntary action resets the streak', () => {
    const t = table();
    t.keepBoth();
    const first = t.game.state.priority,
      rev = t.game.revision,
      hand = t.game.state.players[first].hand.length;
    t.advance(T.main + 1);
    expect(t.game.revision).toBeGreaterThan(rev);
    expect(t.game.state.players[first].hand.length).toBe(hand);
    expect(t.game.strikes[first]).toBe(1);
    const c = t.game.clock();
    expect(c.deadline).toBe(t.box.t + T.main);
    expect(c.seats).toEqual([t.game.state.priority]);
    t.act(t.game.state.priority, t.ai(t.game.state.priority));
    expect(t.game.strikes[t.game.state.priority === first ? first : 1 - first]).toBeLessThanOrEqual(1);
    const seat = t.game.state.priority;
    t.game.strikes[seat] = 2;
    t.act(seat, { type: 'pass' });
    expect(t.game.strikes[seat]).toBe(0);
  });
  it('three consecutive timeouts by one seat forfeit the duel for that seat', () => {
    const t = table();
    t.keepBoth();
    const seat = t.game.state.priority;
    for (let i = 0; i < 10 && !t.game.end; i++) {
      if (t.game.state.priority !== seat) t.act(t.game.state.priority, { type: 'pass' });
      else t.advance(T.main + 1);
    }
    expect(t.game.end).toMatchObject({ winner: 1 - seat, reason: 'timeout' });
    expect(t.game.state.outcome?.winner).toBe(1 - seat);
    expect(t.ended()).toMatchObject({ reason: 'timeout' });
    const overs = t.sent[0].filter(m => m.t === 'over');
    expect(overs.length).toBe(1);
  });
  it('a block timeout declines to block (never an attack or a card) and a window timeout declines to react', () => {
    const t = table();
    t.keepBoth();
    let guard = 0;
    while (t.game.state.phase !== 'block' && !t.game.end && guard++ < 400) {
      const s = t.game.state.priority;
      t.act(s, t.ai(s));
    }
    expect(t.game.state.phase).toBe('block');
    const defender = t.game.state.priority,
      hand = t.game.state.players[defender].hand.length,
      rev = t.game.revision;
    expect(t.game.clock().kind).toBe('block');
    t.advance(T.block + 1);
    expect(t.game.revision).toBeGreaterThan(rev);
    expect(t.game.state.phase).not.toBe('block');
    expect(t.game.state.players[defender].hand.length).toBeGreaterThanOrEqual(hand);
    expect(t.game.strikes[defender]).toBe(1);
    expect(t.game.state.attack?.lanes.every(l => l.blocker === null) ?? true).toBe(true);
  });
  it('a disconnect suspends the clock once per seat for 90 seconds and resumes with the exact time left', () => {
    const t = table();
    t.keepBoth();
    const seat = t.game.state.priority;
    t.advance(12_000);
    const left = t.game.clock().remaining;
    expect(left).toBe(T.main - 12_000);
    t.game.disconnect(seat);
    expect(t.game.clock()).toMatchObject({ suspended: true, deadline: null, remaining: left });
    t.advance(80_000);
    expect(t.game.state.priority).toBe(seat);
    expect(t.game.strikes).toEqual([0, 0]);
    t.game.reconnect(seat);
    const c = t.game.clock();
    expect(c.suspended).toBe(false);
    expect(c.remaining).toBe(left);
    expect(c.deadline).toBe(t.box.t + left);
    expect(t.sent[seat].some(m => m.t === 'sync')).toBe(true);
    t.advance(left + 1);
    expect(t.game.strikes[seat]).toBe(1);
    // a second disconnect by the same seat gets no suspension: the clock keeps running
    const again = t.game.state.priority;
    if (again === seat) {
      t.game.disconnect(seat);
      expect(t.game.clock().suspended).toBe(false);
      const rev = t.game.revision;
      t.advance(T.main + 1);
      expect(t.game.revision).toBeGreaterThan(rev);
    }
  });
  it('after the grace window the clock resumes and the usual timeouts and forfeit apply; a returning player is not owed a second grace', () => {
    const t = table();
    t.keepBoth();
    const seat = t.game.state.priority;
    t.advance(5_000);
    const left = t.game.clock().remaining;
    t.game.disconnect(seat);
    t.game.connected[1 - seat] = true;
    t.advance(T.grace + 1);
    expect(t.game.clock().suspended).toBe(false);
    expect(t.game.clock().remaining).toBeLessThanOrEqual(left);
    expect(t.game.graceUsed[seat]).toBe(true);
    for (let i = 0; i < 20 && !t.game.end; i++) {
      if (t.game.state.priority !== seat) t.act(t.game.state.priority, { type: 'pass' });
      else t.advance(T.main + 1);
    }
    expect(t.game.end).toMatchObject({ winner: 1 - seat, reason: 'timeout' });
  });
  it('both players gone past the grace window ends the duel with no winner', () => {
    const t = table();
    t.keepBoth();
    t.game.disconnect(0);
    t.advance(10_000);
    t.game.disconnect(1);
    t.advance(T.grace - 5_000);
    expect(t.game.end).toBeNull();
    t.advance(10_000);
    expect(t.game.end).toEqual({ winner: null, reason: 'abandoned' });
    expect(t.ended()).toEqual({ winner: null, reason: 'abandoned' });
  });
  it('one player returning cancels the abandonment', () => {
    const t = table();
    t.keepBoth();
    t.game.disconnect(0);
    t.game.disconnect(1);
    t.advance(60_000);
    t.game.reconnect(1);
    t.advance(60_000);
    expect(t.game.end).toBeNull();
  });
  it('explicit concession and a normal result both end the duel once; later intents are refused', () => {
    const t = table();
    t.keepBoth();
    t.act(1, { type: 'concede' });
    expect(t.game.end).toEqual({ winner: 0, reason: 'concede' });
    t.act(0, { type: 'pass' });
    const rejects = t.sent[0].filter(m => m.t === 'reject');
    expect(rejects.length).toBe(1);
    expect((rejects[0] as { code: string }).code).toBe('state');
    t.advance(10 * T.main);
    expect(t.game.end).toEqual({ winner: 0, reason: 'concede' });
  });
  it('the opening decks are cryptographically pre-shuffled: the same seed would not reveal the order, and each table gets its own seed', () => {
    const a = table(),
      b = table();
    expect(a.game.record.seed).not.toBe(b.game.record.seed);
    expect(a.game.record.decks[0]).not.toEqual(deckCards(DECKS[0]));
    expect([...a.game.record.decks[0]].sort()).toEqual([...deckCards(DECKS[0])].sort());
  });
});
