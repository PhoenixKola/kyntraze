/** The authoritative side of one online Legends duel: the deterministic engine, a server-owned clock, per-seat private views, and the rules for stale, duplicate and illegal intents. Transport-free so it can be driven (and tested) with an injected clock. */
import { randomBytes, randomInt } from 'node:crypto';
import { applyAction, createMatch, type Record1 } from '../../legends/core/engine';
import { snap } from '../../legends/core/context';
import { CONTENT_VERSION } from '../../legends/content/cards';
import { RULES, type Action, type Side, type State } from '../../legends/core/types';
import { eventsFor, viewFor } from '../../legends/core/view';
import { CLOCK_DEFAULT, type ClockInfo, type EndInfo, type IntentBody, type ServerMsg } from '../../legends/net/protocol';

export interface GameOpts {
  decks: [string[], string[]];
  clock?: Partial<{ main: number; block: number; mulligan: number; grace: number; strikes: number }>;
  now?: () => number;
  send: (seat: Side, m: ServerMsg) => void;
  onEnd?: (end: EndInfo) => void;
}
const CACHE = 64;
/** A cryptographically random ordering: the engine then shuffles again from its own seed, so the seed alone can never reveal the real card order. */
function preShuffle<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export class LegendsGame {
  state: State;
  end: EndInfo | null = null;
  readonly record: Record1;
  private readonly cfg: { main: number; block: number; mulligan: number; grace: number; strikes: number };
  private readonly now: () => number;
  private deadline: number | null = null;
  private frozen: number | null = null;
  private kind: ClockInfo['kind'] = 'mulligan';
  readonly strikes: [number, number] = [0, 0];
  readonly connected: [boolean, boolean] = [true, true];
  readonly graceUsed: [boolean, boolean] = [false, false];
  private graceUntil: [number | null, number | null] = [null, null];
  private goneSince: number | null = null;
  private readonly seen: [Map<string, ServerMsg | null>, Map<string, ServerMsg | null>] = [new Map(), new Map()];

  constructor(private readonly o: GameOpts) {
    this.cfg = { ...CLOCK_DEFAULT, ...o.clock };
    this.now = o.now ?? Date.now;
    const decks: [string[], string[]] = [preShuffle(o.decks[0]), preShuffle(o.decks[1])],
      seed = randomBytes(4).readUInt32BE(0);
    const m = createMatch({ seed, decks });
    this.state = m.state;
    this.record = { seed, decks, rules: RULES.version, content: CONTENT_VERSION, actions: [] };
    this.resetClock();
    for (const seat of [0, 1] as Side[])
      o.send(seat, {
        t: 'start',
        seat,
        rev: this.state.revision,
        view: viewFor(this.state, seat),
        events: eventsFor(m.events, seat),
        clock: this.clock(),
      });
  }

  /* ------------------------------------------------------------------ the clock */
  private owes(): Side[] {
    const s = this.state;
    return s.phase === 'mulligan' ? ([0, 1] as Side[]).filter(x => !s.players[x].mulliganed) : [s.priority];
  }
  private duration() {
    const p = this.state.phase;
    return p === 'mulligan' ? this.cfg.mulligan : p === 'block' ? this.cfg.block : this.cfg.main;
  }
  private paused() {
    return this.graceUntil[0] !== null || this.graceUntil[1] !== null;
  }
  private resetClock() {
    const s = this.state;
    this.kind = s.phase === 'window' ? 'window' : s.phase === 'block' ? 'block' : s.phase === 'mulligan' ? 'mulligan' : 'main';
    if (this.paused()) {
      this.frozen = this.duration();
      this.deadline = null;
    } else {
      this.deadline = this.now() + this.duration();
      this.frozen = null;
    }
  }
  clock(): ClockInfo {
    const t = this.now();
    return {
      kind: this.kind,
      seats: this.end ? [] : this.owes(),
      deadline: this.deadline,
      remaining: this.deadline === null ? (this.frozen ?? 0) : Math.max(0, this.deadline - t),
      suspended: this.deadline === null && !this.end,
      strikes: [...this.strikes],
      serverTime: t,
    };
  }
  private freeze() {
    if (this.deadline !== null) {
      this.frozen = Math.max(0, this.deadline - this.now());
      this.deadline = null;
    }
  }
  private thaw() {
    if (this.deadline === null && this.frozen !== null && !this.end) {
      this.deadline = this.now() + this.frozen;
      this.frozen = null;
    }
  }

  /* ------------------------------------------------------------------ connections */
  disconnect(seat: Side) {
    if (!this.connected[seat] || this.end) return;
    this.connected[seat] = false;
    const t = this.now();
    if (!this.graceUsed[seat]) {
      this.graceUsed[seat] = true;
      this.graceUntil[seat] = t + this.cfg.grace;
      this.freeze();
    }
    if (!this.connected[0] && !this.connected[1] && this.goneSince === null) this.goneSince = t;
    this.broadcastClock();
  }
  reconnect(seat: Side) {
    if (this.connected[seat]) return;
    this.connected[seat] = true;
    this.goneSince = null;
    if (this.graceUntil[seat] !== null) {
      this.graceUntil[seat] = null;
      if (!this.paused()) this.thaw();
    }
    this.o.send(seat, {
      t: 'sync',
      seat,
      rev: this.state.revision,
      view: viewFor(this.state, seat),
      snap: snap(this.state),
      clock: this.clock(),
    });
    this.broadcastClock(seat === 0 ? 1 : 0);
  }
  private broadcastClock(only?: Side) {
    for (const seat of (only === undefined ? [0, 1] : [only]) as Side[])
      if (this.connected[seat])
        this.o.send(seat, {
          t: 'sync',
          seat,
          rev: this.state.revision,
          view: viewFor(this.state, seat),
          snap: snap(this.state),
          clock: this.clock(),
        });
  }

  /** Called on an interval by the host. Resumes a clock whose grace ended, abandons a table both players left, and applies decision timeouts. */
  tick() {
    if (this.end) return;
    const t = this.now();
    for (const seat of [0, 1] as Side[]) {
      const g = this.graceUntil[seat];
      if (g !== null && t >= g) {
        this.graceUntil[seat] = null;
        if (!this.paused()) {
          this.thaw();
          this.broadcastClock();
        }
      }
    }
    if (this.goneSince !== null && t - this.goneSince >= this.cfg.grace) {
      this.finish({ winner: null, reason: 'abandoned' });
      return;
    }
    if (this.deadline !== null && t >= this.deadline) this.timeout();
  }
  private timeout() {
    const s = this.state;
    if (s.phase === 'mulligan') {
      for (const seat of this.owes()) {
        this.strikes[seat]++;
        this.auto(seat, { type: 'mulligan', cards: [] });
        if (this.end) return;
      }
    } else {
      const seat = s.priority;
      this.strikes[seat]++;
      this.auto(seat, s.phase === 'block' ? { type: 'block', blocks: [] } : { type: 'pass' });
    }
    if (this.end) return;
    for (const seat of [0, 1] as Side[])
      if (this.strikes[seat] >= this.cfg.strikes) {
        this.forfeit(seat, 'timeout');
        return;
      }
  }
  private auto(seat: Side, body: IntentBody) {
    this.run(seat, body, undefined, true);
  }

  /* ------------------------------------------------------------------ intents */
  /** Applies one client intent, or says exactly why not. A refused intent leaves the state, the random state and the clock untouched. */
  submit(seat: Side, rid: string, rev: number, body: IntentBody) {
    const cache = this.seen[seat],
      prior = cache.get(rid);
    if (prior !== undefined) {
      if (prior) this.o.send(seat, prior);
      else
        this.o.send(seat, {
          t: 'sync',
          seat,
          rev: this.state.revision,
          view: viewFor(this.state, seat),
          snap: snap(this.state),
          clock: this.clock(),
        });
      return;
    }
    const remember = (m: ServerMsg | null) => {
      cache.set(rid, m);
      if (cache.size > CACHE) cache.delete(cache.keys().next().value as string);
    };
    if (this.end || this.state.phase === 'over') {
      const m: ServerMsg = { t: 'reject', rid, code: 'state', msg: 'The duel is over', rev: this.state.revision };
      remember(m);
      this.o.send(seat, m);
      return;
    }
    if (rev !== this.state.revision) {
      const m: ServerMsg = { t: 'reject', rid, code: 'stale', msg: 'The table moved on', rev: this.state.revision };
      remember(m);
      this.o.send(seat, m);
      return;
    }
    const why = this.run(seat, body, rid, false);
    if (why) {
      const m: ServerMsg = { t: 'reject', rid, code: 'illegal', msg: why, rev: this.state.revision };
      remember(m);
      this.o.send(seat, m);
    } else remember(null);
  }
  private action(seat: Side, b: IntentBody): Action {
    return { ...b, side: seat } as Action;
  }
  private run(seat: Side, body: IntentBody, rid: string | undefined, auto: boolean): string | null {
    const a = this.action(seat, body),
      r = applyAction(this.state, a);
    if (!r.ok) return r.error;
    this.state = r.state;
    this.record.actions.push(a);
    if (!auto) this.strikes[seat] = 0;
    if (r.state.phase === 'over') this.finish({ winner: r.state.outcome!.winner, reason: r.state.outcome!.reason }, false);
    else this.resetClock();
    for (const s of [0, 1] as Side[])
      this.o.send(s, {
        t: 'update',
        rev: r.state.revision,
        ...(s === seat && rid ? { rid } : {}),
        view: viewFor(r.state, s),
        events: eventsFor(r.events, s),
        clock: this.clock(),
      });
    if (this.end) this.announce();
    return null;
  }
  forfeit(seat: Side, reason: 'timeout' | 'left') {
    if (this.end) return;
    const r = applyAction(this.state, { type: 'concede', side: seat });
    if (!r.ok) {
      this.finish({ winner: seat === 0 ? 1 : 0, reason });
      return;
    }
    this.state = r.state;
    this.record.actions.push({ type: 'concede', side: seat });
    this.finish({ winner: seat === 0 ? 1 : 0, reason }, false);
    for (const s of [0, 1] as Side[])
      this.o.send(s, {
        t: 'update',
        rev: r.state.revision,
        view: viewFor(r.state, s),
        events: eventsFor(r.events, s),
        clock: this.clock(),
      });
    this.announce();
  }
  private finish(end: EndInfo, announce = true) {
    if (this.end) return;
    this.end = end;
    this.deadline = null;
    this.frozen = null;
    if (announce) this.announce();
    this.o.onEnd?.(end);
  }
  private announce() {
    for (const s of [0, 1] as Side[]) this.o.send(s, { t: 'over', rev: this.state.revision, end: this.end!, view: viewFor(this.state, s) });
  }
  /** Public clock summary for tests and health checks. */
  get revision() {
    return this.state.revision;
  }
}
