/** Browser / Electron online client. Presents the same surface the scene and bridge use from `Simulation`, but the state comes from the authoritative server: the client sends INPUT and CHOICES and renders what the server says. Own movement is smoothed toward the server position every frame (interpolation, no authority). Result / rewards come from the server's `result` message only. */
import { MovePredictor, reconcile } from './prediction';
import type { GameState, InputState } from '../sim/GameState';
import { applySnapshot, blankClientState, type Snap } from './snapshot';
import {
  PROTOCOL_VERSION,
  fromInputState,
  type OdyCmd,
  type ResumeRefusal,
  type RoomMode,
  type ServerMsg,
  type WireBond,
} from './protocol';
import type { RivalId, Tier } from '../nemesis/types';
import type { HeroId } from '../content/heroes';
import type { ArenaId } from '../content/arenas';
import { CONNECT_TIMEOUT_MS } from './defaultServer';
import { roomPlan } from './roomRules';
import type { RunPlan } from '../b22/plan';
import { isUnlockAll } from '../core/profileStore';

export interface RoomView {
  code: string;
  mode: RoomMode;
  arena: string;
  lf?: boolean;
  ma?: boolean;
  ba?: boolean;
  rival?: RivalId;
  tier?: Tier;
  label?: string;
  ranked?: boolean;
  state: 'lobby' | 'running' | 'ended';
  you: number;
  players: { name: string; hero: HeroId; ready: boolean; connected: boolean; bond?: WireBond; rematch?: boolean; grace?: number }[];
}
export interface NetResult {
  won: boolean;
  seconds: number;
  kills: number;
  score: number;
  runId: string;
  verified: true;
  rank?: number;
  label?: string;
  ranked?: boolean;
}
/** connecting -> connected; an unexpected loss while holding a seat -> reconnecting -> connected (same client, same run) or failed; an intentional leave -> left. */
export type NetStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'left';
/** Resume attempts stay inside the server's 30 s seat reservation; the long cold-start timeout is for the first connection only. */
const RESUME_WINDOW_MS = 27_000,
  RESUME_ATTEMPT_MS = 5_000,
  STALL_MS = 8_000;
const TIMED_OUT = 'The connection did not return while your seat was held, so the seat was released. Your partner can keep playing.';
const REFUSAL_TEXT: Record<ResumeRefusal, string> = {
  unknown: 'The server no longer knows this session. It may have restarted.',
  expired: 'Your seat was released before the connection came back.',
  left: 'You left this room.',
  ended: 'That run has ended.',
};
class Refused extends Error {
  constructor(readonly reason: ResumeRefusal) {
    super(reason);
  }
}
export class NetClient {
  ws: WebSocket | null = null;
  /** set when the other player left a running game */ partnerLeft = false;
  room: RoomView | null = null;
  result: NetResult | null = null;
  error: string | null = null;
  token = '';
  latest: Snap | null = null;
  private seq = 0;
  private listeners = new Set<() => void>();
  private pings = 0;
  rtt = 0;
  private beat: ReturnType<typeof setInterval> | null = null;
  private pending = new Map<number, number>();
  status: NetStatus = 'idle';
  /** terminal reason shown to the player (never a raw token or stack) */ failure: string | null = null;
  /** bumps on every successful resume: the run view drops its prediction and waits for a fresh snapshot */ epoch = 0;
  /** wall-clock end of the current resume window */ resumeUntil = 0;
  private gen = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private heard = 0;
  ack = 0;
  constructor(
    private readonly url: string,
    private readonly name: string,
  ) {}
  on(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private emit() {
    this.listeners.forEach(f => f());
  }
  private stopBeat() {
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    this.pending.clear();
  }
  /** First connection (no seat yet). Resolves on the welcome. */
  connect(): Promise<void> {
    this.status = 'connecting';
    this.emit();
    return this.open(undefined, CONNECT_TIMEOUT_MS).then(
      () => {
        this.status = 'connected';
        this.emit();
      },
      e => {
        if (this.status === 'connecting') {
          this.status = 'failed';
          this.failure = this.error;
        }
        this.emit();
        throw e;
      },
    );
  }
  /** One socket. Every handler is bound to this socket's generation: once a newer socket exists (or the client left), old callbacks, timers and late messages change nothing. */
  private open(token: string | undefined, timeoutMs: number): Promise<'welcome' | 'resumed'> {
    return new Promise((res, rej) => {
      this.stopBeat();
      const old = this.ws;
      if (old) {
        old.onclose = null;
        old.onerror = null;
        old.onmessage = null;
        try {
          old.close();
        } catch {
          /* already closed */
        }
      }
      const g = ++this.gen,
        ws = (this.ws = new WebSocket(this.url));
      let settled = false;
      const mine = () => g === this.gen;
      const settle = (f: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        f();
      };
      const timer = setTimeout(
        () =>
          settle(() => {
            if (mine()) {
              this.error = token
                ? 'The server did not answer.'
                : 'The server did not answer in time. It may still be waking up; try again.';
              this.emit();
              try {
                ws.close();
              } catch {
                /* closing */
              }
            }
            rej(new Error('timeout'));
          }),
        timeoutMs,
      );
      ws.onerror = () =>
        settle(() => {
          if (mine()) {
            this.error = 'Could not reach the server';
            this.emit();
          }
          rej(new Error('connect'));
        });
      ws.onclose = () => {
        settle(() => rej(new Error('closed')));
        if (!mine()) return;
        this.stopBeat();
        this.lost();
      };
      ws.onopen = () => {
        if (mine()) {
          this.heard = performance.now();
          this.send({
            t: 'hello',
            v: PROTOCOL_VERSION,
            name: this.name,
            ...(token ? { token } : {}),
            ...(isUnlockAll() ? { unlock: true } : {}),
          });
        }
      };
      ws.onmessage = e => {
        if (!mine()) return;
        this.heard = performance.now();
        let m: ServerMsg;
        try {
          m = JSON.parse(String(e.data)) as ServerMsg;
        } catch {
          return;
        }
        if (m.t === 'welcome') {
          if (m.token) this.token = m.token;
          if (typeof m.ack === 'number') this.ack = m.ack;
          this.error = null;
          if (!this.beat)
            this.beat = setInterval(() => {
              if (!mine()) return;
              if (ws.readyState !== 1) return;
              if (this.token && performance.now() - this.heard > STALL_MS) {
                ws.onclose = null;
                ws.onerror = null;
                ws.onmessage = null;
                try {
                  ws.close();
                } catch {
                  /* closing */
                }
                this.stopBeat();
                this.lost();
                return;
              }
              /* a silent network: a dead socket may not report its close for a long time */ const n = (this.pings =
                (this.pings + 1) % 1e9);
              this.pending.set(n, performance.now());
              if (this.pending.size > 4) this.pending.delete(this.pending.keys().next().value as number);
              this.send({ t: 'ping', n });
            }, 3000);
          settle(() => res(m.resumed ? 'resumed' : 'welcome'));
        } else if (m.t === 'room') this.room = m;
        else if (m.t === 'snap') {
          this.latest = m.s as Snap;
          this.ack = typeof m.ack === 'number' ? m.ack : this.ack;
        } else if (m.t === 'result') this.result = m;
        else if (m.t === 'error') {
          if (m.code === 'resume_refused') {
            settle(() => rej(new Refused(m.reason ?? 'unknown')));
            return;
          }
          if (m.code === 'partner_left') this.partnerLeft = true;
          this.error = m.code === 'version' ? 'Update required: this client and the server use different protocol versions.' : m.msg;
          if (m.code === 'version') {
            this.failure = this.error;
            settle(() => rej(new Error('version')));
          }
        } else if (m.t === 'pong') {
          const t0 = this.pending.get(m.n);
          if (t0 !== undefined) {
            this.pending.delete(m.n);
            this.rtt = Math.round(performance.now() - t0);
          }
        }
        this.emit();
      };
    });
  }
  /** The current socket closed without a leave. With a seat to come back to, try to resume it inside the reservation; otherwise the connection is simply over. */
  private lost() {
    if (this.status === 'left' || this.status === 'failed' || this.status === 'reconnecting') return;
    if (this.status !== 'connected' || !this.token || !this.room || this.partnerLeft) {
      this.status = 'failed';
      this.failure = this.error ?? 'Disconnected';
      this.emit();
      return;
    }
    this.status = 'reconnecting';
    this.resumeUntil = Date.now() + RESUME_WINDOW_MS;
    this.latest = null;
    this.error = null;
    this.emit();
    this.attempt(0);
  }
  private attempt(n: number) {
    if (this.status !== 'reconnecting') return;
    if (Date.now() >= this.resumeUntil) {
      this.fail(TIMED_OUT);
      return;
    }
    const g0 = this.gen;
    this.open(this.token, Math.min(RESUME_ATTEMPT_MS, Math.max(500, this.resumeUntil - Date.now()))).then(
      kind => {
        if (this.status !== 'reconnecting') return;
        if (kind !== 'resumed') {
          this.fail(REFUSAL_TEXT.unknown);
          return;
        }
        this.status = 'connected';
        this.epoch++;
        this.emit();
      },
      e => {
        if (this.status !== 'reconnecting') return;
        if (e instanceof Refused) {
          this.fail(REFUSAL_TEXT[e.reason]);
          return;
        }
        if (e instanceof Error && e.message === 'version') {
          this.fail(this.error ?? 'Update required.');
          return;
        }
        if (this.gen !== g0 + 1) return; // a newer attempt already owns the connection
        const wait = Math.min(4000, 500 * 2 ** n);
        if (Date.now() + wait >= this.resumeUntil) {
          this.fail(TIMED_OUT);
          return;
        }
        this.retry = setTimeout(() => {
          this.retry = null;
          this.attempt(n + 1);
        }, wait);
      },
    );
  }
  private fail(why: string) {
    this.status = 'failed';
    this.failure = why;
    this.halt();
    this.emit();
  }
  /** stops every socket, timer and pending attempt of this client */
  private halt() {
    this.gen++;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.stopBeat();
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;
      try {
        ws.close();
      } catch {
        /* closing */
      }
    }
  }
  /** B55: one Odyssey command for this player's own slot (the server validates the epoch and authority). */
  odyssey(c: OdyCmd) {
    this.send({ t: 'ody', c });
  }
  send(m: object) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  /** input is only sent on a live connection; while reconnecting nothing is queued, so no stale one-shot action is replayed after the resume (the sequence keeps rising past the server's ack) */
  sendInput(i: InputState) {
    ++this.seq;
    if (this.status === 'connected') this.send({ t: 'input', seq: this.seq, i: fromInputState(i) });
    return this.seq;
  }
  /** P02: ask the server for another run with the same partner and rules (it starts only when both ask) */
  rematch() {
    this.send({ t: 'rematch' });
  }
  /** an intentional leave: the seat is released on the server at once and never resumed */
  close() {
    if (this.status === 'left') return;
    this.send({ t: 'leave' });
    this.status = 'left';
    this.halt();
  }
}
/** Stands in for `Simulation` in the arena scene during an online run. */
export class RemoteSimulation {
  readonly state: GameState;
  private first = true;
  constructor(
    private readonly net: NetClient,
    seed: number,
    arena: ArenaId,
  ) {
    this.state = blankClientState(seed, arena);
  }
  private readonly pred = new MovePredictor();
  /** Movement is only predicted while the fighter is free to walk: not casting, dashing, in a reveal, down or dead (the server position is used as is then). */
  private canPredict() {
    const s = this.state,
      p = s.player;
    return s.phase === 'running' && p.hp > 0 && p.dashRemaining <= 0 && !s.cast && !s.hx.act && !s.cinema && !s.b22.ult.act;
  }
  private epoch = 0;
  private planOf: { key: string; plan: RunPlan | undefined } = { key: '', plan: undefined };
  /** the room's plan, rebuilt once per room from its canonical options (never sent by a client, never trusted from the wire) */
  private roomPlan(): RunPlan | undefined {
    const r = this.net.room;
    if (!r) return undefined;
    const key = `${r.mode}|${r.arena}|${r.lf}|${r.ma}|${r.ba}|${r.rival ?? ''}|${r.tier ?? ''}`;
    if (this.planOf.key !== key)
      this.planOf = {
        key,
        plan: roomPlan({
          mode: r.mode,
          arena: r.arena,
          lf: r.lf,
          ma: r.ma,
          ba: r.ba,
          ...(r.rival ? { rival: r.rival } : {}),
          ...(r.tier ? { tier: r.tier } : {}),
        })?.plan,
      };
    return this.planOf.plan;
  }
  step(dt: number, input: InputState) {
    if (this.net.status !== 'connected') {
      this.pred.reset();
      return;
    } // frozen while the connection is away: no prediction, no local movement, nothing queued
    if (this.epoch !== this.net.epoch) {
      this.epoch = this.net.epoch;
      this.pred.reset();
      this.first = true;
    } // resumed: start from the fresh authoritative snapshot, never from pre-drop predictions
    const n = this.net.latest,
      seq = this.net.sendInput(input),
      free = this.canPredict();
    if (free) this.pred.record(seq, input.x, input.y, dt);
    else this.pred.reset();
    if (n) {
      const was = { x: this.state.player.x, y: this.state.player.y };
      applySnapshot(this.state, n, this.roomPlan());
      this.pred.ack(this.net.ack);
      const base = { x: this.state.player.x, y: this.state.player.y },
        speed = this.state.player.speed,
        goal = free && !this.first ? this.pred.replay(base.x, base.y, speed) : base;
      if (this.first) {
        this.first = false;
      } else {
        const r = reconcile(was.x, was.y, goal.x, goal.y);
        this.state.player.x = r.x;
        this.state.player.y = r.y;
      }
      this.net.latest = null;
    } else if (free && !this.first) {
      // between snapshots: advance by this tick's own input, the next snapshot corrects it
      const l = Math.hypot(input.x, input.y),
        k = l > 1 ? 1 / l : 1,
        p = this.state.player;
      p.x += input.x * k * p.speed * dt;
      p.y += input.y * k * p.speed * dt;
    }
  }
  chooseUpgrade(id: string) {
    this.net.send({ t: 'pick', kind: 'upgrade', id });
    return true;
  }
  chooseBranch(id: string) {
    this.net.send({ t: 'pick', kind: 'branch', id });
    return true;
  }
  chooseRelic(id: string) {
    this.net.send({ t: 'pick', kind: 'relic', id });
    return true;
  }
  chooseLegendary(id: string) {
    this.net.send({ t: 'pick', kind: 'legend', id });
    return true;
  }
  togglePause() {
    this.net.send({ t: 'pause' });
  }
  forcePause() {
    if (this.state.phase === 'running') this.net.send({ t: 'pause', on: true });
  }
  reroll() {
    return false;
  }
  banish() {
    return false;
  }
  continueEndless() {
    return false;
  }
  extract() {
    return false;
  }
  pushOn() {
    return false;
  }
  debugLevelUp() {
    /* server owns progression */
  }
  view<T>(fn: () => T): T {
    return fn();
  }
  asChooser<T>(fn: () => T): T {
    return fn();
  }
  stats() {
    const s = this.state;
    return {
      seed: s.seed,
      survivalSeconds: s.time,
      kills: s.kills,
      level: s.player.level,
      victory: s.phase === 'victory',
      bosses: s.bossesDefeated,
      score: this.net.result?.score ?? 0,
    };
  }
}
